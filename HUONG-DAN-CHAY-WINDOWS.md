# Hướng dẫn tải code và chạy hệ thống trên Windows

Dành cho thành viên Nhóm 5. Làm theo thứ tự. Phần lớn chỉ cần **bấm đúp file `.bat`** trong thư mục `scripts\windows`.

Repo nhóm: https://github.com/thang-nghien-dua/IrisSample-IriAegis-26T. Nhánh chính: **`HuyHoang`**.

**Không cần file zip Nhóm 1.** `CHAY-HE-THONG.bat` tự tải code server Nhóm 1, Face-service Nhóm 3 và liveness Nhóm 4 từ GitHub của từng nhóm, tự tải model và tạo cấu hình.

## 1. Cài phần mềm (làm 1 lần)

| Phần mềm | Dùng để | Cài nhanh (PowerShell) |
| --- | --- | --- |
| **Git** | Tải code | `winget install Git.Git` |
| **Node.js LTS** (22 trở lên) | Chạy web | `winget install OpenJS.NodeJS.LTS` |
| **Docker Desktop** | Chạy server Nhóm 1, 3, 4 | `winget install Docker.DockerDesktop` |

- Máy cần trống **khoảng 15 GB** và có **RAM từ 8 GB**.
- Mở PowerShell: bấm phím Windows, gõ `powershell`, Enter. Hỏi `Do you agree` thì gõ `Y`, Windows hỏi quyền thì bấm **Yes**.
- Cài xong **đóng và mở lại** PowerShell / File Explorer. Docker Desktop có thể cần khởi động lại máy.
- **Không cần cài Python.** Các server chạy trong Docker, bên trong đã có Python.
- Màn quản lý cần server Nhóm 1 nên cần Docker. Web không còn chế độ dữ liệu mẫu.

## 2. Tải code (làm 1 lần)

Mở **Command Prompt**, chọn một thư mục **không có dấu** (ví dụ ổ D) rồi chạy:

```
cd /d D:\
git clone https://github.com/thang-nghien-dua/IrisSample-IriAegis-26T.git
cd IrisSample-IriAegis-26T
git checkout HuyHoang
```

Code nằm trong `D:\IrisSample-IriAegis-26T`.

## 3. Chạy với server thật (cách dùng hằng ngày)

Mở **Docker Desktop**, đợi chữ **"Engine running"**, rồi mở thư mục `scripts\windows` trong code vừa tải.

| Bước | Bấm đúp | Kết quả |
| --- | --- | --- |
| 1 | `CHAY-HE-THONG.bat` | Chạy **server Nhóm 1 (cổng 5000) + Face-service Nhóm 3 (8001) + liveness Nhóm 4 (8000)**. Lần đầu **15–30 phút** (tải code, model ~700 MB, build Docker); các lần sau 1–2 phút. Xong khi thấy 3 dòng `200`. Server chạy ngầm, đóng cửa sổ này cũng được. |
| 2 | `CHAY-WEB.bat` | Chạy web **trên nhánh bạn đang đứng** (lần đầu cài thư viện vài phút). Mở http://127.0.0.1:5173/#/app. Giữ cửa sổ này mở trong lúc dùng. |
| 3 | Đăng nhập | Tài khoản test **hỏi nhóm trưởng**. |
| Tắt | `TAT-HE-THONG.bat` | Tắt các server, **dữ liệu database vẫn giữ**. |

- Đang sửa code trên nhánh riêng: thay bước 2 bằng `npm run dev` trong thư mục repo, web của bạn vẫn nối vào server ở bước 1.
- **Mỗi máy chạy một database riêng.** Dữ liệu tạo trên máy bạn không sang máy người khác, và không sang link test của nhóm trưởng.
- Code các nhóm khác được tải vào thư mục `.he-thong` trong repo (đã bỏ qua khi commit, đừng xóa nếu không muốn tải lại).
- Kiểm tra từng server: http://127.0.0.1:5000/api/v1/health, http://127.0.0.1:8001/health, http://127.0.0.1:8000/docs.
- Nếu Windows hiện "Windows protected your PC" thì bấm **More info → Run anyway**. Mở file `.bat` bằng Notepad để xem nó chạy lệnh gì.

### Dùng server chung của Nhóm 1 (không chạy server trên máy)

Mở Docker Desktop rồi bấm đúp `CHAY-WEB-SERVER-NHOM-1.bat`. File này chạy web nối vào `https://api.fieldline.online` và tự bật liveness Nhóm 4 (cổng 8000), không cần `CHAY-HE-THONG.bat`. Muốn cập nhật code thì chạy `git pull` trước. Dữ liệu trên server này nhiều nhóm dùng chung: không khôi phục sao lưu, không xóa dữ liệu của nhóm khác.

## 4. Chỉ thử camera (không cần server Nhóm 1)

- **Camera + liveness Nhóm 4:** chạy `CHAY-SERVER-NHOM-4.bat` (chỉ cần Docker) và `CHAY-WEB.bat`, vào http://127.0.0.1:5173/#/camera:
  1. Tăng độ sáng màn hình, tick **"Tôi đồng ý…"**, bấm **Bắt đầu xác thực**, cho phép camera.
  2. Nhìn thẳng → chớp mắt → quay đầu hai bên → giữ yên khi màn hình nháy 3-4 màu.
  3. Thành công hiện **"Đã hoàn tất kiểm tra"** (Nhóm 4 trả REAL); bị từ chối hiện ô lỗi đỏ.

## 5. Link HTTPS cho điện thoại / Nhóm 6

Điện thoại không vào được `127.0.0.1` của laptop, và Safari chỉ mở camera trên trang HTTPS.

1. Giữ bước 1 và 2 ở mục 3 đang chạy.
2. Bấm đúp `MO-LINK-IPHONE.bat` (lần đầu tự cài `cloudflared`).
3. Tìm dòng `https://xxxx.trycloudflare.com`, thêm **`#/app`** vào cuối (hoặc `#/camera` để chỉ thử camera).
4. Link **ai có cũng vào được** trong lúc cửa sổ còn mở, và chết khi tắt cửa sổ hoặc máy ngủ. Chỉ gửi cho người test.

**Link online cho Nhóm 6 (dùng server chung Nhóm 1):** chỉ cần bấm đúp `scripts\windows\MO-WEB-ONLINE.bat`. File này đóng gói web, chạy ở cổng 4180 rồi in ra link `https`. Máy phải bật, không ngủ và Docker phải chạy. Link đổi mỗi lần chạy lại.

**Link cho Nhóm 6 test do nhóm trưởng bật**, để mọi người test chung một database. Thành viên tự bật link chỉ để thử trên điện thoại của mình.

## 6. Ảnh khuôn mặt có bị lưu không?

- **Kiểm tra người thật (Nhóm 4):** API `/api/v1/ai/anti-spoof` chỉ đọc ảnh, trả REAL/FAKE, không lưu.
- **Thêm sinh viên kèm ảnh / điểm danh khuôn mặt (Nhóm 1 + 3):** server lưu ảnh mẫu và đặc trưng khuôn mặt của sinh viên vào database **trên máy đang chạy server**. Chỉ dùng ảnh của người đồng ý, đừng dùng ảnh người ngoài nhóm.

## 7. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| `Khong tim thay Node.js` / `Git` / `Docker` | Cài theo mục 1, đóng và mở lại cửa sổ rồi chạy lại. |
| `Docker Desktop chua chay` | Mở Docker Desktop, đợi Engine running. |
| Báo trùng cổng 5000 / 8000 / 8001 / 5432 | Đang có server cũ chạy: bấm `TAT-HE-THONG.bat`, trong Docker Desktop → Containers dừng dự án khác, rồi chạy lại. |
| Dòng `8001` chưa ra `200` | Face-service đang nạp model, đợi thêm 1 phút rồi mở lại http://127.0.0.1:8001/health. |
| `can't open file '/srv/scripts/download_models.py'` | Code Face-service tải thiếu do đường dẫn thư mục quá dài. Chạy `git pull` rồi bấm lại `CHAY-HE-THONG.bat`, file này tự lấy lại phần thiếu. |
| Lưu khuôn mặt báo `cần model mbf 512` | Máy thiếu model khuôn mặt. Chạy `git pull` rồi bấm lại `CHAY-HE-THONG.bat`, file này tự tải bổ sung. |
| Web báo dịch vụ Nhóm 4 "đang là bản cũ" hoặc "chưa bật được kiểm tra deepfake" | Chạy lại `CHAY-HE-THONG.bat` (hoặc `CHAY-SERVER-NHOM-4.bat`) để lấy nhánh task1.5 và cài lại. |
| Web báo "Không kết nối được dịch vụ xác thực" | Server Nhóm 4 chưa chạy: chạy `CHAY-HE-THONG.bat` hoặc `CHAY-SERVER-NHOM-4.bat`. |
| Đăng nhập báo không kết nối được server | Chưa chạy `CHAY-HE-THONG.bat`, hoặc sai địa chỉ: mở **Kết nối server** ở màn đăng nhập để kiểm tra. |
| `An Application Control policy has blocked this file` khi tự chạy server bằng Python | Windows (Smart App Control) chặn thư viện AI. **Dùng Docker** như mục 3, không tắt Smart App Control. |
| Ổ C đầy / Docker thiếu RAM | Docker Desktop → Containers: dừng dự án không dùng; Images: xóa image cũ. |
| GitHub báo `400 Request Header Or Cookie Too Large` | Xóa cookie của github.com trong trình duyệt, hoặc mở cửa sổ ẩn danh. |
| Cửa sổ hiện `===== CO LOI =====` | Chụp màn hình cửa sổ, gửi nhóm trưởng. |

## 8. Muốn sửa code

Không sửa thẳng trên `HuyHoang`. Việc của từng người nằm trong **Issues** trên GitHub. Tạo nhánh riêng, đẩy lên rồi mở Pull Request vào `HuyHoang`:

```
git checkout HuyHoang
git pull
git checkout -b ten-github/ten-viec
rem ... sửa code ...
npm run lint
npm test
git add .
git commit -m "mo ta ngan"
git push -u origin ten-github/ten-viec
```

- **Không commit** mật khẩu, file `.env`, ảnh khuôn mặt thật hay thư mục `.idea`.
- Quy tắc giao diện ở `AGENTS.md`, `DESIGN.md`, `UI-GUIDELINES.md`.
