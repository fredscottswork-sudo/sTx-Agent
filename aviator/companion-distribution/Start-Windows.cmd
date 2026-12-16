@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or newer, then run this file again.
  pause
  exit /b 1
)
call npm ci --omit=dev
if errorlevel 1 goto failed
call npm run browser:install
if errorlevel 1 goto failed
echo Open http://127.0.0.1:4318 in your browser. Leave this window open.
call npm start
pause
exit /b
:failed
echo Setup failed. Check Node.js version and internet access. No casino token is required.
pause
exit /b 1
