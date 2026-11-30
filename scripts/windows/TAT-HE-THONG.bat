@echo off
setlocal
where docker >nul 2>&1 || set "PATH=%PATH%;C:\Program Files\Docker\Docker\resources\bin"
echo Tat Face-service, Nhom 4, Nhom 1 (du lieu database van giu nguyen)...
docker rm -f nhom3-face nhom4-liveness >nul 2>&1
if exist "%~dp0..\..\.he-thong\nhom-1\server\docker-compose.yml" (cd /d "%~dp0..\..\.he-thong\nhom-1\server" & docker compose stop)
echo Da tat.
pause
