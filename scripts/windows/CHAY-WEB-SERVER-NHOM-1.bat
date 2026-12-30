@echo off
if not "%~1"=="--giu-cua-so" (cmd /k ""%~f0" --giu-cua-so" & exit /b)
setlocal
title Web IriAegis + server chung Nhom 1 - DUNG DONG CUA SO NAY
rem Chay web noi vao server chung cua Nhom 1, khong can server Nhom 1 va Face-service tren may.
rem Chi dat trong cua so nay, khong sua .env.local: CHAY-WEB.bat van noi server tren may nhu cu.
if not defined API_PROXY_TARGET set "API_PROXY_TARGET=https://api.fieldline.online"
set "VITE_API_BASE_URL=/api/v1"
where npm.cmd >nul 2>&1 || (echo Khong tim thay Node.js. Cai Node.js LTS tu nodejs.org roi chay lai. & goto :err)
where git >nul 2>&1 || set "PATH=%PATH%;C:\Program Files\Git\cmd"
where docker >nul 2>&1 || set "PATH=%PATH%;C:\Program Files\Docker\Docker\resources\bin"
cd /d "%~dp0..\.."
if not exist "package.json" (echo Khong tim thay package.json. File nay phai nam trong scripts\windows cua repo. & goto :err)

echo [1/4] Kiem tra server chung %API_PROXY_TARGET% ...
curl -s -f -o nul -m 20 "%API_PROXY_TARGET%/api/v1/health" && echo OK. || echo KHONG KET NOI DUOC: kiem tra mang, hoac nhan Nhom 1 bat lai server.

echo [2/4] Kiem tra liveness Nhom 4 (cong 8000), can cho quet mat...
call :liveness_ok && goto :web
docker info >nul 2>&1 || (echo Docker Desktop chua chay. Mo Docker Desktop, doi Engine running roi chay lai. & goto :err)
docker start nhom4-liveness >nul 2>&1 && timeout /t 10 >nul
call :liveness_ok && goto :web
echo Chua co ban task1.5, dang tai va dong goi. Lan dau mat vai phut...
set "SRC=%CD%\.he-thong\nhom-4\server"
if not exist "%SRC%\.git" (
  git clone --depth 1 -b task1.5 https://github.com/Long965/IrisSample-IriAegis-26T.git "%SRC%" || goto :err
) else (
  git -C "%SRC%" fetch --depth 1 origin task1.5 && git -C "%SRC%" checkout -B task1.5 FETCH_HEAD || echo Khong cap nhat duoc Nhom 4, dung ban dang co.
)
docker build -t nhom4-liveness -f "docker\nhom4-liveness\Dockerfile" "%SRC%\liveness_backend" || goto :err
docker rm -f nhom4-liveness >nul 2>&1
docker run -d --name nhom4-liveness --restart unless-stopped -p 127.0.0.1:8000:8000 nhom4-liveness || goto :err
timeout /t 20 >nul
call :liveness_ok || echo Liveness chua tra loi. Doi them 1 phut roi thu quet mat; van loi thi xem: docker logs nhom4-liveness

:web
echo [3/4] Cai thu vien...
if not exist "node_modules\.package-lock.json" (call npm.cmd ci || goto :err) else (call npm.cmd install --no-audit --no-fund || goto :err)

echo [4/4] Chay web: http://127.0.0.1:5173/#/app
echo Neu dang nhap bao khong ket noi duoc: mo "Ket noi server", dat dia chi http://127.0.0.1:5173/api/v1 roi luu.
start "" cmd /c "timeout /t 8 >nul & start http://127.0.0.1:5173/#/app"
call npm.cmd run dev -- --strictPort
echo Web da dung. Neu bao cong 5173 dang dung thi dong cua so web cu roi chay lai.
exit /b 0

rem Ban cu cung tra loi API nay nhung khong co mau nhay (colors), nen phai tim chu colors.
:liveness_ok
curl -s -f -m 10 http://127.0.0.1:8000/api/v1/liveness/challenge | findstr /c:"colors" >nul
exit /b %errorlevel%

:err
echo.
echo ===== CO LOI =====
echo Chup man hinh cua so nay gui nhom truong.
exit /b 1
