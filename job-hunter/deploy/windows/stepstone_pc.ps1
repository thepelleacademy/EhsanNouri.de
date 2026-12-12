# Daily StepStone search on Ehsan's own PC (StepStone blocks GitHub's and Hetzner's servers).
#
# 1. pulls the latest code, 2. searches StepStone slowly (settings: job-hunter/profile.yaml -> stepstone,
# stops on the first refusal), 3. writes job-hunter/data/stepstone.enc.json ENCRYPTED with the dashboard
# login, 4. commits and pushes only that file. The next GitHub run (every 6 h) scores it with the rest.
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
function Log($msg) { "$(Get-Date -Format s)  $msg" | Tee-Object -FilePath $log -Append }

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

# --- search ---
Set-Location $jh
& $py -m hunter stepstone --out data/stepstone.enc.json --days $Days 2>&1 | ForEach-Object { Log $_ }
$code = $LASTEXITCODE
if ($code -ne 0) {
    Log "StepStone search ended with code $code (no jobs, refused, or missing login) - not committing"
    exit $code
}

# --- commit + push only the result file ---
Set-Location $repo
git add job-hunter/data/stepstone.enc.json
git diff --cached --quiet
if ($LASTEXITCODE -eq 0) { Log 'no change to commit'; exit 0 }
git commit -q -m "data: StepStone from PC $(Get-Date -Format yyyy-MM-dd)" -- job-hunter/data/stepstone.enc.json
git pull --rebase -q 2>&1 | ForEach-Object { Log "git: $_" }
git push -q 2>&1 | ForEach-Object { Log "git: $_" }
if ($LASTEXITCODE -ne 0) { Log 'push failed - will retry on the next run'; exit 4 }
Log 'pushed data/stepstone.enc.json'
