$ErrorActionPreference = "Stop"

$root = $PSScriptRoot
$serverExe = Join-Path $root "backend\bin\server.exe"

if (-not (Test-Path $serverExe)) {
    Write-Host "C++ server binary not found. Building backend first..." -ForegroundColor Yellow
    & (Join-Path $root "backend\build.ps1")
}

Write-Host "Starting C++17 REST Server on http://127.0.0.1:8080 ..." -ForegroundColor Cyan
$backendProc = Start-Process -FilePath $serverExe -WorkingDirectory (Join-Path $root "backend") -PassThru

Start-Sleep -Seconds 1
Write-Host "Starting Vite React Frontend on http://localhost:5173 ..." -ForegroundColor Cyan
try {
    npm --prefix (Join-Path $root "frontend") run dev
} finally {
    if ($backendProc -and -not $backendProc.HasExited) {
        Write-Host "Stopping C++17 backend server..." -ForegroundColor Yellow
        Stop-Process -Id $backendProc.Id -Force
    }
}

