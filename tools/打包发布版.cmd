@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0"
if errorlevel 1 exit /b 1
python -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>&1
if not errorlevel 1 goto use_python
py -3 -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>&1
if not errorlevel 1 goto use_launcher
echo Python 3.9 or newer is required to build the patch.
set "PATCH_EXIT=1"
goto finish

:use_python
python -X utf8 "%~dp0build_patch.py"
set "PATCH_EXIT=%ERRORLEVEL%"
goto finish

:use_launcher
py -3 -X utf8 "%~dp0build_patch.py"
set "PATCH_EXIT=%ERRORLEVEL%"

:finish
popd
if /i not "%~1"=="--no-pause" pause
exit /b %PATCH_EXIT%
