@echo off
chcp 65001 > nul
title Demarrage de J.A.R.V.I.S. 4.1 Ultimate

if not exist "node_modules\electron\cli.js" (
  echo Installation initiale requise...
  call install.bat
)

if not exist "dist-ui\index.html" (
  echo Compilation de l'interface...
  node ./node_modules/vite/bin/vite.js build --config ui/vite.config.electron.mjs
)

if not exist "logs" mkdir logs
echo Lancement de J.A.R.V.I.S. 4.1 Ultimate...
start "" /B cmd /c "node ./node_modules/electron/cli.js . > logs\runtime.log 2>&1"
exit /b 0
