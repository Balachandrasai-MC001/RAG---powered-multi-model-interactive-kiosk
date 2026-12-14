# One-click start for the kiosk (Windows). Run from the repo root:  .\start.ps1
# Starts Docker Desktop + Postgres, the FastAPI backend, the React frontend, then opens the browser.

$root = $PSScriptRoot
Set-Location $root

function Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }

# 1. Docker Desktop
Step "Checking Docker"
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Starting Docker Desktop (this can take a minute)..."
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Seconds 3
        docker info *> $null
        if ($LASTEXITCODE -eq 0) { break }
    }
    if ($LASTEXITCODE -ne 0) { Write-Host "Docker did not start. Open Docker Desktop manually and re-run." -ForegroundColor Red; exit 1 }
}

# 2. Database
Step "Starting database"
docker compose up -d
for ($i = 0; $i -lt 30; $i++) {
    docker exec kiosk-db pg_isready -U kiosk -d kiosk *> $null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 2
}

# 3. First-time setup (skipped on later runs)
if (-not (Test-Path "$root\.env")) { Copy-Item "$root\.env.example" "$root\.env"; Write-Host "Created .env - add your API keys there for full voice/AI." -ForegroundColor Yellow }
if (-not (Test-Path "$root\backend\.venv")) {
    Step "Creating Python environment (first run only)"
    python -m venv "$root\backend\.venv"
    & "$root\backend\.venv\Scripts\pip" install -r "$root\backend\requirements.txt"
}
if (-not (Test-Path "$root\frontend\node_modules")) {
    Step "Installing frontend packages (first run only)"
    Push-Location "$root\frontend"; npm install; Pop-Location
}

# 4. Load sample data if the database is empty
$count = (docker exec kiosk-db psql -U kiosk -d kiosk -tAc "select count(*) from college_records" 2>$null)
if (-not $count -or [int]$count -eq 0) {
    Step "Loading sample college records"
    Push-Location "$root\backend"; & ".\.venv\Scripts\python" -m scripts.ingest_sample; Pop-Location
}

# 5. Backend + frontend, each in its own window (close the windows to stop them)
Step "Starting backend (port 8000) and frontend (port 5173)"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; .\.venv\Scripts\python -m uvicorn app.main:app --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Start-Sleep -Seconds 6
Start-Process "http://localhost:5173"
Write-Host "Kiosk is starting at http://localhost:5173" -ForegroundColor Green
