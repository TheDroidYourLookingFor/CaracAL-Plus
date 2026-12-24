@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)" >nul 2>nul
if errorlevel 1 (
  echo CaracAL+ needs Node.js 22 or newer: https://nodejs.org/
  pause
  exit /b 1
)
node -e "const dir='./vendor/caracAL/';const deps=require(dir+'package.json').dependencies;for(const name of ['alpathfinder','typed-adventureland'])if(require(dir+'node_modules/'+name+'/package.json').version!==deps[name])process.exit(1);require.resolve(dir+'node_modules/jsdom')" 2>nul
if errorlevel 1 (
  echo Installing or updating the packages.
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
