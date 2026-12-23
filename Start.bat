@echo off
rem Runs the gallery in your default browser. Close this window to stop it.
cd /d "%~dp0"
where py >nul 2>nul && (py -3 server.py --open & goto end)
python server.py --open
:end
pause
