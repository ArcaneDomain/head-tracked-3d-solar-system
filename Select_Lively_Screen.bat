@echo off
setlocal EnableDelayedExpansion
title Head-Tracked 3D Solar System - Select Lively Monitor

set "LIVELY_EXE=C:\Program Files\Lively Wallpaper\Lively.exe"
if not exist "%LIVELY_EXE%" set "LIVELY_EXE=%LOCALAPPDATA%\Programs\Lively Wallpaper\Lively.exe"
if not exist "%LIVELY_EXE%" (
    echo Could not find Lively.exe. Please install Lively Wallpaper first.
    pause
    exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Add-Type -AssemblyName System.Windows.Forms; " ^
  "$screens = [System.Windows.Forms.Screen]::AllScreens; " ^
  "Write-Host 'Connected Monitors:' -ForegroundColor Cyan; " ^
  "for ($i = 0; $i -lt $screens.Count; $i++) { " ^
  "  $s = $screens[$i]; " ^
  "  $p = if ($s.Primary) { 'Primary' } else { 'Secondary' }; " ^
  "  Write-Host ('  [{0}] {1}  {2}x{3}  ({4})' -f ($i + 1), $s.DeviceName, $s.Bounds.Width, $s.Bounds.Height, $p) " ^
  "}; " ^
  "Write-Host '  [A] All / Span / Duplicate (open Lively Screen Layout)'; " ^
  "$choice = Read-Host 'Select monitor number (or A)'; " ^
  "$wp = $null; " ^
  "foreach ($root in @(\"$env:LOCALAPPDATA\Lively Wallpaper\Library\SaveData\wptmp\", \"$env:LOCALAPPDATA\Lively Wallpaper\Library\wallpapers\")) { " ^
  "  if (Test-Path $root) { " ^
  "    Get-ChildItem $root -Directory -ErrorAction SilentlyContinue | ForEach-Object { " ^
  "      $info = Join-Path $_.FullName 'LivelyInfo.json'; " ^
  "      if ((Test-Path $info) -and ((Get-Content $info -Raw) -match 'Head-Tracked 3D')) { $wp = $_.FullName } " ^
  "    } " ^
  "  } " ^
  "}; " ^
  "if (-not $wp) { Write-Host 'Could not locate Head-Tracked 3D Solar System in Lively Library.' -ForegroundColor Red; exit 1 }; " ^
  "if ($choice -match '^[Aa]$') { " ^
  "  Start-Process '%LIVELY_EXE%'; " ^
  "  Write-Host 'In Lively, click the Monitor icon (top right) to choose Selected Screen, Span, or Duplicate.' -ForegroundColor Green " ^
  "} elseif ($choice -match '^\d+$') { " ^
  "  & '%LIVELY_EXE%' setwp --file $wp --monitor ([int]$choice); " ^
  "  Write-Host ('Moved wallpaper to Monitor ' + $choice) -ForegroundColor Green " ^
  "} else { Write-Host 'Cancelled.' }"

pause
endlocal
