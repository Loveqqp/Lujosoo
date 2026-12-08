@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (echo Instala Node.js LTS para iniciar Lujoso. & pause & exit /b 1)
node -e "if (Number(process.versions.node.split('.')[0]) < 22) { console.error('Usa Node.js 22 o superior.'); process.exit(1); }"
if errorlevel 1 (pause & exit /b 1)
set "NODE_USE_SYSTEM_CA=1"
node -e "const fs=require('fs');try{require.resolve('wrangler');require.resolve('fflate');require.resolve('bcryptjs');if(fs.statSync('package-lock.json').mtimeMs>fs.statSync('node_modules/.package-lock.json').mtimeMs)process.exit(1);}catch(e){process.exit(1);}"
if errorlevel 1 (
 call npm ci
 if errorlevel 1 (pause & exit /b 1)
)
call npm run build
if errorlevel 1 (pause & exit /b 1)
call npm run migrate:local
if errorlevel 1 (pause & exit /b 1)
node "scripts/preparar-catalogo.cjs"
if errorlevel 1 (pause & exit /b 1)
node "scripts/preparar-cuenta-local.cjs"
if errorlevel 1 (pause & exit /b 1)
echo Usa Admin y tu contrasena. Para cerrar el servidor presiona Ctrl+C.
node "scripts/iniciar-local.cjs"
if errorlevel 1 pause
