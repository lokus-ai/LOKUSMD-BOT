@echo off
title Lokus Discord Bot
color 0A

echo.
echo =====================================
echo      LOKUS DISCORD BOT LAUNCHER
echo =====================================
echo.

cd /d "%~dp0"

echo Checking if Node.js is installed...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

echo Checking if dependencies are installed...
if not exist node_modules (
    echo Installing dependencies...
    npm install
    if errorlevel 1 (
        echo ERROR: Failed to install dependencies
        pause
        exit /b 1
    )
)

echo Building TypeScript...
npm run build
if errorlevel 1 (
    echo ERROR: Failed to build project
    pause
    exit /b 1
)

echo Checking environment configuration...
if not exist .env (
    echo WARNING: .env file not found
    echo Copying from .env.example...
    copy .env.example .env
    echo Please configure your .env file before starting the bot
    notepad .env
    echo Press any key to continue after configuring...
    pause
)

echo.
echo =====================================
echo       STARTING LOKUS BOT...
echo =====================================
echo.

:loop
echo Starting bot at %date% %time%
node dist/index.js

echo.
echo =====================================
echo    BOT STOPPED - RESTARTING IN 5s
echo =====================================
echo.

timeout /t 5 /nobreak > nul
goto loop