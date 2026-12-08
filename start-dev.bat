@echo off
cd /d "%~dp0"
echo Starting BeReal Dual Viewer and Exporter (Tauri Dev)...

if not exist "node_modules" (
    echo Installing npm dependencies...
    call npm install
    if errorlevel 1 (
        echo Failed to install dependencies.
        pause
        exit /b 1
    )
)

call npm run tauri dev
if errorlevel 1 (
    echo Tauri dev exited with an error.
    pause
    exit /b 1
)
