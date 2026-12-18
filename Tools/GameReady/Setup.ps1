$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    npm.cmd ci --no-audit --no-fund --ignore-scripts
    if ($LASTEXITCODE) { throw 'Node dependency installation failed' }
    if (!(Test-Path -LiteralPath '.venv/Scripts/python.exe')) {
        uv venv --python 3.12 .venv
        if ($LASTEXITCODE) { throw 'Python environment creation failed' }
    }
    uv pip install --python .venv/Scripts/python.exe -r requirements.txt
    if ($LASTEXITCODE) { throw 'Geometry library installation failed' }
    & .venv/Scripts/python.exe portraits.py
    if ($LASTEXITCODE) { throw 'Portrait calibration failed' }
} finally {
    Pop-Location
}
