#requires -Version 5.1
[CmdletBinding()]
param(
    [string]$EngineRoot = '',
    [ValidateSet('Development','Shipping')]
    [string]$Configuration = 'Development',
    [switch]$AuditOnly,
    [switch]$EditorOnly
)

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Project = Join-Path $Root 'CharacterLab.uproject'
$Importer = Join-Path $Root 'Tools\Unreal\ImportLab.py'
$Saved = Join-Path $Root 'Saved\CharacterLab'
$RunDir = Join-Path $Saved ('Runs\{0}-{1}' -f (Get-Date -Format 'yyyyMMdd-HHmmss-fff'), $PID)
$null = New-Item -ItemType Directory -Path $RunDir -Force
$AuditFile = Join-Path $RunDir 'Audit.json'
$Audit = [ordered]@{
    project = $Project
    configuration = $Configuration
    powershell = $PSVersionTable.PSVersion.ToString()
    platform = [Environment]::OSVersion.VersionString
    engineRoot = $null
    engineVersion = $null
    compilerRoots = @()
    sdkIncludes = @()
    plugins = @()
    mutableEvidence = @()
    assetDigests = @()
    missing = @()
    warnings = @()
}
$ProgressFile = Join-Path $RunDir 'Run.log'

function Write-Step([string]$Text) {
    $Line = '{0}  {1}' -f (Get-Date -Format s), $Text
    Add-Content -LiteralPath $ProgressFile -Value $Line -Encoding UTF8
    Write-Host $Line
}

function Add-Blocker([string]$Text) {
    $Audit.missing += $Text
    Write-Step "BLOCKED  $Text"
}

function Add-Note([string]$Text) {
    $Audit.warnings += $Text
    Write-Step "NOTE  $Text"
}

function Test-RequiredFile([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        Add-Blocker "Missing file $Path"
        return $false
    }
    return $true
}

function Read-DataFile([string]$Path) {
    return (Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json)
}

function Find-EngineRoot {
    if ($EngineRoot) {
        if (-not (Test-Path -LiteralPath $EngineRoot -PathType Container)) {
            throw "Engine directory does not exist: $EngineRoot"
        }
        return (Resolve-Path -LiteralPath $EngineRoot).Path
    }
    $Candidates = @($env:UE_5_9_ROOT)
    $Installed = Get-ItemProperty -Path 'HKLM:\SOFTWARE\EpicGames\Unreal Engine\5.9' -ErrorAction SilentlyContinue
    if ($Installed -and $Installed.PSObject.Properties['InstalledDirectory']) {
        $Candidates += $Installed.InstalledDirectory
    }
    $Launcher = Join-Path $env:ProgramData 'Epic\UnrealEngineLauncher\LauncherInstalled.dat'
    if (Test-Path -LiteralPath $Launcher -PathType Leaf) {
        try {
            foreach ($Install in (Read-DataFile $Launcher).InstallationList) {
                if ($Install.AppName -eq 'UE_5.9') { $Candidates += $Install.InstallLocation }
            }
        } catch {
            Add-Note "Cannot parse launcher inventory. $($_.Exception.Message)"
        }
    }
    $Candidates += Join-Path $env:ProgramFiles 'Epic Games\UE_5.9'
    foreach ($Candidate in $Candidates) {
        if ($Candidate -and (Test-Path -LiteralPath (Join-Path $Candidate 'Engine\Build\Build.version') -PathType Leaf)) {
            return (Resolve-Path -LiteralPath $Candidate).Path
        }
    }
    throw 'UE 5.9 was not found. Pass -EngineRoot with the directory containing Engine.'
}

function Get-ToolchainEvidence {
    $VsWhere = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft Visual Studio\Installer\vswhere.exe'
    if (Test-Path -LiteralPath $VsWhere -PathType Leaf) {
        $Audit.compilerRoots = @(& $VsWhere -products '*' -prerelease -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath)
    }
    $Compiler = Get-Command cl.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($Compiler) { $Audit.compilerRoots += $Compiler.Source }
    if (-not $Audit.compilerRoots.Count) {
        Add-Note 'MSVC x64 tools were not located by vswhere or PATH. UnrealBuildTool determines actual support.'
    }
    $Kits = Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows Kits\Installed Roots' -ErrorAction SilentlyContinue
    if ($Kits -and $Kits.PSObject.Properties['KitsRoot10']) {
        $Include = Join-Path $Kits.KitsRoot10 'Include'
        $Audit.sdkIncludes = @(Get-ChildItem -LiteralPath $Include -Directory -ErrorAction SilentlyContinue |
            Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'um\Windows.h') -PathType Leaf } |
            ForEach-Object { $_.FullName })
    }
    if (-not $Audit.sdkIncludes.Count) { Add-Note 'Windows SDK include directories were not detected.' }
}

function Get-PluginEvidence([string]$Engine) {
    $Files = @(Get-ChildItem -LiteralPath (Join-Path $Engine 'Plugins') -File -Filter '*.uplugin' -Recurse)
    foreach ($Name in @('PythonScriptPlugin', 'EditorScriptingUtilities', 'ProceduralMeshComponent')) {
        $Found = @($Files | Where-Object { $_.BaseName -eq $Name })
        if (-not $Found.Count) { Add-Blocker "Editor plugin missing: $Name" }
        $Audit.plugins += @($Found | ForEach-Object { $_.FullName })
    }
    $Mutable = @($Files | Where-Object { $_.BaseName -match 'Mutable|CustomizableObject' })
    foreach ($Descriptor in $Mutable) {
        $Audit.plugins += $Descriptor.FullName
        $Source = Join-Path $Descriptor.DirectoryName 'Source'
        if (-not (Test-Path -LiteralPath $Source -PathType Container)) { continue }
        $Headers = @(Get-ChildItem -LiteralPath $Source -Filter '*.h' -File -Recurse |
            Where-Object { $_.FullName -match '[\\/]Public[\\/]' -and $_.Name -match 'CustomizableObject|InstanceUpdate' })
        foreach ($Header in $Headers) {
            $Lines = [IO.File]::ReadAllLines($Header.FullName)
            $Signatures = @()
            for ($Index = 0; $Index -lt $Lines.Length; ++$Index) {
                if ($Lines[$Index] -notmatch '\b(UpdateSkeletalMesh\w*|Set\w*Parameter\w*|CreateInstance\w*|GetSkeletalMesh\w*)\s*\(') { continue }
                if ($Lines[$Index] -match '^\s*(//|\*)') { continue }
                $Declaration = $Lines[$Index].Trim()
                for ($N = 1; $N -le 12 -and $Index + $N -lt $Lines.Length; ++$N) {
                    if ($Declaration -match '[;{]') { break }
                    $Declaration += ' ' + $Lines[$Index + $N].Trim()
                }
                $Signatures += [ordered]@{ line = $Index + 1; text = ($Declaration -split '\{', 2)[0] }
            }
            if ($Signatures.Count -or $Header.Name -eq 'CustomizableObjectInstance.h') {
                $Audit.mutableEvidence += [ordered]@{
                    header = $Header.FullName
                    sha256 = (Get-FileHash -LiteralPath $Header.FullName -Algorithm SHA256).Hash
                    declarations = $Signatures
                }
            }
        }
    }
    if (-not $Audit.mutableEvidence.Count) {
        Add-Note 'No matching Mutable public declarations. The modular preview has no Mutable dependency.'
    }
}

function Test-SourceArt {
    $Catalog = Read-DataFile (Join-Path $Root 'SourceArt\Catalog.json')
    $null = Test-RequiredFile (Join-Path $Root 'Tools\Unreal\CharacterSurface.hlsl')
    $null = Test-RequiredFile (Join-Path $Root 'Plugins\HumanCharacterCreator\Source\CharacterCreatorRuntime\Public\HccShaderSections.h')
    $Shaders = Read-DataFile (Join-Path $Root 'SourceArt\ShaderStyles.json')
    $Regions = Read-DataFile (Join-Path $Root 'SourceArt\ColorRegions.json')
    if ($Shaders.revision -ne 1 -or $Shaders.styles.Count -ne 11 -or $Regions.revision -ne 1 -or
        $Regions.regions.Count -lt 768 -or 'Armor.SamuraiBelt.FrontKnot' -cnotin $Regions.regions.id) {
        Add-Blocker 'Shader definitions or color areas are missing or incompatible.'
    }
    $null = Test-RequiredFile (Join-Path $Root 'Plugins\HumanCharacterCreator\Source\CharacterCreatorRuntime\Public\HccShaderData.h')
    $StylesFile = Join-Path $Root 'SourceArt\Styles.json'
    if (Test-RequiredFile $StylesFile) {
        $Styles = (Read-DataFile $StylesFile).items
        $Ids = @($Styles | ForEach-Object { $_.code } | Sort-Object -Unique)
        if ($Ids.Count -ne 180 -or $Styles.Count -ne 180) { Add-Blocker 'Expected 180 different wearable codes.' }
        foreach ($Id in $Ids) {
            if ($Id -cnotmatch '^[A-Z]{2,4}-[0-9]{2}$') { Add-Blocker 'Invalid wearable code.'; continue }
            $null = Test-RequiredFile (Join-Path $Root "Content\Styles\$Id.glb")
        }
    }
    $null = Test-RequiredFile (Join-Path $Root 'Plugins\HumanCharacterCreator\Source\CharacterCreatorRuntime\Public\HccStyleData.h')
    $VaultItems = @()
    foreach ($Group in @('Forge','Formal','Beasts','Props')) {
        $Json = Join-Path $Root "SourceArt\$Group.json"
        if (Test-RequiredFile $Json) { $VaultItems += @(Read-DataFile $Json) }
    }
    $VaultIds = @($VaultItems | ForEach-Object { $_.code } | Sort-Object -Unique)
    if ($VaultIds.Count -ne 246 -or $VaultItems.Count -ne 246) { Add-Blocker 'Expected 246 unique Vault items.' }
    foreach ($Entry in $VaultItems) {
        $Id = $Entry.code
        if ($Id -cnotmatch '^[A-Z0-9]+-[0-9]{2}$') { Add-Blocker 'Invalid Vault code.'; continue }
        if ($Entry.slot -eq 'Suit') {
            $Fits = @('Male','Female')
            if ($Entry.PSObject.Properties['profile']) { $Fits = @($Entry.profile) }
            if ($Entry.pieces.Count -ne 9) { Add-Blocker "Nine layers required for $Id" }
            foreach ($Fit in $Fits) {
                $null = Test-RequiredFile (Join-Path $Root "Content\Vault\$Id-$Fit.glb")
            }
        } else {
            $null = Test-RequiredFile (Join-Path $Root "Content\Vault\$Id.glb")
        }
    }
    foreach ($Fit in @('Male','Female')) {
        $null = Test-RequiredFile (Join-Path $Root "Content\Vault\$Fit.fit")
    }
    $null = Test-RequiredFile (Join-Path $Root 'Plugins\HumanCharacterCreator\Source\CharacterCreatorRuntime\Public\HccVaultData.h')
    $HeadFile = Join-Path $Root 'SourceArt\Heads.json'
    $HeadTable = Join-Path $Root 'Plugins\HumanCharacterCreator\Source\CharacterCreatorRuntime\Public\HccHeadData.h'
    if ($Catalog.version -ne 5 -or @($Catalog.morphs.PSObject.Properties).Count -ne 76) {
        Add-Blocker 'Expected catalog 5 with 76 morph controls. Regenerate with Tools/catalog.py.'
    }
    if ((Test-RequiredFile $HeadFile) -and (Test-RequiredFile $HeadTable)) {
        $Heads = @(Read-DataFile $HeadFile)
        $HeadIDs = @($Heads | ForEach-Object { $_.id } | Sort-Object -Unique)
        $HeadSheets = @($Heads | ForEach-Object { $_.sheet } | Sort-Object -Unique)
        if ($Heads.Count -ne 280 -or $HeadIDs.Count -ne 280 -or $HeadSheets.Count -ne 5) {
            Add-Blocker 'Expected 280 distinct head IDs from five sheets.'
        }
    }
    if ('OutfitSport' -notin $Catalog.equipment.Outfit) { Add-Blocker 'OutfitSport is missing from Catalog.json' }
    $null = Test-RequiredFile (Join-Path $Root 'Tools\Art\activewear.py')
    $Armor = @($Catalog.equipment.PSObject.Properties |
        Where-Object { $_.Name -notin @('Outfit','Hair','Finish') } |
        ForEach-Object { $_.Value } | Sort-Object -Unique)
    if ($Armor.Count -ne 30) { Add-Blocker 'Expected 30 armor item IDs in Catalog.json' }
    foreach ($Family in @('Male','Female')) {
        $Folder = Join-Path $Root "SourceArt\$Family"
        $Parts = @(
            foreach ($Style in $Catalog.armorSets.PSObject.Properties) {
                if ($Family -notin $Style.Value.profiles) { continue }
                foreach ($Slot in $Style.Value.slots) {
                    $Id = $Style.Name + $Slot
                    if ($Id -cnotin $Catalog.equipment.$Slot) { Add-Blocker "Invalid armor slot for $Id" }
                    $Id
                }
            }
        )
        $Expected = if ($Family -eq 'Female') { 30 } else { 17 }
        if ($Parts.Count -ne $Expected) { Add-Blocker "Expected $Expected armor parts for $Family" }
        foreach ($List in @('Build.json','Sports.json','Dawnwarden.json','Collection.json')) {
            $Metadata = Join-Path $Folder $List
            if (-not (Test-RequiredFile $Metadata)) { continue }
            $Records = (Read-DataFile $Metadata).fbx
            $Suffixes = @('', '_Hair', '_OutfitA', '_OutfitB')
            if ($List -eq 'Sports.json') { $Suffixes = @('_OutfitSport') }
            if ($List -eq 'Dawnwarden.json') {
                $Suffixes = @($Parts | Where-Object { $_ -like 'Dawn*' } | ForEach-Object { "_$_" })
            } elseif ($List -eq 'Collection.json') {
                $Suffixes = @($Parts | Where-Object { $_ -notlike 'Dawn*' } | ForEach-Object { "_$_" })
            }
            if (@($Records.PSObject.Properties).Count -ne $Suffixes.Count) {
                Add-Blocker "Unexpected number of FBX records in $Metadata"
            }
            foreach ($Suffix in $Suffixes) {
                $FileName = "SK_$Family$Suffix.fbx"
                $Path = Join-Path $Folder $FileName
                if (-not (Test-RequiredFile $Path)) { continue }
                $Hash = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
                $Audit.assetDigests += [ordered]@{ file = $Path; sha256 = $Hash }
                if (-not $Records.PSObject.Properties[$FileName] -or $Hash -ne $Records.$FileName.sha256) {
                    Add-Blocker "FBX digest does not match $Metadata for $FileName"
                }
            }
        }
    }
}

function Invoke-BatchStep([string]$Name, [string]$Executable, [string[]]$Options) {
    $OutputFile = Join-Path $RunDir "$Name.log"
    Write-Step "Starting $Name. See $OutputFile"
    $Prior = $ErrorActionPreference
    try {
        # Windows PowerShell can wrap native stderr lines as ErrorRecords.
        # Native exit status determines success, including warnings on stderr.
        $ErrorActionPreference = 'Continue'
        & $Executable @Options 2>&1 | Tee-Object -FilePath $OutputFile
        $Result = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $Prior
    }
    if ($Result -ne 0) { throw "$Name returned $Result. See $OutputFile" }
}

function Invoke-EditorStep([string]$Name, [string]$Options) {
    $OutputFile = Join-Path $RunDir "$Name.log"
    Write-Step "Starting $Name. See $OutputFile"
    $Command = '"{0}" {1} -unattended -nosplash -nosound -nop4 -abslog="{2}"' -f $Project, $Options, $OutputFile
    $Process = Start-Process -FilePath $Editor -ArgumentList $Command -WorkingDirectory $Root -Wait -PassThru
    if ($Process.ExitCode -ne 0) { throw "$Name returned $($Process.ExitCode). See $OutputFile" }
}

function Invoke-ProjectImport {
    $Marker = Join-Path $Saved 'ImportOK.json'
    $Failure = Join-Path $Saved 'ImportFailure.txt'
    foreach ($Previous in @($Marker, $Failure)) {
        if (Test-Path -LiteralPath $Previous -PathType Leaf) {
            Move-Item -LiteralPath $Previous -Destination (Join-Path $RunDir ('previous-' + (Split-Path -Leaf $Previous)))
        }
    }
    try {
        Invoke-EditorStep 'Import' ('-ExecutePythonScript="{0}"' -f $Importer)
    } finally {
        foreach ($File in @($Marker, $Failure)) {
            if (Test-Path -LiteralPath $File -PathType Leaf) { Copy-Item -LiteralPath $File -Destination $RunDir }
        }
    }
    if (-not (Test-Path -LiteralPath $Marker -PathType Leaf) -or (Test-Path -LiteralPath $Failure)) {
        throw 'Import did not finish successfully. Check Import.log and ImportFailure.txt.'
    }
    $Imported = Read-DataFile $Marker
    if ($Imported.engine -notmatch '^5\.9\.' -or $Imported.map -ne '/Game/CharacterLab/CharacterLab') {
        throw 'Unexpected engine version or map in the import report.'
    }
    if ($Imported.shader_revision -ne 1 -or $Imported.shader_digest.Length -ne 64 -or
        @($Imported.shader_materials | Sort-Object -Unique).Count -lt 3) {
        throw 'Missing Character Lab shader materials. Inspect the import report.'
    }
    $MeshPaths = @($Imported.meshes | ForEach-Object { $_.path } | Sort-Object -Unique)
    $ClipPaths = @($Imported.animations | ForEach-Object { $_.path } | Sort-Object -Unique)
    if ($ClipPaths.Count -ne 4) { throw 'The import report did not contain four animation paths.' }
    if ($MeshPaths.Count -ne 57) { throw 'Expected 57 unique mesh paths including two training sets and 47 armor parts.' }
    foreach ($Record in $Audit.assetDigests) {
        $Stem = [IO.Path]::GetFileNameWithoutExtension($Record.file)
        $Profile = ($Stem -split '_')[1]
        $ExpectedPath = "/HumanCharacterCreator/Characters/$Profile/$Stem.$Stem"
        if ($ExpectedPath -notin $MeshPaths) { throw "Missing mesh in import report: $ExpectedPath" }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $Root 'Content\CharacterLab\CharacterLab.umap') -PathType Leaf)) {
        throw 'The test map was not saved to disk.'
    }
    Write-Step 'Import report verified.'
}

function Invoke-ProjectTests {
    $Reports = Join-Path $RunDir 'Automation'
    $null = New-Item -ItemType Directory -Path $Reports
    $TestArgs = '/Game/CharacterLab/CharacterLab -ExecCmds="Automation RunTests CharacterLab;Quit" -ReportExportPath="{0}" -TestExit="Automation Test Queue Empty"' -f $Reports
    Invoke-EditorStep 'Tests' $TestArgs
    $IndexFile = Join-Path $Reports 'index.json'
    if (-not (Test-Path -LiteralPath $IndexFile -PathType Leaf)) {
        throw "No automation report at $IndexFile. Inspect Tests.log."
    }
    $Index = Read-DataFile $IndexFile
    $Passed = @()
    foreach ($Test in $Index.tests) {
        if ($Test.fullTestPath -notlike 'CharacterLab.*') { continue }
        if ($Test.state -notin @('Success','SuccessWithWarnings')) {
            throw "Test did not pass: $($Test.fullTestPath) [$($Test.state)]"
        }
        $Passed += $Test.fullTestPath
    }
    foreach ($Required in @('CharacterLab.Presets.RoundTrip','CharacterLab.Content.SkeletalContract')) {
        if ($Required -notin $Passed) { throw "Missing test result for $Required" }
    }
    Write-Step "Verified $($Passed.Count) CharacterLab test results."
}

try {
    Write-Step "Reports directory $RunDir"
    try {
        if ($AuditOnly -and $EditorOnly) { throw 'Select either -AuditOnly or -EditorOnly.' }
        if ($env:OS -ne 'Windows_NT' -or -not [Environment]::Is64BitProcess) {
            throw 'Use 64-bit Windows PowerShell or PowerShell 7 on Windows x64.'
        }
        foreach ($File in @($Project, $Importer, (Join-Path $Root 'Plugins\HumanCharacterCreator\HumanCharacterCreator.uplugin'))) {
            $null = Test-RequiredFile $File
        }
        Test-SourceArt
        Get-ToolchainEvidence
        $Audit.engineRoot = Find-EngineRoot
        $Engine = Join-Path $Audit.engineRoot 'Engine'
        $Version = Read-DataFile (Join-Path $Engine 'Build\Build.version')
        $Audit.engineVersion = $Version
        if ($Version.MajorVersion -ne 5 -or $Version.MinorVersion -ne 9) {
            Add-Blocker "Expected UE 5.9. Found $($Version.MajorVersion).$($Version.MinorVersion)."
        }
        $Build = Join-Path $Engine 'Build\BatchFiles\Build.bat'
        $UAT = Join-Path $Engine 'Build\BatchFiles\RunUAT.bat'
        $Editor = Join-Path $Engine 'Binaries\Win64\UnrealEditor-Cmd.exe'
        foreach ($File in @($Build,$UAT,$Editor)) { $null = Test-RequiredFile $File }
        Get-PluginEvidence $Engine
    } catch {
        Add-Blocker $_.Exception.Message
    } finally {
        $Audit | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $AuditFile -Encoding UTF8
    }
    if ($Audit.missing.Count) { throw "Preflight found $($Audit.missing.Count) blocker(s). Review $AuditFile" }
    Write-Step "Preflight complete. Review warnings in $AuditFile"
    if ($AuditOnly) { exit 0 }

    Invoke-BatchStep 'EditorBuild' $Build @('CharacterLabEditor','Win64','Development',"-Project=$Project",'-WaitMutex')
    Invoke-ProjectImport
    Invoke-ProjectTests
    if ($EditorOnly) {
        Write-Step 'Development editor built, imported and tested.'
        exit 0
    }

    $Archive = Join-Path $RunDir "Package-$Configuration"
    $UatOptions = @(
        'BuildCookRun', "-project=$Project", '-platform=Win64', "-clientconfig=$Configuration",
        '-map=/Game/CharacterLab/CharacterLab+/Engine/Maps/Entry', '-build', '-cook', '-stage',
        '-pak', '-iostore', '-package', '-archive', "-archivedirectory=$Archive",
        '-unattended', '-nop4', '-utf8output'
    )
    Invoke-BatchStep 'Package' $UAT $UatOptions
    $Executables = @(Get-ChildItem -LiteralPath $Archive -File -Filter 'CharacterLab*.exe' -Recurse)
    $Containers = @(Get-ChildItem -LiteralPath $Archive -File -Filter '*.ucas' -Recurse)
    if (-not $Executables.Count -or -not $Containers.Count) {
        throw 'Archive is missing the game executable or IoStore containers.'
    }
    $Executables | ForEach-Object { Write-Step "Packaged executable $($_.FullName)" }
    Write-Step "Archive ready for manual launch testing at $Archive"
    exit 0
} catch {
    Write-Step "FAILED  $($_.Exception.Message)"
    exit 1
}
