$ErrorActionPreference='Stop'
try {
 $health=Invoke-RestMethod 'http://127.0.0.1:17893/api/status' -TimeoutSec 2
 if($health.app -ne 'rank-cards-local'){throw 'This port belongs to another application.'}
 Invoke-RestMethod 'http://127.0.0.1:17893/api/shutdown' -Method Post -ContentType 'application/json' -Body '{}' | Out-Null
} catch {Write-Host $_.Exception.Message}
