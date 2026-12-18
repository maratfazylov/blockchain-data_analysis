@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto python
py -3 app.py
goto done
:python
python app.py
:done
if errorlevel 1 echo Install Python 3.10+ from python.org and extract the ZIP first.
pause
