@echo off
if not "%~1"=="--giu-cua-so" (cmd /k ""%~f0" --giu-cua-so" & exit /b)
setlocal
title He thong HKDN: Nhom 1 + Face-service (Nhom 3) + Nhom 4
where git >nul 2>&1 || set "PATH=%PATH%;C:\Program Files\Git\cmd"
where git >nul 2>&1 || (echo Khong tim thay Git. & goto :err)
where docker >nul 2>&1 || set "PATH=%PATH%;C:\Program Files\Docker\Docker\resources\bin"
docker info >nul 2>&1 || (echo Docker Desktop chua chay. Mo Docker Desktop, doi Engine running roi chay lai. & goto :err)
rem Ma nguon cac nhom khac tai ve thu muc .he-thong (da gitignore).
set "ROOT=%~dp0..\..\.he-thong\"
if not exist "%ROOT%" mkdir "%ROOT%"
set "NHOM4_DOCKERFILE=%~dp0..\..\docker\nhom4-liveness\Dockerfile"
set "TAI_MODEL_MBF=%~dp0..\..\docker\nhom3-face\tai_model_mbf.py"
if not defined FACE_SERVICE_API_KEY (
  echo Hay dat bien moi truong FACE_SERVICE_API_KEY dung voi key cua Face Service.
  goto :err
)

rem Repo Nhom 3 co file nam rat sau: thu muc du an dai la cham gioi han 260 ky tu cua Windows,
rem git dung giua chung va thieu file. Bat duong dan dai cho moi lenh git trong cua so nay.
set "GIT_CONFIG_COUNT=1"
set "GIT_CONFIG_KEY_0=core.longpaths"
set "GIT_CONFIG_VALUE_0=true"

rem ---------- Face-service (Nhom 3) - cong 8001 ----------
echo.
echo ===== [1/3] Face-service (Nhom 3) - cong 8001 =====
if not exist "%ROOT%nhom-3" mkdir "%ROOT%nhom-3"
cd /d "%ROOT%nhom-3"
if not exist "face-service\.git" (
  git clone --depth 1 https://github.com/NHuyyi/Face-service.git face-service || goto :err
) else (
  rem Lan truoc tai do: pull van bao "Already up to date" nen phai lay lai file thieu truoc.
  if not exist "face-service\scripts\download_models.py" (
    echo Ban tai truoc bi thieu file, dang lay lai...
    git -C face-service reset --hard || goto :err
  )
  git -C face-service pull --ff-only || echo Khong cap nhat duoc, dung ban dang co.
)
cd face-service
if not exist "data" mkdir data
rem retinaface.onnx tai sau cung: co file nay nghia la lan truoc da tai du, dut mang thi tai tiep.
if not exist "models\retinaface.onnx" (
  echo Tai model nhan dien khuon mat lan dau, khoang 300 MB, vai phut...
  docker run --rm -v "%CD%:/srv" -w /srv python:3.11-slim python scripts/download_models.py || goto :err
)
rem Server Nhom 1 can model mbf de luu khuon mat, script cua Nhom 3 khong tai model nay.
rem Luon chay: may da cai tu truoc cung duoc bo sung, da co model thi bo qua ngay.
docker run --rm -i -v "%CD%\models:/models" python:3.11-slim python - /models < "%TAI_MODEL_MBF%" || goto :err
rem WITH_LANDMARKER=1 + quality-demo.env: bat kiem tra khau trang, kinh ram, che mat cua Nhom 3.
docker build --build-arg WITH_LANDMARKER=1 -t nhom3-face . || goto :err
if not exist "models\quality\mn3.onnx" (
  echo Tai model kiem tra chat luong anh lan dau, khoang 180 MB...
  docker run --rm -v "%CD%\models:/srv/models" -w /srv nhom3-face python -m scripts.download_quality_models --dir /srv/models/quality || goto :err
)
docker rm -f nhom3-face >nul 2>&1
set "API_KEY=%FACE_SERVICE_API_KEY%"
docker run -d --name nhom3-face --restart unless-stopped -p 127.0.0.1:8001:8000 --env-file quality-demo.env -e DETECTOR_BACKEND=retinaface -e MATCH_THRESHOLD=0.40 -e VECTOR_TTL_SECONDS=300 -e API_KEY -v "%CD%\models:/srv/models:ro" -v "%CD%\data:/srv/data" nhom3-face || goto :err
set "API_KEY="

rem ---------- Liveness (Nhom 4) - cong 8000 ----------
echo.
echo ===== [2/3] Liveness (Nhom 4) - cong 8000 =====
if not exist "%ROOT%nhom-4" mkdir "%ROOT%nhom-4"
cd /d "%ROOT%nhom-4"
if not exist "server\.git" (
  git clone --depth 1 -b task1.5 https://github.com/Long965/IrisSample-IriAegis-26T.git server || goto :err
) else (
  rem May cai tu truoc dang o nhanh task1.2: phai chuyen sang task1.5, pull khong tu doi nhanh.
  git -C server fetch --depth 1 origin task1.5 && git -C server checkout -B task1.5 FETCH_HEAD || echo Khong cap nhat duoc Nhom 4, dung ban dang co. Web can ban task1.5.
)
docker build -t nhom4-liveness -f "%NHOM4_DOCKERFILE%" "server\liveness_backend" || goto :err
docker rm -f nhom4-liveness >nul 2>&1
docker run -d --name nhom4-liveness --restart unless-stopped -p 127.0.0.1:8000:8000 nhom4-liveness || goto :err

rem ---------- Server Nhom 1 - cong 5000 ----------
echo.
echo ===== [3/3] Server Nhom 1 - cong 5000 =====
if not exist "%ROOT%nhom-1" mkdir "%ROOT%nhom-1"
cd /d "%ROOT%nhom-1"
if not exist "server\.git" (
  git clone --depth 1 https://github.com/trungkhanh253/Project_HKDN.git server || goto :err
) else (
  git -C server pull --ff-only || echo Khong cap nhat duoc, dung ban dang co.
)
cd server
if not exist ".env" copy ".env.example" ".env" >nul
rem Face-service dung container nhom3-face (cong 8001), khong dung service face-service cua Nhom 1
rem API container phai cung Docker network; host.docker.internal:8001 khong truy cap duoc port chi bind 127.0.0.1.
set "FACE_SERVICE_URL=http://nhom3-face:8000"
set "FACE_SERVICE_BASE_URL=http://nhom3-face:8000"
set "FACE_SERVICE_API_KEY=%FACE_SERVICE_API_KEY%"
docker compose up --build -d postgres redis api worker || goto :err
docker network connect server_default nhom3-face >nul 2>&1
docker network connect server_default hkdn_worker >nul 2>&1
docker exec hkdn_api python -c "from app.services.face_service_client import FaceServiceClient; FaceServiceClient().health_check()" || goto :err
echo Doi database khoi dong...
timeout /t 10 >nul
docker compose exec -T api flask --app "app:create_app()" db upgrade || goto :err
docker compose exec -T api python seed_admin.py || goto :err

echo.
echo ===== KIEM TRA =====
timeout /t 5 >nul
for %%U in ("http://127.0.0.1:8001/health" "http://127.0.0.1:8000/health" "http://127.0.0.1:5000/api/v1/health") do (
  curl -s -o nul -w "%%{http_code}  %%~U\n" %%U
)
echo (200 la dang chay. Face-service nap model lan dau mat them 20-60 giay.)
echo.
echo ===== XONG =====
echo Cac server chay ngam trong Docker, dong cua so nay cung khong sao.
echo Chay web: bam dup CHAY-WEB.bat, mo http://127.0.0.1:5173/#/app
echo Man dang nhap: bam "Ket noi server" neu dang o du lieu mau.
echo Tai khoan admin mau: xem server\seed_admin.py cua Nhom 1 hoac hoi nhom truong.
echo Tat het: bam dup TAT-HE-THONG.bat
exit /b 0

:err
echo.
echo ===== CO LOI =====
echo Chup man hinh cua so nay gui nhom truong.
exit /b 1
