# Registers the daily StepStone search (stepstone_pc.ps1) as a Windows scheduled task for the current user.
# Run once in PowerShell from this folder:   powershell -ExecutionPolicy Bypass -File .\install_task.ps1
# Remove again with:                          Unregister-ScheduledTask -TaskName 'JobHunter StepStone' -Confirm:$false
param([string]$Time = '11:30')

$script = Join-Path $PSScriptRoot 'stepstone_pc.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$daily = New-ScheduledTaskTrigger -Daily -At $Time
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'JobHunter StepStone' -Action $action -Trigger $daily -Settings $settings `
    -Description 'Daily StepStone search for Job Hunter (job.ehsannouri.de), pushed encrypted to GitHub' -Force | Out-Null

Write-Host "Installed: 'JobHunter StepStone' runs daily at $Time (or as soon as the PC is on after that)."
Write-Host "Test it now with:  Start-ScheduledTask -TaskName 'JobHunter StepStone'"
Write-Host "Log: $(Join-Path $PSScriptRoot '..\..\.local\stepstone.log')"
