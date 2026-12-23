@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)" >nul 2>nul
if errorlevel 1 (
  echo CaracAL+ needs Node.js 22 or newer: https://nodejs.org/
  pause
  exit /b 1
)
if not exist vendor\caracAL\node_modules\jsdom (
  echo Installing the packages. This happens once.
  pushd vendor\caracAL
  call npm ci --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    popd
    pause
    exit /b 1
  )
  popd
)
node scripts\launcher.js %*
pause
