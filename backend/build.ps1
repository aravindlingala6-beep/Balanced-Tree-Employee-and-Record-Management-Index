$ErrorActionPreference = "Stop"

# Auto-locate g++ if not yet on current session PATH
$gpp = (Get-Command g++ -ErrorAction SilentlyContinue).Source
if (-not $gpp) {
    $candidates = @(
        "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\mingw64\bin\g++.exe",
        "C:\msys64\ucrt64\bin\g++.exe",
        "C:\msys64\mingw64\bin\g++.exe",
        "C:\MinGW\bin\g++.exe"
    )
    foreach ($c in $candidates) {
        if (Test-Path $c) { $gpp = $c; break }
    }
    if (-not $gpp) {
        $found = Get-ChildItem -Path "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Filter "g++.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($found) { $gpp = $found.FullName }
    }
}
if (-not $gpp) {
    throw "Could not find g++.exe. Please install MinGW-w64 / WinLibs and ensure g++ is available."
}

Write-Host "Using compiler: $gpp" -ForegroundColor Cyan
$binDir = Join-Path $PSScriptRoot "bin"
New-Item -ItemType Directory -Force -Path $binDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot "data") | Out-Null

$inc = Join-Path $PSScriptRoot "include"
$commonFlags = @("-std=c++17", "-O3", "-Wall", "-Wextra", "-Wno-unused-parameter", "-static", "-I$inc")

Write-Host "Compiling tests.exe..." -ForegroundColor Yellow
& $gpp @commonFlags (Join-Path $PSScriptRoot "src\tests.cpp") -o (Join-Path $binDir "tests.exe")
if ($LASTEXITCODE -ne 0) { throw "tests.exe compilation failed" }

Write-Host "Compiling benchmark.exe..." -ForegroundColor Yellow
& $gpp @commonFlags (Join-Path $PSScriptRoot "src\benchmark_cli.cpp") -o (Join-Path $binDir "benchmark.exe")
if ($LASTEXITCODE -ne 0) { throw "benchmark.exe compilation failed" }

Write-Host "Compiling server.exe..." -ForegroundColor Yellow
& $gpp @commonFlags (Join-Path $PSScriptRoot "src\main.cpp") -o (Join-Path $binDir "server.exe") -lws2_32 -pthread
if ($LASTEXITCODE -ne 0) { throw "server.exe compilation failed" }

Write-Host "Build succeeded! Binaries in backend\bin\" -ForegroundColor Green

