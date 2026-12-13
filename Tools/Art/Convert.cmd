@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "input=%~f1"
if not defined input for %%f in ("%~dp0CL_*.glb") do if exist "%%~ff" set "input=%%~ff"
if not defined input (
  echo Drag a Character Lab GLB onto Convert.cmd, or extract the entire export kit first.
  goto fail
)
if defined BLENDER_EXE if exist "%BLENDER_EXE%" goto run
set "BLENDER_EXE="
for /f "delims=" %%b in ('where.exe blender.exe 2^>nul') do if not defined BLENDER_EXE set "BLENDER_EXE=%%b"
if not defined BLENDER_EXE for /d %%d in ("%ProgramFiles%\Blender Foundation\Blender *") do if exist "%%~fd\blender.exe" set "BLENDER_EXE=%%~fd\blender.exe"
if not defined BLENDER_EXE (
  echo Blender was not found. Install Blender or set BLENDER_EXE to its full executable path.
  goto fail
)
:run
"%BLENDER_EXE%" -b --factory-startup --python-exit-code 1 -P "%~dp0convert_character.py" -- "%input%"
if errorlevel 1 goto fail
echo FBX files are in the new folder next to your GLB.
pause
exit /b 0
:fail
pause
exit /b 1
