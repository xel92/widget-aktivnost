$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$version = 'v24.11.1'
$archive = "node-$version-win-x64.zip"
$url = "https://nodejs.org/dist/$version"
$temporary = Join-Path $PSScriptRoot '.setup'
New-Item -ItemType Directory -Force $temporary | Out-Null
try {
    Write-Host 'Downloading official Node.js runtime (first run only)...'
    Invoke-WebRequest "$url/$archive" -OutFile "$temporary\$archive" -UseBasicParsing
    Invoke-WebRequest "$url/SHASUMS256.txt" -OutFile "$temporary\SHA.txt" -UseBasicParsing
    $line = Get-Content "$temporary\SHA.txt" | Where-Object { $_ -match "  $([regex]::Escape($archive))$" }
    if (-not $line) { throw 'Checksum not found' }
    $expected = ($line -split '\s+')[0]
    if ((Get-FileHash "$temporary\$archive" -Algorithm SHA256).Hash -ne $expected) { throw 'Checksum mismatch' }
    Expand-Archive "$temporary\$archive" -DestinationPath $temporary -Force
    New-Item -ItemType Directory -Force 'runtime' | Out-Null
    Copy-Item "$temporary\node-$version-win-x64\node.exe" 'runtime\node.exe'
    Copy-Item "$temporary\node-$version-win-x64\LICENSE" 'runtime\LICENSE'
    Write-Host 'Ready. Keep the runtime and data folders when moving to another PC.'
} finally { Remove-Item $temporary -Recurse -Force -ErrorAction SilentlyContinue }
