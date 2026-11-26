@echo off
setlocal
cd /d "%~dp0"
title Fuzzy CPU Scheduler - launcher

set PY=py
where py >nul 2>nul || set PY=python

rem ---------- backend: first-time setup ----------
if not exist "backend\.venv\Scripts\python.exe" (
  echo [1/3] Creating Python environment and installing packages ^(first run only^)...
  %PY% -m venv backend\.venv || goto :err
  "backend\.venv\Scripts\python.exe" -m pip install -r backend\requirements.txt || goto :err
)
if not exist "backend\.env" copy "backend\.env.example" "backend\.env" >nul
if not exist "backend\data\fuzzy_cpu.db" (
  echo [2/3] Creating database with sample data...
  pushd backend
  ".venv\Scripts\python.exe" seed.py || (popd & goto :err)
  popd
)

rem ---------- frontend: first-time setup ----------
if not exist "frontend\.env" copy "frontend\.env.example" "frontend\.env" >nul
if not exist "frontend\node_modules" (
  echo [3/3] Installing frontend packages ^(first run only^)...
  pushd frontend
  call npm install || (popd & goto :err)
  popd
)

rem ---------- start both servers ----------
echo Starting servers...
start "Backend (close this window to stop)" /D "%~dp0backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
start "Frontend (close this window to stop)" /D "%~dp0frontend" cmd /k "npm run dev"
timeout /t 6 /nobreak >nul
start "" http://localhost:5173
echo.
echo App:     http://localhost:5173
echo API docs: http://127.0.0.1:8000/docs
echo To stop: close the two server windows.
exit /b 0

:err
echo.
echo *** Setup failed. Read the message above, then try again. ***
pause
exit /b 1
