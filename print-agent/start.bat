@echo off
title Cyber Cafe Print Agent (SumatraPDF)
cd /d "%~dp0"

if not exist ".env" (
  echo [ERROR] .env file missing in print-agent folder!
  echo Please copy .env.example to .env and set SERVER_URL, AGENT_SECRET, PRINTER_NAME.
  pause
  exit /b 1
)

:loop
echo [%date% %time%] Starting Print Agent...
node src\index.js
echo [%date% %time%] Print Agent exited with code %errorlevel%. Restarting in 5 seconds...
timeout /t 5 /nobreak >nul
goto loop
