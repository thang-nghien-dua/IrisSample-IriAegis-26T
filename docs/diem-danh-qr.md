# Điểm danh bằng mã QR

Server: Nhóm 1, `server/app/qr_routes.py`. Web: `src/server/QrAttendance.jsx` (giảng viên), `src/server/student/Checkin.jsx` và `QrScanner.jsx` (sinh viên), `src/server/qr.js` (đọc mã, câu báo lỗi).

## Mã QR chứa gì

Một đường dẫn: `https://<địa chỉ web>/#/app/qr?code=IRIQR1.<mã phiên>.<chu kỳ>.<chữ ký>`

- **Địa chỉ web**: để camera điện thoại mở được trang. Lấy theo địa chỉ giảng viên đang mở, nên giảng viên phải mở web bằng link công khai, không phải `localhost`.
- **Mã phiên**: chuỗi ngẫu nhiên server cấp khi giảng viên mở mã. Server tra từ đó ra môn học.
- **Chu kỳ**: số thứ tự của khoảng 15 giây hiện tại.
- **Chữ ký**: HMAC-SHA256 của các phần trên. Khóa chỉ nằm ở server, nên không ai tự tạo được mã.

Mã không chứa tên, mã sinh viên hay khuôn mặt.

## Các bước

1. Giảng viên vào Điểm danh, chọn môn, bấm **Mở mã QR**. Web gọi `POST /attendance/qr/sessions`, rồi cứ tối đa 5 giây tải lại để lấy mã mới và số người đã điểm danh.
2. Sinh viên quét bằng camera điện thoại, hoặc nút **Quét mã QR** trong trang. Lần đầu phải đăng nhập tài khoản sinh viên; server biết sinh viên là ai từ tài khoản, không phải từ mã QR.
3. Web gửi mã lên `POST /student/me/qr-scan`. Server kiểm tra chữ ký, mã còn hạn (chu kỳ này hoặc ngay trước), đúng giờ học, có trong lớp, đã đăng ký khuôn mặt, rồi trả một **vé** dùng trong 120 giây.
4. Sinh viên qua đủ chớp mắt, quay đầu, nháy màu. Web gửi vé và ảnh lên `POST /student/me/qr-checkin`; server so với khuôn mặt của đúng sinh viên đó rồi ghi điểm danh.

## Vì sao như vậy

- Mã đổi mỗi 15 giây: chụp mã gửi cho bạn ở nhà thì khó kịp dùng, nhưng không chặn được hoàn toàn nếu gửi ngay.
- Vẫn phải quét mặt: có mã và có tài khoản của người khác cũng không điểm danh hộ được.
- Một sinh viên một lượt mỗi môn mỗi ngày, quét lại không ghi thêm. Sai khuôn mặt quá 5 lần thì phải nhờ giảng viên.

## Điều kiện và giới hạn

- Server chỉ cho mở mã đúng thứ của lịch học, trong học kỳ, và trong **15 phút đầu giờ** hoặc **15 phút sau khi tan học**.
- Sinh viên cần có tài khoản (Super Admin cấp, hoặc server tự gửi qua email khi thêm sinh viên có email) và đã đăng ký khuôn mặt.
- 3 bước người thật chạy trên trình duyệt và server Nhóm 4; API QR của Nhóm 1 chỉ nhận một tấm ảnh, không tự kiểm tra 3 bước.
- Web đọc được cả mã trần do ứng dụng Android hiện. Chiều ngược lại chưa kiểm tra: mã của web là đường dẫn, ứng dụng Android có thể chưa nhận.
