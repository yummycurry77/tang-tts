@echo off
rem Windows: start the full SocratesVoice app with local Tang Principal TTS.
setlocal
cd /d "%~dp0\.."
call "%~dp0..\start_windows.bat" --socrates --port 4173 %*
exit /b %errorlevel%
