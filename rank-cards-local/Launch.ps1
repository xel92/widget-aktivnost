param([switch]$ServicesOnly)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$mutex = New-Object Threading.Mutex($false, 'Local\RankCardsLauncher17893')
$locked = $false
try {
    try { $locked = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { exit 0 }
    $settingsFile = Join-Path $PSScriptRoot 'data\launcher.json'
    if (-not (Test-Path $settingsFile)) { throw 'Run Install.cmd once before using the launcher.' }
    $cfg = Get-Content $settingsFile -Raw -Encoding UTF8 | ConvertFrom-Json
    function Start-App($exe) {
        if (-not $exe) { return }
        if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { throw "File not found: $exe" }
        $running = Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath -eq $exe }
        if (-not $running) { Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) | Out-Null }
    }
    Start-App $cfg.streamerBot
    $healthy = $false
    try { $health = Invoke-RestMethod 'http://127.0.0.1:17893/api/status' -TimeoutSec 2; $healthy = $health.app -eq 'rank-cards-local' } catch {}
    if (-not $healthy) {
        $node = Join-Path $PSScriptRoot 'runtime\node.exe'
        if (-not (Test-Path $node)) { & "$PSScriptRoot\Setup.ps1" }
        $server = Join-Path $PSScriptRoot 'server.cjs'
        Start-Process -FilePath $node -ArgumentList ('"' + $server + '"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput "$PSScriptRoot\data\server.log" -RedirectStandardError "$PSScriptRoot\data\server-error.log" | Out-Null
        for ($i=0; $i -lt 30; $i++) {
            Start-Sleep -Milliseconds 300
            try { $health = Invoke-RestMethod 'http://127.0.0.1:17893/api/status' -TimeoutSec 1; if ($health.app -eq 'rank-cards-local') { $healthy = $true; break } } catch {}
        }
        if (-not $healthy) { throw 'Rank server failed to start. See data\server-error.log (port 17893 may be occupied).' }
    }
    if ($cfg.timer) {
        $timerReady=$false
        try { $tcp=New-Object Net.Sockets.TcpClient; $task=$tcp.ConnectAsync('127.0.0.1',18390); $timerReady=$task.Wait(500) -and $tcp.Connected } catch {} finally { if($tcp){$tcp.Dispose()} }
        $stamp=Join-Path $PSScriptRoot 'data\timer-starting.txt'
        if((Test-Path $stamp) -and ((Get-Date)-(Get-Item $stamp).LastWriteTime).TotalSeconds -lt 30){$timerReady=$true}
        if(-not $timerReady){
            Set-Content $stamp (Get-Date -Format o)
            $timerPath=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot ([string]$cfg.timer)))
            if(-not(Test-Path -LiteralPath $timerPath -PathType Leaf)){throw "Timer launcher missing: $timerPath"}
            $ext=[IO.Path]::GetExtension($timerPath).ToLowerInvariant()
            if($ext -eq '.exe'){Start-App $timerPath}
            elseif($ext -eq '.ps1'){Start-Process powershell.exe -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File "'+$timerPath+'"') -WorkingDirectory (Split-Path $timerPath)}
            elseif($ext -in @('.cmd','.bat')){Start-Process -FilePath $timerPath -WorkingDirectory (Split-Path $timerPath)}
        }
    }
    if (-not $ServicesOnly) { Start-App $cfg.obs }
} catch {
    New-Item -ItemType Directory -Force "$PSScriptRoot\data" | Out-Null
    $_ | Out-String | Add-Content "$PSScriptRoot\data\launcher-error.log"
    if(-not $ServicesOnly){Add-Type -AssemblyName System.Windows.Forms;[Windows.Forms.MessageBox]::Show($_.Exception.Message,'OBS launcher') | Out-Null}
    exit 1
} finally { if ($locked) { $mutex.ReleaseMutex() }; $mutex.Dispose() }
