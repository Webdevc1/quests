@echo off
setlocal
title Quests on your phone
cd /d "%~dp0"
set "TS=%ProgramFiles%\Tailscale\tailscale.exe"
if not exist "%TS%" (
  echo Installing Tailscale. Windows will ask for permission once.
  winget install -e --id Tailscale.Tailscale --accept-source-agreements --accept-package-agreements
)
if not exist "%TS%" (
  echo Tailscale isn't installed. Get it from https://tailscale.com/download, then run this again.
  pause
  exit /b 1
)
echo Signing in. If a browser page opens, sign in there and come back.
"%TS%" up
if errorlevel 1 ( pause & exit /b 1 )
echo Sharing the quests with your own devices only. If a page opens, press the button that enables it.
"%TS%" serve --bg 8787
if errorlevel 1 ( pause & exit /b 1 )
call run.bat
