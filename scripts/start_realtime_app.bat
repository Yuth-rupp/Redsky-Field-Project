@echo off
title Red Sky 86 F1 — Enterprise Real-Time Web Platform
cd /d "%~dp0.."
set PYTHONPATH=%CD%
echo ======================================================================
echo   Red Sky 86 F1 — Enterprise Agronomic ^& Real-Time Cashflow System
echo   Watching data/raw/, config/, and live overrides in real time...
echo   Opening http://127.0.0.1:8050 in your browser...
echo ======================================================================
start "" "http://127.0.0.1:8050"
python -m uvicorn src.server.app:app --host 127.0.0.1 --port 8050
pause
