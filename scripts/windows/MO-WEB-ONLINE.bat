@echo off
if not "%~1"=="--giu-cua-so" (cmd /k ""%~f0" --giu-cua-so" & exit /b)
setlocal
title Web IriAegis ONLINE - DUNG DONG CUA SO NAY
rem Dong goi web, chay o cong 4180 va mo link HTTPS cong khai cho nguoi test (iPhone, Android, laptop).
rem Chi dua ban da dong goi len mang, khong dua server phat trien (cong 5173).
if not defined API_PROXY_TARGET set "API_PROXY_TARGET=https://api.fieldline.online"
set "VITE_API_BASE_URL=/api/v1"
set "VITE_LIVENESS_BASE_URL=/liveness-api"
set "PF86=%ProgramFiles(x86)%"
set "CF="
where npm.cmd >nul 2>&1 || (echo Khong tim thay Node.js. Cai Node.js LTS tu nodejs.org roi chay lai. & goto :err)
where docker >nul 2>&1 || set "PATH=%PATH%;C:\Program Files\Docker\Docker\resources\bin"
cd /d "%~dp0..\.."
if not exist "package.json" (echo Khong tim thay package.json. File nay phai nam trong scripts\windows cua repo. & goto :err)

echo [1/5] Kiem tra server chung %API_PROXY_TARGET% ...
curl -s -f -o nul -m 20 "%API_PROXY_TARGET%/api/v1/health" && echo OK. || echo CANH BAO: server chung dang tat, se khong dang nhap duoc. Nhan Nhom 1 bat lai, khong can chay lai file nay.

echo [2/5] Kiem tra liveness Nhom 4 (cong 8000), can cho quet mat...
call :liveness_ok && goto :build
docker start nhom4-liveness >nul 2>&1 && timeout /t 20 >nul
call :liveness_ok || echo CANH BAO: liveness chua chay, se khong quet mat duoc. Mo Docker Desktop va chay CHAY-WEB-SERVER-NHOM-1.bat mot lan.

:build
echo [3/5] Cai thu vien va dong goi web...
if not exist "node_modules\.package-lock.json" (call npm.cmd ci || goto :err) else (call npm.cmd install --no-audit --no-fund || goto :err)
call npm.cmd run build || goto :err

echo [4/5] Tim cloudflared...
call :find
if not defined CF (
  winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
  call :find
)
if not defined CF (echo Chua co cloudflared. Dong cua so va chay lai file nay. & goto :err)

echo [5/5] Chay web va mo link...
start "Web IriAegis cong 4180 - DUNG DONG" /min cmd /c "npm.cmd run preview -- --host 127.0.0.1 --port 4180 --strictPort"
timeout /t 5 >nul
curl -s -f -o nul -m 10 http://127.0.0.1:4180/ || (echo Web chua chay o cong 4180. Dong cua so web cu roi chay lai. & goto :err)
echo.
echo Gui dong https://....trycloudflare.com ben duoi cho nguoi test, mo bang Safari, Chrome hoac Edge.
echo Dung mo trong Zalo hay Messenger vi camera co the khong chay.
echo Link doi moi lan chay lai. Link chet khi may ngu, mat mang hoac dong cua so nay.
echo.
"%CF%" tunnel --url http://127.0.0.1:4180
echo Link da tat. Dong luon cua so "cong 4180".
exit /b 0

:liveness_ok
curl -s -f -o nul -m 10 http://127.0.0.1:8000/api/v1/liveness/challenge
exit /b %errorlevel%

:find
for /f "delims=" %%P in ('where cloudflared 2^>nul') do if not defined CF set "CF=%%P"
if not defined CF if exist "%PF86%\cloudflared\cloudflared.exe" set "CF=%PF86%\cloudflared\cloudflared.exe"
if not defined CF if exist "%ProgramFiles%\cloudflared\cloudflared.exe" set "CF=%ProgramFiles%\cloudflared\cloudflared.exe"
exit /b 0

:err
echo.
echo ===== CO LOI =====
echo Chup man hinh cua so nay gui nhom truong.
exit /b 1
