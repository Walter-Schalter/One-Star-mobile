@echo off
title Turmbrecher
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto keinnode
node start.mjs
if errorlevel 1 pause
exit /b

:keinnode
echo.
echo   Turmbrecher braucht einmalig das kostenlose Programm "Node.js".
echo.
echo   1. Gleich oeffnet sich die Seite nodejs.org
echo   2. Dort die Version "LTS" fuer Windows laden und installieren
echo   3. Danach START.bat noch einmal doppelklicken
echo.
pause
start "" "https://nodejs.org/de/download"
exit /b 1
