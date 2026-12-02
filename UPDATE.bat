@echo off
chcp 65001 > nul
setlocal enabledelayedexpansion
title Mise a jour securisee — J.A.R.V.I.S. 4.1 Speed ^& Smart Modes

if not exist "logs" mkdir logs
set "LOG_FILE=logs\update.log"
set "USER_DATA=%APPDATA%\JARVIS-Ultimate"

for /f "usebackq tokens=*" %%t in (`powershell -NoProfile -NonInteractive -Command "Get-Date -Format 'yyyyMMdd-HHmmss'"`) do set "STAMP=%%t"
if "%STAMP%"=="" set "STAMP=manual"

set "BACKUP_DIR=%USER_DATA%\backups\backup-%STAMP%"
set "APP_BACKUP=backups_app\previous-%STAMP%"

echo === Mise a jour JARVIS 4.1 (%date% %time%) === > "%LOG_FILE%"
echo.
echo ========================================================================
echo   MISE A JOUR J.A.R.V.I.S. 4.1 — SPEED ^& SMART MODES
echo   Sauvegarde automatique des donnees et restauration en cas d'echec.
echo ========================================================================
echo.

echo [1/6] Verification de Node.js et fermeture propre de JARVIS...
where node > nul 2>&1
if errorlevel 1 (
  echo [ERREUR] Node.js absent du PATH. Impossible de poursuivre la mise a jour. >> "%LOG_FILE%"
  echo [ERREUR] Node.js n'a pas ete detecte sur ce PC.
  pause
  exit /b 1
)
powershell -NoProfile -NonInteractive -Command "Get-CimInstance Win32_Process -Filter \"Name='electron.exe' OR Name='JARVIS Ultimate.exe'\" | Where-Object { $_.CommandLine -like '*JARVIS*' -or $_.Name -eq 'JARVIS Ultimate.exe' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >> "%LOG_FILE%" 2>&1

echo [2/6] Sauvegarde des donnees utilisateur (%USER_DATA%)...
if exist "%USER_DATA%" (
  if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"
  if exist "%USER_DATA%\jarvis-memory.db" xcopy "%USER_DATA%\jarvis-memory.db" "%BACKUP_DIR%\" /Y /Q > nul 2>&1
  if exist "%USER_DATA%\secrets.bin" xcopy "%USER_DATA%\secrets.bin" "%BACKUP_DIR%\" /Y /Q > nul 2>&1
  if exist "%USER_DATA%\google-tokens.bin" xcopy "%USER_DATA%\google-tokens.bin" "%BACKUP_DIR%\" /Y /Q > nul 2>&1
  echo      Donnees sauvegardees : "%BACKUP_DIR%"
  echo User backup: "%BACKUP_DIR%" >> "%LOG_FILE%"
) else (
  echo      Aucune donnee anterieure trouvee (premiere installation).
)

echo [3/6] Sauvegarde complete du code applicatif precedent...
if not exist "%APP_BACKUP%" mkdir "%APP_BACKUP%"
if exist "main.js" xcopy "main.js" "%APP_BACKUP%\" /Y /Q > nul 2>&1
if exist "preload.js" xcopy "preload.js" "%APP_BACKUP%\" /Y /Q > nul 2>&1
if exist "package.json" xcopy "package.json" "%APP_BACKUP%\" /Y /Q > nul 2>&1
if exist "modules" xcopy "modules" "%APP_BACKUP%\modules\" /E /Y /Q > nul 2>&1
if exist "ui" xcopy "ui" "%APP_BACKUP%\ui\" /E /Y /Q > nul 2>&1
if exist "dist-ui" xcopy "dist-ui" "%APP_BACKUP%\dist-ui\" /E /Y /Q > nul 2>&1
if exist "assets" xcopy "assets" "%APP_BACKUP%\assets\" /E /Y /Q > nul 2>&1
if exist "tests" xcopy "tests" "%APP_BACKUP%\tests\" /E /Y /Q > nul 2>&1
echo      Code sauvegarde : "%APP_BACKUP%"

echo [4/6] Verification et mise a jour des dependances...
set "NEED_NPM=0"
if not exist "node_modules\electron\cli.js" set "NEED_NPM=1"
if not exist "node_modules\vite\bin\vite.js" set "NEED_NPM=1"
if not exist "node_modules\@google\genai\package.json" set "NEED_NPM=1"
if not exist "node_modules\sql.js\package.json" set "NEED_NPM=1"
if "%NEED_NPM%"=="0" (
  echo      Dependances de base deja presentes, verification package.json...
  if exist "%APP_BACKUP%\package.json" (
    fc /b "package.json" "%APP_BACKUP%\package.json" > nul 2>&1
    if errorlevel 1 set "NEED_NPM=1"
  )
)
if "%NEED_NPM%"=="1" (
  echo      Installation des paquets npm en cours...
  call npm install --include=dev --no-audit --no-fund >> "%LOG_FILE%" 2>&1
  if errorlevel 1 (
    echo [ERREUR] Echec npm install. Restauration automatique...
    goto :rollback_auto
  )
) else (
  echo      Dependances a jour (gain de temps et de RAM).
)

echo [5/6] Recompilation de l'interface JARVIS 4.1...
node ./node_modules/vite/bin/vite.js build --config ui/vite.config.electron.mjs >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] Echec compilation interface. Consultez logs\update.log.
  goto :rollback_auto
)

echo [6/6] Verification d'integrite et des modules critiques...
node --check main.js >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] Erreur de syntaxe dans main.js.
  goto :rollback_auto
)
node --check preload.js >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] Erreur de syntaxe dans preload.js.
  goto :rollback_auto
)
node ./tests/verify-core.js >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  echo [ERREUR] Echec de la suite de verification verify-core.js.
  goto :rollback_auto
)

echo.
echo ========================================================================
echo   MISE A JOUR J.A.R.V.I.S. 4.1 TERMINEE AVEC SUCCES !
echo   Vos donnees (memoire, rappels, planning, voyage, cles) sont intactes.
echo   Sauvegarde de securite : "%BACKUP_DIR%"
echo ========================================================================
echo.
pause
exit /b 0

:rollback_auto
echo.
echo ========================================================================
echo   ECHEC DETECTE — RESTAURATION AUTOMATIQUE EN COURS...
echo ========================================================================
echo Rollback triggered at %date% %time% >> "%LOG_FILE%"
if exist "%BACKUP_DIR%\jarvis-memory.db" xcopy "%BACKUP_DIR%\jarvis-memory.db" "%USER_DATA%\" /Y /Q > nul 2>&1
if exist "%BACKUP_DIR%\secrets.bin" xcopy "%BACKUP_DIR%\secrets.bin" "%USER_DATA%\" /Y /Q > nul 2>&1
if exist "%BACKUP_DIR%\google-tokens.bin" xcopy "%BACKUP_DIR%\google-tokens.bin" "%USER_DATA%\" /Y /Q > nul 2>&1
if exist "%APP_BACKUP%\main.js" xcopy "%APP_BACKUP%\*" ".\" /E /Y /Q > nul 2>&1
echo   La version et les donnees precedentes ont ete restaurees.
echo   Consultez "%LOG_FILE%" pour le detail de l'erreur.
pause
exit /b 1
