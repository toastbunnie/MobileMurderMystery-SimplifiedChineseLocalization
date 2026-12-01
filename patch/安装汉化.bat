@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo This patch installer needs Node.js. Please install it from https://nodejs.org and try again.
  pause
  exit /b 1
)
if "%~1"=="" ( node install.js ) else ( node install.js "%~1" )
pause
