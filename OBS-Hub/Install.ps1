$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
Add-Type -AssemblyName System.Windows.Forms
function Choose-File($title,$filter,$suggestion){
    $dialog=New-Object Windows.Forms.OpenFileDialog
    $dialog.Title=$title; $dialog.Filter=$filter
    if($suggestion -and (Test-Path -LiteralPath $suggestion)){$dialog.FileName=$suggestion}
    if($dialog.ShowDialog() -ne 'OK'){throw 'Setup cancelled. No shortcut was installed.'}
    return $dialog.FileName
}
try {
    New-Item -ItemType Directory -Force 'data' | Out-Null
    $previous=$null
    if(Test-Path 'data\launcher.json'){$previous=Get-Content 'data\launcher.json' -Raw -Encoding UTF8 | ConvertFrom-Json}
    $obs=Choose-File 'Select OBS obs64.exe' 'OBS|obs64.exe' $(if($previous){$previous.obs}else{"$env:ProgramFiles\obs-studio\bin\64bit\obs64.exe"})
    $bot=Choose-File 'Select Streamer.bot.exe' 'Streamer.bot|Streamer.bot.exe' $(if($previous){$previous.streamerBot}else{''})
    $timer=$(if($previous){$previous.timer}else{''})
    if($timer -and -not [IO.Path]::IsPathRooted($timer)){$timer=Join-Path $PSScriptRoot $timer}
    $previousTimer=$timer
    if(-not $timer){
        . "$PSScriptRoot\Find-Timer.ps1"
        $candidates=@(Find-TimerFiles)
        $candidates | Set-Content 'data\timer-search.txt' -Encoding UTF8
        $launchers=@($candidates | Where-Object {[IO.Path]::GetExtension($_) -in @('.cmd','.bat','.ps1')})
        if($launchers.Count -eq 1){$timer=$launchers[0]}
        elseif($candidates.Count){[Windows.Forms.MessageBox]::Show(('Timer files found (see data/timer-search.txt): '+($candidates -join [Environment]::NewLine)),'Timer search') | Out-Null}
    }
    if([Windows.Forms.MessageBox]::Show('Add the stream timer launcher to automatic startup?','Stream timer','YesNo') -eq 'Yes'){
        $timer=Choose-File 'Select timer launcher' 'Launcher|*.exe;*.cmd;*.bat;*.ps1' $timer
    }else{$timer=$previousTimer}
    if($timer -and (Test-Path -LiteralPath $timer)){
        $target=Join-Path $PSScriptRoot 'panels\timer'
        $origin=Split-Path $timer
        if($origin -in @($env:USERPROFILE,[Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('MyDocuments'),(Join-Path $env:USERPROFILE 'Downloads'))){throw 'Place the timer in its own application folder before importing; a whole personal folder will not be copied.'}
        if($origin -eq $PSScriptRoot -or $PSScriptRoot.StartsWith($origin+[IO.Path]::DirectorySeparatorChar)){throw 'Timer must be in its own application folder before importing.'}
        if(-not(Test-Path $target)){New-Item -ItemType Directory -Force $target | Out-Null;Get-ChildItem -LiteralPath $origin -Force | Copy-Item -Destination $target -Recurse -Force}
        $timer='panels\timer\'+(Split-Path $timer -Leaf)
    }
    @{obs=$obs;streamerBot=$bot;timer=$timer} | ConvertTo-Json | Set-Content 'data\launcher.json' -Encoding UTF8
    $duck='C:\Users\jojo\Desktop\PNGTuber_Duck_OBS_V5_8_6_AUTH_FIX\dock.html'
    if(-not(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'panels\pngtuber-duck\dock.html')) -and -not(Test-Path -LiteralPath $duck)){
        if([Windows.Forms.MessageBox]::Show('Locate PNGTuber Duck dock.html?','PNGTuber Duck','YesNo') -eq 'Yes'){$duck=Choose-File 'Select Duck dock.html' 'HTML|dock.html' ''}
    }
    $duckTarget=Join-Path $PSScriptRoot 'panels\pngtuber-duck'
    if((Test-Path -LiteralPath $duck) -and -not(Test-Path $duckTarget)){
        New-Item -ItemType Directory -Force $duckTarget | Out-Null
        Get-ChildItem -LiteralPath (Split-Path $duck) -Force | Copy-Item -Destination $duckTarget -Recurse -Force
    }
    @{ 'pngtuber-duck'='panels/pngtuber-duck' } | ConvertTo-Json | Set-Content 'data\local-panels.json' -Encoding UTF8
    $panels=@(@{title='PNGTuber Duck';url='http://127.0.0.1:17893/panels/pngtuber-duck/dock.html'},@{title='Таймер стрима';url='http://127.0.0.1:18390/'})
    if(Test-Path 'data\hub.json'){$panels=@(Get-Content 'data\hub.json' -Raw -Encoding UTF8 | ConvertFrom-Json)}
    $globalIni=Join-Path $env:APPDATA 'obs-studio\global.ini'
    if(Test-Path $globalIni){
        $line=Get-Content $globalIni -Encoding UTF8 | Where-Object {$_ -match '^ExtraBrowserDocks='} | Select-Object -First 1
        if($line){try{
            $imported=$line.Substring('ExtraBrowserDocks='.Length) | ConvertFrom-Json
            foreach($panel in $imported){
                $url=[string]$panel.url
                if($url -match '^https?://' -and $url -notmatch '^http://127\.0\.0\.1:17893/' -and $url -notin @($panels.url)){$panels+=@{title=[string]$panel.title;url=$url}}
            }
        }catch{Write-Host 'Could not import OBS docks; known panels are included.'}}
    }
    ConvertTo-Json -InputObject @($panels) -Depth 5 | Set-Content 'data\hub.json' -Encoding UTF8
    $shell=New-Object -ComObject WScript.Shell
    $shortcut=$shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'OBS + Streamer.bot.lnk'))
    $shortcut.TargetPath="$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $shortcut.Arguments='-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "'+(Join-Path $PSScriptRoot 'Launch.ps1')+'"'
    $shortcut.WorkingDirectory=$PSScriptRoot;$shortcut.IconLocation=$obs+',0';$shortcut.Save()
    [Windows.Forms.MessageBox]::Show('Shortcut created. In OBS add custom docks: http://127.0.0.1:17893/hub and http://127.0.0.1:17893/ranks?dock=1 . For automatic startup from any OBS shortcut, add obs-startup.lua in Tools > Scripts. Enable Auto Start for the Streamer.bot WebSocket server.','Ready') | Out-Null
}catch{[Windows.Forms.MessageBox]::Show($_.Exception.Message,'Setup error') | Out-Null;exit 1}
