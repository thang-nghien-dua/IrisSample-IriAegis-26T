# Kiểm thử giao diện và camera · #56

Lê Quang Chiến · 30/12/2026 · Windows · nền HuyHoang 59bdcee, có PR #51.

## Giao diện

Ở 360 × 640, form sinh viên rộng 328 px và lệch trái. Đã giới hạn quy tắc chiều rộng riêng cho màn từ 768 px. Các form trên điện thoại dùng chung chiều rộng của hộp thoại di động.

Playwright dùng dữ liệu mẫu, mở danh sách và hộp thoại ở 390, 360, 768 và 1440 px. Kiểm tra tràn ngang, chiều rộng hộp thoại, vị trí nút cuối và phần tử nhận chạm sau khi cuộn. Khởi tạo từng kích thước trước khi mở trang để tránh vùng vẽ WebKit giữ kích thước cũ.

| Màn | Bằng chứng |
|---|---|
| Tài khoản và phân quyền | [Danh sách](admins-360.png) · [Chỉnh sửa](admins-form-360.png) |
| Sao lưu và khôi phục | [360 px](backups-360.png) · [1440 px](backups-1440.png) |
| Môn học | [Thêm môn](courses-form-360.png) |
| Sinh viên | [Trước sửa](before.png) · [Sau sửa](students-form-360.png) · [WebKit](webkit.png) |

## BUG-N5-007 vẫn tái hiện

Android Emulator Pixel 2, Android 9, Chrome 69.0.3497.100, camera giả lập, bản production 59bdcee. Mở /#/camera, đồng ý, bắt đầu xác thực và cho phép camera. Kỳ vọng bắt đầu kiểm tra người thật. Thực tế ứng dụng báo “ModuleFactory not set.” trước khi xác thực. [Ảnh lỗi](chrome69.png) còn có mảng đen khi dựng hình. Chưa xác định nguyên nhân mảng đen. Đây là lượt kiểm tra camera độc lập trên trình duyệt, chưa chạy lại toàn bộ MB-04 trong PWA đã cài.

## Mức độ kiểm chứng

- CHAY-HE-THONG.bat đã chạy đến XONG. Server Nhóm 1 35770b4, Face-service và liveness trả HTTP 200. Các ca Playwright bên dưới dùng API mô phỏng.
- Điểm danh trực tiếp #52 và báo cáo tự cập nhật #54 đã chạy với fixture Chrome. Ca camera giả lập desktop quá thời gian ở lượt đầu, chạy lại riêng thành công.
- Đăng nhập khuôn mặt #53 thử riêng bản PR #67 tại 3fa688c. Chrome và WebKit 360 px mở tới [màn xác thực](face-login.png) với phản hồi mẫu. Chưa đối sánh danh tính.
- iPhone thật và Android thật đều chờ kiểm tra cả ba chức năng. Cần ghi mẫu máy, hệ điều hành, trình duyệt, thời gian mở camera 10 phút, nhiệt, độ giật, tự tắt, xoay ngang và trở lại từ nền. Chỉ đính kèm bằng chứng không lộ khuôn mặt hay thông tin đăng nhập.

## Kết quả tự động

Lint và build thành công. npm test 108/108. mobile-layout.spec.js lượt cuối 20/20 Chrome desktop và mobile, 10/10 WebKit mô phỏng. Bộ kiểm tra chọn lọc Chrome cho camera, các chức năng Nhóm 1, báo cáo và bố cục 24/24 trước khi hoàn thiện kiểm tra vị trí nút. Không cộng gộp các lượt chạy trùng.
