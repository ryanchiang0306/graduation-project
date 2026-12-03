@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" pc1 %*
if errorlevel 1 pause
