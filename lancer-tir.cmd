@echo off
rem Round Tir : precision, conduite, centre, face-a-face, controle puis tir (tous les coeurs)
cd /d "%~dp0"
title Pastille Foot - round Tir
node outils\tir.js
echo.
echo Termine. Resume : outils\tir.log
pause
