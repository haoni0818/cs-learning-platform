@echo off
setlocal
cd /d "%~dp0"
py -3 -B -c "import sys, tkinter; sys.exit(sys.version_info < (3, 11))" >nul 2>&1
if not errorlevel 1 (
    start "" pyw.exe -3 -B -X utf8 "%~dp0scripts\meshy_studio.py"
    exit /b
)
python -B -c "import sys, tkinter; sys.exit(sys.version_info < (3, 11))" >nul 2>&1
if not errorlevel 1 (
    start "" pythonw.exe -B -X utf8 "%~dp0scripts\meshy_studio.py"
    exit /b
)
echo Park Studio needs Python 3.11 or later with Tcl/Tk installed.
pause
