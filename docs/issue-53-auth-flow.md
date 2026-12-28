# Báo cáo triển khai Issue #53

## Luồng đã triển khai

- **Giảng viên chưa đăng ký khuôn mặt:** đăng nhập bằng mật khẩu → hoàn tất liveness ba bước → gửi ảnh gốc của lượt quét tới `POST /auth/face-enroll` → chỉ nhận phiên chính thức sau khi server lưu khuôn mặt thành công.
- **Giảng viên đã đăng ký khuôn mặt:** chọn đăng nhập bằng mật khẩu hoặc nhập email/mã tài khoản rồi chọn đăng nhập bằng khuôn mặt. Luồng khuôn mặt nhận token giới hạn từ `POST /auth/face-login`, hoàn tất liveness, rồi xác minh tại `POST /auth/face-verify`.
- **Super Admin:** tiếp tục đăng nhập bằng mật khẩu; không dùng luồng đăng ký/đăng nhập khuôn mặt dành cho giảng viên.

Token enrollment và face-login chỉ được giữ trong bộ nhớ của màn đăng nhập, không lưu vào session storage. Chỉ access/refresh token chính thức mới tạo phiên web.

## Thay đổi chính

- `src/server/Auth.jsx`: thêm nút đăng nhập khuôn mặt; điều phối enrollment lần đầu hoặc face-login; xử lý sai mặt, hết lượt và token hết hạn.
- `src/server/Session.jsx` và `src/server/client.js`: gọi các endpoint tương ứng, gửi ảnh với token giới hạn không tự refresh, chỉ lưu phiên sau khi server hoàn tất enrollment/xác minh.
- `src/liveness/FullLivenessCamera.jsx`: chuyển ảnh JPEG gốc của cùng lượt liveness; dùng WASM local cùng origin, giữ dòng CDN cũ ở dạng comment, không dừng lượt vì track tạm thời mute và báo rõ lỗi camera.
- `scripts/prepare-mediapipe-assets.mjs`: chép WASM từ dependency đã cài vào `public/mediapipe/wasm` trước `dev`/`build`; thư mục tạo ra được gitignore.
- Backend Nhóm 1: hỗ trợ `login_method=password`, phát token enrollment, cấp token face-login có giới hạn theo tài khoản/IP và chỉ cấp phiên chính thức sau khi hoàn tất bước mặt.
- `openapi.yml` và `DOI-CHIEU-API-SERVER.md`: cập nhật contract và phân biệt endpoint đăng nhập với endpoint quản trị ảnh mặt.

## Giới hạn và xác minh

Ba bước liveness hiện được thực hiện ở trình duyệt; backend đối sánh ảnh cuối với khuôn mặt đã đăng ký nhưng chưa xác minh độc lập challenge/liveness gắn với ảnh đó. Vì vậy đây chưa phải cơ chế chống giả mạo được bảo đảm hoàn toàn từ server.

Backend Nhóm 1 đang nằm trong clone bị gitignore tại `.he-thong/nhom-1/server` (clone vẫn ở nhánh `main`); thay đổi đó không thuộc diff Git của repository chính và chưa được commit/push. Đã khởi động lại riêng API Nhóm 1; health trả HTTP 200 và các route face-auth đã được nạp.

Đã tái hiện lỗi CORS khi MediaPipe tải WASM từ jsDelivr. Với đường dẫn local, bốn file WASM được phục vụ cùng origin và FaceLandmarker khởi tạo được trong trình duyệt; `npm run build` thành công và output có cả WASM lẫn model. Vite đang chạy và trả HTTP 200. Không xác nhận được toàn bộ chuỗi chớp mắt/quay đầu/flash vì tab browser dùng để kiểm tra bị đánh dấu `hidden`, khiến liveness chủ động dừng video; cần thử ở tab đang foreground với camera thật. Không chạy bộ test tự động. `openapi.yml` vẫn có khóa `/students` trùng lặp như đã có ở HEAD; YAML được xác nhận parse với kiểm tra khóa trùng tắt và ba endpoint khuôn mặt có mặt. Chưa xác minh Safari/iPhone hoặc ảnh/video giả ngoài đời.
