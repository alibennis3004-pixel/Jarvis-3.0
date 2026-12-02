@echo off
chcp 65001 > nul
setlocal enabledelayedexpansion
title Compilation des executables Windows (.exe) — JARVIS 4.1 Ultimate

if not exist "logs" mkdir logs
set "LOG_FILE=logs\build.log"
echo === Build JARVIS 4.1 (%date% %time%) === > "%LOG_FILE%"

echo.
echo [1/4] Verification des dependances...
if not exist "node_modules\vite\bin\vite.js" (
  call npm install --include=dev --no-audit --no-fund >> "%LOG_FILE%" 2>&1
)
if not exist "node_modules\electron-builder\cli.js" (
  echo [ERREUR] electron-builder absent. Lancez install.bat d'abord.
  pause
  exit /b 1
)

echo [2/4] Verification de assets\icon.png (512x512)...
node -e "const fs=require('fs');const b=fs.readFileSync('assets/icon.png');if(b.slice(0,8).toString('hex')!=='89504e470d0a1a0a'||b.readUInt32BE(16)<256){console.error('PNG invalide');process.exit(1)}" >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] assets\icon.png n'est pas un PNG valide. Voir logs\build.log
  pause
  exit /b 1
)

echo [3/4] Compilation de l'interface React/Vite...
node ./node_modules/vite/bin/vite.js build --config ui/vite.config.electron.mjs >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] Echec compilation interface. Voir logs\build.log
  pause
  exit /b 1
)

echo [4/4] Generation de JARVIS-Setup.exe et JARVIS-Portable.exe...
node ./node_modules/electron-builder/cli.js --win >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] Echec electron-builder. Voir logs\build.log
  pause
  exit /b 1
)

echo.
echo ========================================================================
echo   COMPILATION REUSSIE !
echo   Fichiers generes dans dist-win\ :
echo     - dist-win\JARVIS-Setup.exe
echo     - dist-win\JARVIS-Portable.exe
echo ========================================================================
echo.
pause
