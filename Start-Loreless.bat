@echo off
cd /d "%~dp0"
set "LORELESS_TOKEN="
where py >nul 2>&1
if errorlevel 1 goto nopy
where ollama >nul 2>&1
if errorlevel 1 goto noollama
ollama list >nul 2>&1
if errorlevel 1 (
  start "Loreless AI" /min ollama serve
  timeout /t 5 /nobreak >nul
)
where tailscale >nul 2>&1
if errorlevel 1 goto local
tailscale serve --bg 8765
if errorlevel 1 echo Private hosting not confirmed. Check Tailscale login and Serve settings.
:local
py server.py
pause
exit /b
:nopy
echo Python launcher not found. Install Python first.
pause
exit /b 1
:noollama
echo Ollama not found. Install Ollama first.
pause
exit /b 1
