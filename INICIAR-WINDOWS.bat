@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instala Node.js LTS desde https://nodejs.org y vuelve a abrir este archivo. & pause & exit /b)
if not exist node_modules (echo Instalando por primera vez, espera unos minutos... & call npm install || (echo Error instalando. Revisa tu internet. & pause & exit /b))
echo Preparando la pagina...
call npm run build || (echo Error al compilar. & pause & exit /b)
start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000"
node server.js
pause
