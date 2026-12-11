@echo off
rem Round de validation Possession : conduite, protection, controle oriente (tous les coeurs)
cd /d "%~dp0"
title Pastille Foot - round Possession
node outils\possession.js
echo.
echo Termine. Resume : outils\possession.log
pause
