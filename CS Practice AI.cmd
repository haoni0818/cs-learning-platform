@echo off
setlocal
set "RUNTIME=%~dp0..\..\work\runtime-x64\Scripts\python.exe"
if not exist "%RUNTIME%" (
    echo Open this launcher on the configured school computer.
    pause
    exit /b 1
)
"%RUNTIME%" -B -X utf8 "%~dp0scripts\practice_server.py" --open
if errorlevel 1 (
    echo Check the school configuration or open http://127.0.0.1:18111/#past-papers if it is already running.
    pause
    exit /b 1
)
endlocal
