# Daily PC sync for Job Hunter: the StepStone search (StepStone blocks GitHub's and Hetzner's servers)
# LinkedIn (public job pages, small volume) and the AI Job Search read-back (tracker status, /rank
# verdicts and job-alert emails from XING / Indeed).
#
# 1. pulls the latest code, 2. searches StepStone slowly (settings: job-hunter/profile.yaml -> stepstone,
# stops on the first refusal), 3. writes job-hunter/data/stepstone.enc.json ENCRYPTED with the dashboard
# login, 4. exports AI Job Search decisions to data/ajs_status.enc.json, 5. commits and pushes only
# those two files. The next GitHub run (every 6 h) scores it with the rest.
#
# Login: JOB_USERNAME / JOB_PASSWORD from the environment, or from the .env file of the AI Job Search
# folder (one place for the secret). Installed as a scheduled task by install_task.ps1.
param(
    [string]$EnvFile = (Join-Path $env:USERPROFILE 'Documents\AI Job Search\.env'),
    [int]$Days = 7
)
$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$jh = Join-Path $repo 'job-hunter'
$localDir = Join-Path $jh '.local'
New-Item -ItemType Directory -Force -Path $localDir | Out-Null
$log = Join-Path $localDir 'stepstone.log'
function Log($msg) { $line = "$(Get-Date -Format s)  $msg"; Write-Output $line; Add-Content -Path $log -Value $line -Encoding UTF8 }

# --- login (only these two keys are read from the .env file) ---
foreach ($k in 'JOB_USERNAME', 'JOB_PASSWORD') {
    if (-not [Environment]::GetEnvironmentVariable($k) -and (Test-Path $EnvFile)) {
        $line = Get-Content $EnvFile | Where-Object { $_ -match "^\s*$k\s*=" } | Select-Object -First 1
        if ($line) { [Environment]::SetEnvironmentVariable($k, ($line -split '=', 2)[1].Trim().Trim('"').Trim("'"), 'Process') }
    }
}
if (-not $env:JOB_USERNAME -or -not $env:JOB_PASSWORD) {
    Log "JOB_USERNAME / JOB_PASSWORD missing (env or $EnvFile) - nothing done"
    exit 3
}

Set-Location $repo
git pull --rebase --autostash -q 2>&1 | ForEach-Object { Log "git: $_" }

# --- Python venv for job-hunter (kept in job-hunter/.local, gitignored) ---
$venv = Join-Path $localDir 'venv'
$py = Join-Path $venv 'Scripts\python.exe'
if (-not (Test-Path $py)) {
    Log 'creating venv'
    python -m venv $venv
}
& $py -m pip install -q -r (Join-Path $jh 'requirements.txt') 2>&1 | ForEach-Object { Log "pip: $_" }

# --- 1) StepStone search ---
Set-Location $jh
& $py -m hunter stepstone --out data/stepstone.enc.json --days $Days 2>&1 | ForEach-Object { Log $_ }
$stepCode = $LASTEXITCODE
if ($stepCode -ne 0) { Log "StepStone search ended with code $stepCode (no jobs, refused, or missing login)" }
$files = @()
if ($stepCode -eq 0) { $files += 'job-hunter/data/stepstone.enc.json' }

# --- 1b) LinkedIn public job pages (small volume; profile.yaml -> linkedin) ---
& $py -m hunter linkedin --out data/linkedin.enc.json --days $Days 2>&1 | ForEach-Object { Log $_ }
if ($LASTEXITCODE -eq 0) { $files += 'job-hunter/data/linkedin.enc.json' }
else { Log "LinkedIn search ended with code $LASTEXITCODE (no jobs, refused, or missing login)" }

# --- 2) AI Job Search read-back: tracker status + /rank verdicts (only if that folder exists) ---
$ajs = Join-Path (Split-Path $EnvFile -Parent) 'tools\export_to_job_hunter.py'
if (Test-Path $ajs) {
    python $ajs --out (Join-Path $jh 'data\ajs_status.enc.json') 2>&1 | ForEach-Object { Log "ajs: $_" }
    if ($LASTEXITCODE -eq 0) { $files += 'job-hunter/data/ajs_status.enc.json' }
} else { Log "AI Job Search not found next to $EnvFile - skipping the status export" }

if (-not $files) { Log 'nothing to commit'; exit 1 }

# --- 3) commit + push only these result files ---
Set-Location $repo
git add -- $files
git diff --cached --quiet
if ($LASTEXITCODE -eq 0) { Log 'no change to commit'; exit 0 }
$msg = 'data: PC sync ' + (Get-Date -Format yyyy-MM-dd)
git commit -q -m $msg -- $files
git pull --rebase -q 2>&1 | ForEach-Object { Log "git: $_" }
git push -q 2>&1 | ForEach-Object { Log "git: $_" }
if ($LASTEXITCODE -ne 0) { Log 'push failed - will retry on the next run'; exit 4 }
Log ("pushed " + ($files -join ', '))
