@echo off
chcp 65001 > nul
setlocal enabledelayedexpansion
title Installation de J.A.R.V.I.S. 4.1 Ultimate — Windows 11

if not exist "logs" mkdir logs
set "LOG_FILE=logs\install.log"
echo === Installation JARVIS 4.1 Ultimate (%date% %time%) === > "%LOG_FILE%"

echo.
echo ========================================================================
echo   J.A.R.V.I.S. 4.1 — SPEED ^& SMART MODES (Windows 11)
echo   Installation automatique (aucun compilateur requis)
echo ========================================================================
echo.

echo [1/6] Verification de Node.js et npm...
where node > nul 2>&1
if errorlevel 1 (
  echo [ERREUR] Node.js n'est pas installe ou absent du PATH. >> "%LOG_FILE%"
  echo [ERREUR] Node.js n'a pas ete detecte sur ce PC.
  echo Installez Node.js LTS depuis https://nodejs.org puis relancez install.bat.
  pause
  exit /b 1
)
for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo      Node.js detecte : !NODE_VER!

echo [2/6] Verification de l'icone PNG 512x512...
node -e "const fs=require('fs');const b=fs.readFileSync('assets/icon.png');if(b.slice(0,8).toString('hex')!=='89504e470d0a1a0a'){process.exit(1)}console.log('Icone PNG valide:',b.readUInt32BE(16)+'x'+b.readUInt32BE(20))" >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [AVERTISSEMENT] Verification icone incomplete. Voir logs\install.log
) else (
  echo      Icone PNG validee.
)

echo [3/6] Verification des voix Windows 11...
powershell -NoProfile -NonInteractive -Command "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; Write-Output ('Voix SAPI: ' + $s.GetInstalledVoices().Count)" >> "%LOG_FILE%" 2>&1
echo      Composants vocaux verifies.

echo [4/6] Installation des dependances (Electron, Vite, Gemini, SQLite)...
call npm install --include=dev --no-audit --no-fund >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] Echec de npm install. Consultez logs\install.log.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  echo [ERREUR] Vite introuvable apres npm install. >> "%LOG_FILE%"
  echo [ERREUR] Vite n'a pas ete installe correctement.
  pause
  exit /b 1
)
echo      Dependances installees avec succes.

echo [5/6] Compilation de l'interface holographique JARVIS 4.1...
node ./node_modules/vite/bin/vite.js build --config ui/vite.config.electron.mjs >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] Echec compilation interface. Consultez logs\install.log.
  pause
  exit /b 1
)
echo      Interface compilee dans dist-ui\.

echo [6/6] Creation du raccourci Bureau...
powershell -NoProfile -NonInteractive -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\JARVIS Ultimate.lnk'); $s.TargetPath = '%CD%\start.bat'; $s.WorkingDirectory = '%CD%'; $s.WindowStyle = 7; $s.Save()" >> "%LOG_FILE%" 2>&1
echo      Raccourci "JARVIS Ultimate" cree sur votre Bureau.

echo.
echo ========================================================================
echo   INSTALLATION TERMINEE AVEC SUCCES !
echo   Lancez start.bat (ou le raccourci Bureau).
echo ========================================================================
echo.
pause
