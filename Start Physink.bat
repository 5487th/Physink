@echo off
setlocal
cd /d "%~dp0"
title Physink - Local physics studio
echo Physink - local studio on 127.0.0.1
echo Start drawing, use your personal Hack Club key, or select Local AI.
echo Qwen files are reused. Downloads only start when requested.
echo Keep this window open while using Physink.
set "PHYSINK_QA="
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js 24 or newer is required. See README.md.
 pause
 exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 24 ? 1 : 0)"
if errorlevel 1 (
 echo Physink requires Node.js 24 or later. See README.md.
 pause
 exit /b 1
)
for %%D in (express zod fflate) do (
 if not exist "node_modules\%%D\package.json" (
  echo A required component is missing. Extract the full Physink folder or see README.md.
  pause
  exit /b 1
 )
)
if not exist "server\providers.ts" (
 echo This copy is incomplete. Extract the entire updated Physink folder.
 pause
 exit /b 1
)
if not exist dist\index.html (
 call npm.cmd run build
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
node server\index.ts --open
if errorlevel 1 pause
