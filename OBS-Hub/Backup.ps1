$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$dialog=New-Object Windows.Forms.SaveFileDialog
$dialog.Title='Save private OBS Hub backup (contains local passwords)'
$dialog.Filter='ZIP archive|*.zip';$dialog.FileName='OBS-Hub-backup-'+(Get-Date -Format 'yyyy-MM-dd-HHmm')+'.zip'
if($dialog.ShowDialog() -ne 'OK'){exit}
if($dialog.FileName.StartsWith($PSScriptRoot+[IO.Path]::DirectorySeparatorChar)){throw 'Choose a destination outside the application folder.'}
& "$PSScriptRoot\Stop.ps1"
Start-Sleep -Seconds 1
Compress-Archive -Path "$PSScriptRoot\*" -DestinationPath $dialog.FileName -CompressionLevel Optimal
[Windows.Forms.MessageBox]::Show('Backup saved. Keep it private: it contains settings and passwords. Start OBS Hub again using its shortcut.','Backup') | Out-Null
