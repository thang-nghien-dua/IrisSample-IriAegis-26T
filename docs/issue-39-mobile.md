# Kiểm thử Mobile và PWA · #39 · 14/12/2026

Dùng bản build Vite trên localhost qua adb reverse. Sáu màn Demo gồm đăng nhập, Hôm nay, Môn học, Sinh viên, Điểm danh và Báo cáo. Dữ liệu này chỉ xác nhận giao diện. Ảnh được lưu riêng theo tên máy và mã MB.

| Thiết bị | Kết quả và giới hạn |
| --- | --- |
| Pixel 2, Android 9, Chrome 69 | BUG-N5-004. Bản cũ trắng trang do cú pháp JS và thiếu globalThis. Khi thử lại còn lỗi mở menu và Object.hasOwn ở Báo cáo. Sau sửa, cả sáu màn mở được ở 412 px. Ảnh vẫn có mảng đen che nội dung dọc và ngang. Cần đối chiếu trên thiết bị khác. |
| Pixel 7, Android 14, Chrome 113 | BUG-N5-003. Kiểm tra lại ở 360 px sau khi cho ô tìm kiếm xuống dòng riêng. Menu, sáu màn, xoay ngang và mở Demo từ biểu tượng màn hình chính hoạt động. |
| Pixel Tablet, Android 13, Chrome 109 | Sáu màn ở 1280 × 648, điều hướng cố định, Báo cáo dọc và ngang, đăng nhập Demo từ biểu tượng màn hình chính. |
| BrowserStack Safari | iPhone 13 iOS 15 tới đăng nhập, iPhone 14 iOS 16 tới Chia sẻ, iPhone 15 Pro iOS 17 tới hộp thêm ứng dụng. Hết phiên trước khi hoàn thành MB-01 và MB-02. |
| iPhone 16 Pro Max | Đã kiểm tra ngày 15/12, xem kết quả bên dưới. |

MB-04 cần xác thực trong ứng dụng đã cài với webcam và dịch vụ liveness. Phiên Demo tĩnh và camera độc lập trên laptop chưa xác nhận được bước này.

## Kiểm tra bổ sung

- Windows, Chrome, Edge, Firefox và Cốc Cốc. Sáu màn ở 390, 360, 800 ngang, 768 và 1440 px. Không phát hiện tràn ngang toàn trang trong 120 lần đo.
- Chạy Playwright với bộ lọc MB-01 trong tests/ui/mobile-layout.spec.js để kiểm tra độ rộng gợi ý sau khi trừ padding. Kiểm tra gợi ý và chế độ giảm chuyển động qua Chromium, Firefox, WebKit đạt 6/6. WebKit tự động không xác nhận Safari trên iPhone thật.
- Chrome toàn bộ đạt 176/184 ở lượt đầu. Sáu trong tám ca đạt khi chạy lại. BUG-N5-005 lặp lại ở cả desktop và mobile trong tests/ui/server-contract.spec.js. Fixture yêu cầu reset_token nhưng nhận token và confirm_password. Cần nhóm đăng nhập đối chiếu OpenAPI với API thật.
- Build, lint các tệp sửa và 89 unit test đạt. Dùng bản production khi thử Chrome 69 vì bộ nạp phát triển Vite dùng cú pháp mới.

## Kiểm tra lại ngày 15/12/2026

- BUG-N5-004. Pixel 2 Android 9, Chrome 69, bản production với GPU host. Sáu màn và menu hiển thị dọc ở 412 px, không còn mảng đen. Đã tách nhãn ở Báo cáo cho Chrome cũ. Khi xoay ngang, Chrome dừng trong RenderThread. Chưa xác định nguyên nhân thuộc ứng dụng hay trình giả lập. Xem kết quả kiểm tra lại bên dưới.
- iPhone 16 Pro Max, iOS 27.2.1 theo người thử. MB-01, MB-02 và MB-05 đạt theo ảnh và xác nhận mở từ biểu tượng, đăng nhập, thao tác menu và xem báo cáo.
- MB-04 đạt trên iPhone lúc 07:43 ngày 15/12. PWA xin quyền camera, hiển thị hình trực tiếp, báo “Đã hoàn tất kiểm tra” và chuyển tới màn xem lại sau khi chọn “Sử dụng ảnh này”. Đối sánh danh tính vẫn ở chế độ Demo. Chưa xác nhận ghi điểm danh trên máy chủ.
- Lượt trước trong Messenger dừng sau bước 3/3. Bản Demo tĩnh trả HTTP 403 với yêu cầu liveness. Lượt kiểm tra lại dùng PWA kết nối dịch vụ liveness qua HTTPS.

## Pixel 2 · kiểm tra lại lúc 08:04–08:05 ngày 15/12

- MB-05 đạt trên AVD MB39_pixel_2_API28 với GPU host và SkiaGL. Nhật ký trước đó có lỗi OpenGL 0x506 trong cả Android Settings và System UI. Đặt tạm `adb shell setprop debug.hwui.renderer skiagl`, khởi động lại Chrome 69 và đóng các hộp thoại Chrome. Xoay ngang → dọc → ngang ở Báo cáo. Khung nhìn 684 × 332 và 412 × 604 px, độ rộng tài liệu lần lượt 684 và 412 px. Kiểm tra ảnh hai chiều không thấy tràn hay mảng đen ở lượt cuối. Cấu hình mặc định vẫn có rủi ro lỗi dựng hình.
- MB-03 đạt theo đường Thêm vào màn hình chính. Đăng nhập Demo thành công. Mở lại biểu tượng IriAegis vào trang Hôm nay trong tab Chrome, không ở chế độ standalone. Lượt này chưa xác nhận MB-04.
