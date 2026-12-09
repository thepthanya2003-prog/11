@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ===================================================
echo   University Digital Library Web Server
echo ===================================================
if exist ".venv\Scripts\python.exe" (
    echo Starting server at http://127.0.0.1:5000 ...
    start /b "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:5000"
    ".venv\Scripts\python.exe" app.py
) else (
    echo Virtual environment not found, using system python...
    start /b "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:5000"
    python app.py
)
pause
