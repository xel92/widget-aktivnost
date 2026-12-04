@echo off
cd /d "%~dp0"
if not exist "data\launcher.json" (
 powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install.ps1"
 if errorlevel 1 exit /b 1
)
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0Launch.ps1"
exit /b
