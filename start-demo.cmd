@echo off
rem Run the whole app on this PC and open it (double-click). Works without internet.
rem Everything is local: this never touches the online database.
title Nabd - start
cd /d "%~dp0"
set "DATABASE_URL="
set "PUBLIC_URL="
set "VITE_API_URL="

if not exist server\node_modules goto nolibs
if not exist client\node_modules goto nolibs

netstat -ano | findstr /r /c:":5432 .*LISTENING" >nul || goto nodb

rem Fresh demo data: needed once on the day, because the history follows the date
choice /c YN /t 15 /d N /m "Rebuild the demo account with today's dates"
if errorlevel 2 goto run
cd server
call npm run seed:demo || goto fail
cd ..

:run
netstat -ano | findstr /r /c:":5000 .*LISTENING" >nul || start "Nabd server" /min /d "%~dp0server" cmd /k node index.js
netstat -ano | findstr /r /c:":5173 .*LISTENING" >nul || start "Nabd app" /min /d "%~dp0client" cmd /k npm run dev -- --strictPort

echo Starting...
set /a tries=0
:wait
set /a tries+=1
if %tries% gtr 40 goto slow
ping -n 2 127.0.0.1 >nul
curl -s -f -m 2 -o nul http://localhost:5000/api/health || goto wait
curl -s -f -m 2 -o nul http://localhost:5173/ || goto wait

if not defined NABD_NO_BROWSER start "" http://localhost:5173
echo.
echo ===== READY: http://localhost:5173 =====
echo Demo login: demo@nabd.test / nabd-demo-2026
echo Keep the two minimized windows open. Close them to stop the app.
goto end

:nolibs
echo ===== Libraries are missing: run update.cmd once, with internet =====
goto end
:nodb
echo ===== PostgreSQL is not running: open "Services" and start postgresql =====
goto end
:slow
echo ===== Not ready after 40 tries: read the "Nabd server" and "Nabd app" windows =====
goto end
:fail
echo ===== The demo data was not rebuilt: read the message above =====
:end
echo.
if not defined NABD_NO_BROWSER pause
