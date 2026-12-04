# Read-only search in common user folders. Never executes discovered files.
function Find-TimerFiles {
    $roots=@([Environment]::GetFolderPath('Desktop'),(Join-Path $env:USERPROFILE 'Downloads'),[Environment]::GetFolderPath('MyDocuments')) | Select-Object -Unique
    $found=New-Object 'System.Collections.Generic.List[string]'
    foreach($root in $roots){
        if(-not(Test-Path $root)){continue}
        Get-ChildItem -LiteralPath $root -File -Recurse -Depth 4 -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in @('.cmd','.bat','.ps1','.py','.js','.json') -and $_.Length -lt 1MB -and $_.FullName -notmatch '\\(node_modules|\.git|venv|\.venv)\\' -and $_.FullName -notlike "$PSScriptRoot\*" } | ForEach-Object {
            if(Select-String -LiteralPath $_.FullName -Pattern '18390' -Quiet -ErrorAction SilentlyContinue){$found.Add($_.FullName)}
        }
    }
    return $found.ToArray()
}
