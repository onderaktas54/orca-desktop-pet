@echo off
setlocal
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE="

set "ELECTRON_EXE="
if defined ORCA_PET_ELECTRON_EXE if exist "%ORCA_PET_ELECTRON_EXE%" set "ELECTRON_EXE=%ORCA_PET_ELECTRON_EXE%"
if not defined ELECTRON_EXE if exist "%~dp0node_modules\electron\dist\electron.exe" set "ELECTRON_EXE=%~dp0node_modules\electron\dist\electron.exe"
if not defined ELECTRON_EXE if exist "%~dp0..\..\orca-custom\node_modules\electron\dist\electron.exe" set "ELECTRON_EXE=%~dp0..\..\orca-custom\node_modules\electron\dist\electron.exe"

if not defined ELECTRON_EXE (
  echo Electron was not found. Run `npm install` in this folder or set ORCA_PET_ELECTRON_EXE.
  pause
  exit /b 1
)

start "Orca Desktop Pet" /D "%~dp0" "%ELECTRON_EXE%" .
