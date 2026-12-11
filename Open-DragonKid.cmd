@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  pause
  exit /b 1
)
node "%~dp0scripts\dragonkid-local.mjs"
if errorlevel 1 (
  echo Failed to start the Live2D preview. See the error above.
  pause
)
