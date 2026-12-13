@echo off
setlocal
powershell.exe -NoLogo -NoProfile -File "%~dp0Tools\Build.ps1" %*
exit /b %errorlevel%
