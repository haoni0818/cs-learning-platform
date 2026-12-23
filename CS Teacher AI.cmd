@echo off
setlocal
set "RUNTIME=%~dp0..\..\work\runtime-x64\Scripts\python.exe"
if not exist "%RUNTIME%" (
    echo Open this launcher on the configured teacher computer.
    pause
    exit /b 1
)
"%RUNTIME%" -B "%~dp0scripts\teacher_assist.py"
if errorlevel 1 (
    echo The marking window could not open. Check the local setup.
    pause
    exit /b 1
)
endlocal
