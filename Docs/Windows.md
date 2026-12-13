# Build CharacterLab on Windows

Use a Windows x64 machine with an installed Unreal Engine 5.9 editor, its supported MSVC x64 game development tools, Windows SDK, and the engine's Python Editor Script Plugin and Editor Scripting Utilities. The importer runs inside the full editor and needs a working graphics environment. The finished runtime has no Python authoring dependency. The project uses a modular mesh preview. Mutable header discovery is an audit step only.

Extract the entire project to a writable directory with a short path. Keep the original FBX files, textures, manifests, plugin, source and tools together. Close other editor sessions using this project. Run one build at a time. Use the following commands from the project directory in Command Prompt.

## 1. Inspect the installation

```bat
Build.cmd -AuditOnly
Build.cmd -AuditOnly -EngineRoot "D:\Epic Games\UE_5.9"
```

Use either command. The engine root contains the Engine subdirectory. Without an explicit path the script checks UE_5_9_ROOT, the machine Unreal Engine registry entry, the launcher inventory and the standard Program Files path.

Each invocation creates a timestamped directory under Saved\CharacterLab\Runs. Read Run.log and Audit.json. The audit checks Engine\Build\Build.version, build entry points, the editor executable, required plugin descriptors, the project and 57 mesh FBX digests against SourceArt manifests. MSVC and SDK discovery are advisory. UnrealBuildTool selects the actual compiler and decides compatibility. A nonzero exit means the requested stage did not finish.

When present, candidate Mutable headers and declaration excerpts are recorded with local file paths, line numbers and SHA-256 digests. Keep this report local. It can contain licensed header excerpts and machine paths. Inspect the installed declarations, compile a small generation probe and verify its completion callback before developing a Mutable adapter. A text match cannot establish binary compatibility or runtime behavior.

## 2. Build, import and test

```bat
Build.cmd -EditorOnly -EngineRoot "D:\Epic Games\UE_5.9"
```

This stage repeats the audit and builds CharacterLabEditor Win64 Development. It launches UnrealEditor-Cmd with ExecutePythonScript to run Tools\Unreal\ImportLab.py in a full unattended editor session. The script writes project assets and a map. Start from a clean project copy to test the initial import. Existing compatible packages may be reused. The importer checks source FBX hashes but cannot prove that an existing mesh was authored from the current FBX. Use a separate clean extract to check changed sources.

A new ImportOK.json must identify UE 5.9, 57 distinct meshes, four animation clips and /Game/CharacterLab/CharacterLab. The .umap must exist on disk. Prior result markers move to the run directory before import, so a stale success cannot approve a failed run.

A second editor process loads the test map and executes the CharacterLab automation group. Both CharacterLab.Presets.RoundTrip and CharacterLab.Content.SkeletalContract must pass. Review Automation\index.json, Tests.log, Import.log, ImportFailure.txt if present and EditorBuild.log. Inspect warnings individually. An unavailable report or unknown result state blocks packaging.

### Open the creator in Unreal Editor

After the editor build and import succeed, open `CharacterLab.uproject` in Unreal Engine 5.9 and press **Play** in the editor toolbar. The initial Entry level is empty by design. The game mode creates the camera, lights, character and controls when play begins. Wait for **Ready** in the lower left before editing. Use **Stop** to return to the level editor.

If Unreal reports missing modules or says the project could not be compiled, close the editor and rerun the `-EditorOnly` command above. Check the first error in the latest `EditorBuild.log` in `Saved\CharacterLab\Runs`. A fresh checkout needs both the native modules and the asset import.

## 3. Package and launch

```bat
Build.cmd -Configuration Development -EngineRoot "D:\Epic Games\UE_5.9"
Build.cmd -Configuration Shipping -EngineRoot "D:\Epic Games\UE_5.9"
```

Each package command includes the previous stages. Development is the default. Unreal Automation Tool runs BuildCookRun for Win64 and explicitly cooks the generated test map and /Engine/Maps/Entry. The game starts on Entry with the project's LabGameMode. The test map can also be opened in the editor. The script leaves the source INI files unchanged.

Check Package.log and launch the top-level executable in the run's Package-Development or Package-Shipping archive. Keep the entire staged folder together. The archive check confirms that an executable and IoStore containers exist. Launch both configurations separately and verify first load, both profiles, controls, gear, saving, reloading and a clean exit. Record crashes, visual defects and timing on the target PC. Editor automation alone cannot establish packaged behavior.

## Updating from the original release

Use a clean project folder or a new plugin content destination for this build. Existing packages are preserved by the importer. Assets from the first release lack the new target pairs. A previous content folder can therefore trigger missing-fit-morph diagnostics. Preserve character presets separately and import those files with the new editor.

## Troubleshooting

- If PowerShell policy blocks a downloaded script, review it and use the approved script execution method for the machine. Build.cmd respects the configured policy. PowerShell users can invoke .\Tools\Build.ps1 with the same arguments.
- If source imports fail, read the first asset diagnostic. Check skeleton rest poses, morph names, material slots and active import settings in the precise installed engine. Avoid deleting existing packages to force a retry.
- If automation produces no report, inspect Tests.log for module load, discovery and report export errors. Verify the installed engine's command-line syntax and JSON schema before changing test checks.
- Preserve the run directory for diagnosis. The build script does not perform network installation, change engine plugins, sign a distribution or execute a packaged game.

## Epic documentation

- [Scripting the Unreal Editor using Python](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python)
- [Run automation tests](https://dev.epicgames.com/documentation/en-us/unreal-engine/run-automation-tests-in-unreal-engine)
- [Build operations and packaging](https://dev.epicgames.com/documentation/en-us/unreal-engine/build-operations-cooking-packaging-deploying-and-running-projects-in-unreal-engine)


## Verification scope

PowerShell 7.4.19 on Linux parsed the build script and ran the 57 source mesh FBX checks. Isolated checks also exercised the header scanner on synthetic input, explicit directory selection, subprocess exit handling and the non-Windows diagnostic path. Windows PowerShell 5.1, the batch wrapper, installed UE 5.9 headers, import, automation report format, cook and launch still require validation on a Windows machine.
