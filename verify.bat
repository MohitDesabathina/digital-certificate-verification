@echo off
setlocal
cd /d "%~dp0"
if not "%~1"=="" if /i not "%~1"=="fast" if /i not "%~1"=="full" exit /b 2
set "PATH=%CD%\.tools\node-v24.22.3-win-x64;%PATH%"
set "npm_config_cache=%CD%\.tools\npm"
set "npm_config_offline=true"
set "CI=true"
set "HARDHAT_DISABLE_TELEMETRY_PROMPT=true"
if not exist ".tools\node-v24.22.3-win-x64\node.exe" exit /b 1
call node_modules\.bin\tsc.cmd --noEmit || exit /b 1
node scripts/build.mjs || exit /b 1
call npx.cmd hardhat test --no-compile || exit /b 1
if /i "%~1"=="full" (
  node scripts/recovery.mjs || exit /b 1
  node scripts/browser.mjs || exit /b 1
)
exit /b 0
