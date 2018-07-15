#requires -Version 7
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
if(Test-Path .runtime/registry.sqlite){throw 'Use a fresh release copy for the launcher check'}
function Invoke-Desk([string]$route,[hashtable]$payload){
    Invoke-RestMethod "http://127.0.0.1:8741/$route" -Method Post -Headers @{'X-Diploma'='local'} -ContentType 'application/json' -Body ($payload|ConvertTo-Json -Depth 7 -Compress)
}
foreach ($phase in 'save','read'){
    $shell=Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c run.bat' -WindowStyle Hidden -PassThru -RedirectStandardOutput ".runtime/$phase.out" -RedirectStandardError ".runtime/$phase.log"
    $child=$null
    try {
        $until=[datetime]::UtcNow.AddSeconds(90)
        do {
            Start-Sleep -Milliseconds 400
            if ($shell.HasExited -or [datetime]::UtcNow -gt $until){throw 'Launcher unavailable. Check ports 8741 and 8742.'}
            $child=Get-CimInstance Win32_Process -Filter "ParentProcessId=$($shell.Id) AND Name='node.exe'" |
                Where-Object {$_.ExecutablePath -eq (Resolve-Path '.tools/node-v24.22.3-win-x64/node.exe').Path -and $_.CommandLine.Contains('src/main.ts')}
        } until ($child -and (Select-String -Path ".runtime/$phase.out" -SimpleMatch 'Issuer desk' -Quiet))
        if ($phase -eq 'save'){
            Invoke-Desk write @{request='enable-local';command=@{type='register';issuer=1;enabled=$true}}|Out-Null
            $result=Invoke-Desk write @{request='issue-local';command=@{type='issue';issuer=1;records=@(@{recipient='Learner 19';year='2026';award='Robotics';grade='Pass'})}}
            $serial=$result.serials[0]
        }
        $state=Invoke-Desk state @{}
        if (!$serial -or $state.records.Count -ne 1 -or $state.records[0].serial -ne $serial -or $state.records[0].status -ne 'Valid'){throw 'Unexpected registry state'}
        Write-Output "PASS run.bat $phase and valid credential"
    } finally {
        if ($child -and !$shell.HasExited) {
            $running=Get-CimInstance Win32_Process -Filter "ProcessId=$($child.ProcessId)"
            if ($running.ParentProcessId -eq $shell.Id -and $running.CreationDate -eq $child.CreationDate){
                Stop-Process -Id $child.ProcessId
            }
        }
        if (!$shell.WaitForExit(5000)){Stop-Process -Id $shell.Id}
    }
}
