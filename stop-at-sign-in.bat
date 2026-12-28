@echo off
setlocal
cd /d "%~dp0"
set "PY="
call :try py -3
if not defined PY call :try python
if not defined PY call :try "%USERPROFILE%\anaconda3\python.exe"
if not defined PY call :try "%USERPROFILE%\miniconda3\python.exe"
if not defined PY call :try "%LOCALAPPDATA%\anaconda3\python.exe"
if not defined PY call :try "%ProgramData%\anaconda3\python.exe"
if not defined PY (
  echo Could not find Python with tkinter. Install Python from python.org, then run this again.
  pause
  exit /b 1
)
%PY% "%~dp0start.py" --no-sign-in
if not errorlevel 1 pause
if errorlevel 1 pause
exit /b 0

:try
%* -c "import tkinter" >nul 2>&1
if not errorlevel 1 set "PY=%*"
exit /b 0
