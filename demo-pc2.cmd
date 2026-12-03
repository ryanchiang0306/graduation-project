@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" pc2 %*
if errorlevel 1 pause
