@echo off
chcp 65001 >nul
setlocal EnableExtensions
title K4 Psychology - Lanzador Local
cd /d "%~dp0"

echo ========================================================================
echo   K4 Psychology - Inicio de entorno local
echo ========================================================================
echo.

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] No se encontro npm en el sistema.
  echo Instala Node.js LTS desde https://nodejs.org/ y vuelve a intentarlo.
  echo.
  pause
  exit /b 1
)

:: ------------------------------------------------------------------------
:: 1. Instalacion de dependencias
:: ------------------------------------------------------------------------
if not exist "node_modules" (
  echo [1/3] INICIO: Instalando dependencias con npm install...
  echo       ^(Se mostrara el progreso completo en tiempo real^)
  echo.
  call npm install --no-audit --no-fund --loglevel info
  if errorlevel 1 (
    echo.
    echo ========================================================================
    echo [ERROR] La instalacion de dependencias fallo ^(codigo %errorlevel%^).
    echo         Revisa los mensajes anteriores. No se iniciara Vite.
    echo ========================================================================
    echo.
    pause
    exit /b 1
  )
  echo.
  echo [1/3] FIN: Dependencias instaladas correctamente.
  echo.
) else (
  echo [1/3] Dependencias detectadas en node_modules. Omitiendo npm install.
  echo.
)

:: ------------------------------------------------------------------------
:: 2. Verificacion del puerto 5173
:: ------------------------------------------------------------------------
echo [2/3] INICIO: Comprobando disponibilidad del puerto 5173...
powershell -NoProfile -Command "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 5173); $c.Close(); exit 1 } catch { exit 0 }"
if errorlevel 1 (
  echo.
  echo ========================================================================
  echo [ERROR] El puerto 5173 ya esta ocupado por otro proceso.
  echo         Cierra la otra instancia de Vite o el programa que usa el
  echo         puerto 5173 y vuelve a ejecutar este lanzador.
  echo ========================================================================
  echo.
  netstat -ano | findstr ":5173 "
  echo.
  pause
  exit /b 1
)
echo [2/3] FIN: Puerto 5173 disponible.
echo.

:: ------------------------------------------------------------------------
:: 3. Inicio de Vite y apertura del navegador solo cuando este disponible
:: ------------------------------------------------------------------------
echo [3/3] INICIO: Arrancando servidor local Vite ^(npm run dev^)...
echo       El navegador se abrira automaticamente en cuanto http://localhost:5173 responda.
echo.

start "" /b powershell -NoProfile -WindowStyle Hidden -Command "$ready=$false; for($i=0; $i -lt 60; $i++){ Start-Sleep -Milliseconds 500; try { $r = Invoke-WebRequest -Uri 'http://localhost:5173' -UseBasicParsing -TimeoutSec 2; if($r.StatusCode -ge 200 -and $r.StatusCode -lt 500){ $ready=$true; break } } catch {} }; if($ready){ Start-Process 'http://localhost:5173' }"

call npm run dev -- --port 5173 --strictPort
set "DEV_EXIT=%errorlevel%"

echo.
if not "%DEV_EXIT%"=="0" (
  echo ========================================================================
  echo [ERROR] El servidor Vite fallo o se cerro con codigo %DEV_EXIT%.
  echo         Revisa los mensajes de error mostrados arriba.
  echo ========================================================================
) else (
  echo [3/3] FIN: Servidor Vite detenido correctamente.
)

echo.
pause
exit /b %DEV_EXIT%
