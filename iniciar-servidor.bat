@echo off
REM ============================================================================
REM Inicia Lujoso en tu computadora con base de datos (Windows).
REM Requisito: XAMPP con MySQL encendido (panel de XAMPP -> MySQL -> Start).
REM Lo normal es usar Apache de XAMPP: http://localhost/lujoso/ (ver README.md).
REM Doble clic en este archivo y abre http://localhost:8000 en tu navegador.
REM ============================================================================
cd /d "%~dp0"
set PHP=php
where php >nul 2>nul || set PHP=C:\xampp\php\php.exe
if not exist "%PHP%" where php >nul 2>nul || (echo No se encontro PHP. Instala XAMPP desde https://www.apachefriends.org & pause & exit /b)
echo Lujoso corriendo en http://localhost:8000  (cierra esta ventana para detenerlo)
start "" http://localhost:8000
"%PHP%" -S localhost:8000 router.php
pause
