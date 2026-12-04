@echo off
cd /d "%~dp0"
if not exist "runtime\node.exe" (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Setup.ps1"
  if errorlevel 1 (pause & exit /b 1)
)
"%~dp0runtime\node.exe" "%~dp0server.cjs"
pause
