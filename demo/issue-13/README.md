# Demo Nhóm 5 — Issue #13

Lê Quang Chiến phụ trách dữ liệu và kiểm thử trên điện thoại. Hạn bàn giao tối thiểu là 12h ngày 01/12/2026, báo cáo ngày 02/12/2026. Bản tối thiểu mở trực tiếp bằng trình duyệt qua HTTPS.

## Khởi động và nạp dữ liệu

1. Mở Docker Desktop. Chạy `scripts/windows/CHAY-HE-THONG.bat`, chờ kết quả kiểm tra ba dịch vụ, rồi chạy `scripts/windows/CHAY-WEB.bat`.
2. Mở `http://127.0.0.1:5173/#/app`, bấm **Kết nối server** nếu đang ở chế độ dữ liệu mẫu và đăng nhập bằng tài khoản admin mẫu nhận từ nhóm trưởng.
3. Vào danh sách môn học, chọn **Nhập CSV** và gửi `mon-hoc.csv`. Chờ tác vụ hoàn tất, kiểm tra lỗi từng dòng rồi mở môn `DEMO13`.
4. Trong môn, chọn **Nhập CSV vào môn**, kiểm tra mã môn `DEMO13` và gửi `sinh-vien.csv`. Chờ tác vụ hoàn tất. Kiểm tra `D13SV01`, `D13SV02` và `D13SV03` đều có trạng thái `Enrolled`. Nếu dữ liệu đã có từ một lần nhập trước, kiểm tra trạng thái trực tiếp vì server giữ trạng thái ghi danh cũ khi nhập lại.
5. Trong môi trường demo được nhóm thống nhất, mở từng hồ sơ và chọn **Xem / cập nhật ảnh**. Mỗi bạn đã đồng ý dùng một ảnh JPEG/PNG tối đa 5 MB của chính mình cho mã được phân, rồi bấm **Lưu ảnh lên server**. Giữ ảnh và bảng đối chiếu danh tính ngoài GitHub. Thống nhất thời điểm xóa ảnh sau demo với người quản lý môi trường. Nếu thiếu ảnh, ghi hồ sơ nào chưa có ảnh.
6. Trong màn email của `DEMO13`, chọn **Nhập CSV** ở vùng **Người nhận**, xem trước rồi nhập `nguoi-nhan.csv`. Xác nhận người nhận mẫu ở trạng thái **Không chọn**. Địa chỉ dùng để trình bày màn hình danh sách.

## Kiểm thử trên điện thoại thật

Mở đường dẫn HTTPS của môi trường demo đến `/#/app` trên cả hai máy. Dùng `scripts/windows/MO-LINK-IPHONE.bat` khi nhóm đã thống nhất dùng đường dẫn kiểm thử đó. Ghi model, phiên bản hệ điều hành, phiên bản trình duyệt và thời gian chạy dưới bảng. Thay **Chưa thử** bằng **Đạt** hoặc **Lỗi** sau khi thực hiện, kèm bước tái hiện và ảnh đã che thông tin cá nhân.

| Luồng | Kết quả mong đợi | Safari trên iPhone thật | Chrome Android |
|---|---|---|---|
| Kết nối server và đăng nhập | Mở được cổng nghiệp vụ qua HTTPS bằng tài khoản demo | Đã vào cổng nghiệp vụ qua HTTPS, màn hình hiển thị chế độ **Server** | Chưa thử |
| Xem môn và danh sách sinh viên | Tìm được `DEMO13` và thấy đủ ba mã đã ghi danh | Đạt. Thấy `D13SV01`, `D13SV02`, `D13SV03` | Chưa thử |
| Camera và liveness | Cấp quyền camera, làm theo hướng dẫn và nhận kết quả liveness | Đạt trên màn `/#/camera`. Camera mở và hiện **Đã hoàn tất kiểm tra** | Chưa thử |
| Điểm danh qua server | Đối chiếu đúng sinh viên, môn và buổi sau khi ghi nhận | `DEMO13` ngày 01/12/2026 hiển thị 3/3 đã ghi nhận. `D13SV01` lúc 19:47:32, `D13SV02` lúc 20:24:23 và `D13SV03` lúc 20:24:57 | Chưa thử |

Chiến kiểm thử ngày 01/12/2026 bằng **Safari trên iPhone 16 Pro Max, iOS 26.5**. **Điểm danh bằng khuôn mặt đạt cho `D13SV02`**. Chiến xác nhận web báo thành công sau khi quét và tự ghi nhận. Đối chiếu lịch sử điểm danh thấy đúng mã `D13SV02`, môn `DEMO13` và giờ `20:24:23`.

Nếu #7 chưa sẵn sàng, ghi rõ lý do ở dòng điểm danh và bàn giao kết quả các dòng còn lại. Khi báo cáo, mở `DEMO13` trên điện thoại, cho thấy danh sách đã ghi danh và trình bày kết quả thực tế trên từng thiết bị.

## Theo dõi ảnh mẫu và bàn giao

| Mã demo | Ảnh trên server demo |
|---|---|
| `D13SV01` | Chưa xác nhận |
| `D13SV02` | Chưa xác nhận |
| `D13SV03` | Chưa xác nhận |

Ngày 01/12/2026, Safari trên iPhone đã mở camera và hiển thị ảnh vừa chụp trong hộp thoại hồ sơ, đồng thời báo lỗi `404` (URL không tồn tại trên server). Chưa xác định lỗi xảy ra ở thao tác tải ảnh hiện tại hay lưu ảnh. Web gọi `/students/{student_id}/photo` cho cả hai thao tác. Đường dẫn có trong `openapi.yml` nhưng chưa thấy route tương ứng trong bản server Nhóm 1 cục bộ. Cần đối chiếu hợp đồng API với Phi (#8) và Nhóm 1, sau đó thử tải lại ảnh để xác nhận từng hồ sơ.

Sau khi người tham gia tự nguyện tải ảnh, mở lại hồ sơ để xác nhận ảnh đã lưu và cập nhật bảng theo mã. Khi mở PR vào `tich-hop-nhom-1`, kèm ảnh màn hình desktop và điện thoại đã che thông tin cá nhân, kết quả theo thiết bị và các luồng đang chờ tích hợp. Trong báo cáo cuối kỳ, Chiến trình bày bộ CSV, cách xác nhận ghi danh sau khi nhập và những luồng đã kiểm tra trên từng máy.

## Kiểm tra tự động

- `npm.cmd test`: 83 bài đạt. `npm.cmd run lint` và `npm.cmd run build` đạt.
- `npm.cmd run test:ui -- tests/ui/server-workflows.spec.js`: 12 bài đạt trên Chrome Windows ở viewport 390 × 844 và 1440 × 1000 với API giả lập.
- Server Nhóm 1 chạy cục bộ trong Docker đã nhập `DEMO13` và 3 sinh viên, xác nhận cả 3 có trạng thái `Enrolled` và người nhận mẫu có `is_selected: false`. API qua proxy web, liveness và Face-service đều trả HTTP 200 khi kiểm tra health.
- Ảnh danh sách `DEMO13` trên Chrome Windows, lấy từ server Nhóm 1 cục bộ, nằm trong `test-results/issue13-roster-390.png` và `test-results/issue13-roster-1440.png`. Kết quả thiết bị thật ghi ở bảng trên.
- Nếu `docker port hkdn_api` báo cổng máy chủ `5500` như môi trường đã kiểm tra, đặt `$env:API_PROXY_TARGET = 'http://127.0.0.1:5500'` trong PowerShell trước khi chạy `CHAY-WEB.bat`. Kiểm tra `http://127.0.0.1:5173/api/v1/health` trả HTTP 200.

## Ảnh minh chứng

- [Chrome Windows — danh sách ba sinh viên đã ghi danh](minh-chung/desktop-demo13.png)
- [Safari iPhone — DEMO13 đã ghi nhận 3/3 lượt điểm danh](minh-chung/iphone-diem-danh-demo13.png)
- [Safari iPhone — đã mở màn chụp ảnh hồ sơ](minh-chung/iphone-man-chup-anh.png). Ảnh chụp ở bước trước khi lưu ảnh lên server.
