@echo off
setlocal
cd /d "%~dp0"
if not exist ".duck-env\Scripts\python.exe" (
  py -3.12 -m venv .duck-env
  if errorlevel 1 goto failure
)
set "ENGINE=%CD%\.duck-env\Scripts\python.exe"
"%ENGINE%" -m pip install -r duck_requirements.txt
if errorlevel 1 goto failure
"%ENGINE%" -B duck_setup.py
if errorlevel 1 goto failure
"%ENGINE%" -B server.py --duck-python "%ENGINE%"
if errorlevel 1 goto failure
exit /b
:failure
echo Check Python 3.12, network access and the error above.
pause
exit /b 1
