@echo off
echo ============================================================
echo   HIGH RISK MOTHER TRACKER - CCMC
echo   Maternal Health Monitoring and Decision Support Platform
echo ============================================================
echo.
echo [1/1] Starting server (Node.js + React)...
echo       Loading 34 PHC sheets -- please wait ~10 seconds...
echo.

start "CCMC Server" cmd /k "cd /d "%~dp0" && npm install --no-fund --no-audit && node server.js"

echo Waiting for Excel to load...
timeout /t 12 /nobreak >nul

start "" "http://localhost:8001"

echo.
echo ============================================================
echo   App is now open in your browser.
echo.
echo   LOCAL  : http://localhost:8001
echo.
echo   First time? Set a password: npm run set-password CHO
echo ============================================================
pause
