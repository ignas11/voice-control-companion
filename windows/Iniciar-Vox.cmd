@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "Unblock-File -LiteralPath '%~dp0vox-windows.ps1'; & '%~dp0vox-windows.ps1'"
if errorlevel 1 pause
