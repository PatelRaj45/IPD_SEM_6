@echo off
setlocal

rem Resolve script directory
set SCRIPT_DIR=%~dp0

rem AI Service
start "AI Service" cmd /k "cd /d %SCRIPT_DIR%ai_service && uvicorn main:app --reload --port 8000"

rem Backend
start "Backend" cmd /k "cd /d %SCRIPT_DIR%Turfmate\Backend && npm run dev"

rem Frontend
start "Frontend" cmd /k "cd /d %SCRIPT_DIR%frontend && npm run dev"

endlocal