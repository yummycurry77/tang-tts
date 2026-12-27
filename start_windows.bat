@echo off
rem Windows: double-click this file. First run installs packages (needs internet), then opens the web page.
setlocal
chcp 65001 >nul 2>nul
cd /d "%~dp0"
set "PY="
py -3.12 -c "import sys" >nul 2>nul && set "PY=py -3.12"
if not defined PY (
  echo [ERROR] Python 3.12 was not found.
  echo Install Python 3.12 ^(64-bit^) from https://www.python.org/downloads/windows/
  echo During setup, tick "Add python.exe to PATH". Then double-click this file again.
  pause
  exit /b 1
)
%PY% launcher.py %*
set "RC=%errorlevel%"
if not "%RC%"=="0" pause
exit /b %RC%
