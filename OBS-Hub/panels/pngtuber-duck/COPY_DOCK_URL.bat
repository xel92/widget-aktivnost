@echo off
chcp 65001 >nul
set "DUCK_DOCK_FILE=%~dp0dock.html"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p=$env:DUCK_DOCK_FILE; $url=([System.Uri]$p).AbsoluteUri; Set-Clipboard -Value $url; Write-Host 'Dock URL copied to clipboard:'; Write-Host $url"
echo.
echo In OBS: View - Docks - Custom Browser Docks, create dock and paste the URL.
pause
