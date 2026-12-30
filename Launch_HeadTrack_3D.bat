@echo off
setlocal
set "APP_DIR=%~dp0"
set "URL=http://127.0.0.1:8787"
set "PY=%APP_DIR%.venv\Scripts\python.exe"
if not exist "%PY%" set "PY=python"

powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue; if (-not $c) { exit 1 }" >nul 2>&1
if errorlevel 1 (
    start "HeadTrack 3D Window Server" /min "%PY%" "%APP_DIR%server.py"
    timeout /t 2 /nobreak >nul
)

start "" "%URL%"
endlocal
