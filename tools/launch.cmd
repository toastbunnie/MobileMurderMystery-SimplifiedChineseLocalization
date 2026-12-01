@echo off
setlocal
chcp 65001 >nul
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0patch\launch.ps1" %*
set "PATCH_EXIT=%ERRORLEVEL%"
if not "%PATCH_EXIT%"=="0" if not defined MMM_NO_PAUSE pause
exit /b %PATCH_EXIT%
