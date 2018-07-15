@echo off
setlocal
cd /d "%~dp0"
set "PATH=%CD%\.tools\node-v24.22.3-win-x64;%PATH%"
set "CI=true"
set "HARDHAT_DISABLE_TELEMETRY_PROMPT=true"
if not exist ".runtime\app.js" exit /b 1
".tools\node-v24.22.3-win-x64\node.exe" src/main.ts
exit /b %ERRORLEVEL%
