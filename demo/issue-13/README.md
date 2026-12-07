# IriAegis · Demo và kiểm thử Issue #13

Người phụ trách **Lê Quang Chiến**.

## Chạy và nạp dữ liệu

1. Mở Docker Desktop, chạy `scripts/windows/CHAY-HE-THONG.bat` và kiểm tra ba dịch vụ trả HTTP 200 theo mục 3 của [hướng dẫn Windows](../../HUONG-DAN-CHAY-WINDOWS.md). Chạy `scripts/windows/CHAY-WEB.bat` để mở bản dev tại `http://127.0.0.1:5173/#/app`.
2. Chọn **Kết nối server** nếu đang ở chế độ dữ liệu mẫu, rồi dùng tài khoản admin mẫu do nhóm trưởng cung cấp.
3. Vào **Môn học → Nhập CSV**, chọn [mon-hoc.csv](mon-hoc.csv), chờ tác vụ hoàn tất và mở môn `DEMO13`.
4. Chọn **Nhập CSV vào môn**, kiểm tra mã môn `DEMO13`, rồi gửi [sinh-vien.csv](sinh-vien.csv). Kiểm tra kết quả từng dòng và trạng thái ghi danh của `D13SV01`, `D13SV02`, `D13SV03`.
5. Mở **Email** cho môn `DEMO13`. Chọn **Nhập CSV** trong phần **Người nhận**, nhập [nguoi-nhan.csv](nguoi-nhan.csv) và kiểm tra địa chỉ mẫu ở trạng thái **Không chọn**.
6. Trong môi trường demo, mỗi thành viên tự nguyện dùng **Xem / cập nhật ảnh** để tải ảnh của chính mình vào mã được phân. Mở lại hồ sơ để xác nhận ảnh đã lưu. Nhóm giữ ảnh và danh sách đối chiếu trong môi trường demo có quyền truy cập giới hạn.

| Mã demo | Xác nhận ảnh đã lưu trên server |
|---|---|
| D13SV01 | Chờ xác nhận |
| D13SV02 | Chờ xác nhận |
| D13SV03 | Chờ xác nhận |

## Cài và thử trên điện thoại

Sau khi thử bản dev, dừng tiến trình web trên cổng 5173. Chạy `npm.cmd run build`, rồi chạy `npm.cmd run preview -- --host 127.0.0.1 --port 5173 --strictPort` để thử đúng service worker của bản build qua cùng proxy API. Chạy `scripts/windows/MO-LINK-IPHONE.bat` và mở link HTTPS với đuôi `/#/app` trên từng máy.

Trên Safari iPhone, mở menu **Chia sẻ → Thêm vào Màn hình chính**. Trên Chrome Android, mở menu trình duyệt, chọn **Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính**. Mở app từ biểu tượng vừa tạo và thử các luồng trong bảng.

| Luồng | Kết quả cần thấy | Safari iPhone thật | Chrome Android thật |
|---|---|---|---|
| Cài và mở từ biểu tượng | Biểu tượng IriAegis mở cổng nghiệp vụ ở chế độ standalone | Đạt trên iPhone thật qua HTTPS. Đã thấy biểu tượng trên màn hình chính và [màn đăng nhập mở ở chế độ standalone](minh-chung/iphone-pwa-login.png) | Chưa thử bản này |
| Đăng nhập | Hai liên kết cuối trang thẳng hàng, tài khoản demo vào được chế độ Server | Đã xác nhận hai liên kết cùng hàng. Chưa xác nhận đăng nhập vào server | Chưa thử bản này |
| Môn học và sinh viên | Môn DEMO13 có đủ ba mã sinh viên ghi danh | Đã mở [danh sách môn ở chế độ Demo](minh-chung/iphone-demo-courses.png). Chưa kiểm tra DEMO13 trên server | Chưa thử bản này |
| Camera và liveness | Mở được camera từ app đã cài, cấp quyền và hoàn tất kiểm tra | Chưa thử bản này | Chưa thử bản này |
| Điểm danh | Đúng sinh viên, môn và buổi khi luồng [#7](https://github.com/thang-nghien-dua/IrisSample-IriAegis-26T/issues/7) có trên bản tích hợp | Đã mở [danh sách điểm danh](minh-chung/iphone-demo-attendance.png), [danh sách có lượt ghi nhận mẫu](minh-chung/iphone-demo-attendance-status.png) và [biểu mẫu trước bước camera](minh-chung/iphone-demo-check-in-form.png). Chưa xác nhận lượt ghi nhận mới trên server | Chưa thử bản này |
| Báo cáo | Hiện lượt điểm danh đúng với buổi vừa thử | [Báo cáo theo buổi](minh-chung/iphone-demo-reports.png) hiển thị 2 đúng giờ, 1 muộn, 5 vắng từ dữ liệu mẫu. Chưa đối chiếu với server | Chưa thử bản này |

Ảnh chụp ngày 07/12/2026 trên iPhone thật, mở từ biểu tượng IriAegis đã thêm qua Safari. Chưa ghi model máy hoặc phiên bản iOS. Có thêm ảnh [Hôm nay](minh-chung/iphone-demo-today.png) và [menu điều hướng](minh-chung/iphone-demo-menu.png). Tên và mã sinh viên trong ảnh là dữ liệu mẫu tích hợp trong ứng dụng.

Ghi model máy, phiên bản hệ điều hành/trình duyệt và ngày chạy. Đặt ảnh biểu tượng và ảnh đăng nhập, môn học, điểm danh, báo cáo đã che thông tin cá nhân trong `minh-chung/`, rồi đính kèm bảng và ảnh vào PR.

## Kiểm tra bản build trên Windows

- `npm.cmd run lint` và `npm.cmd run build` đạt. `npm.cmd test` đạt 83/83. Playwright đạt 24/24 ca cho `mobile-layout.spec.js` và `server-workflows.spec.js` trên Chrome Windows với API giả lập.
- Chrome trên bản preview đã xác nhận service worker điều khiển trang, hai icon đúng kích thước và giao diện đăng nhập vẫn mở được khi ngắt mạng. Các yêu cầu tới `/api/v1`, `/liveness-api` và đường dẫn ảnh thử đều cần mạng. Khi có mạng, cả ba dịch vụ thật trả HTTP 200 ở endpoint health.
- Ảnh trang đăng nhập ở [360px](minh-chung/chrome-emulation-login-360.png), [390px](minh-chung/chrome-emulation-login-390.png), [768px](minh-chung/chrome-windows-login-768.png) và [1440px](minh-chung/chrome-windows-login-1440.png) chụp bằng Playwright trên Windows.
