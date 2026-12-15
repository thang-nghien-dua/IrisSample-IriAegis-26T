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


## Đối chiếu BUG-N5-003 và BUG-N5-004

[PR #41](https://github.com/thang-nghien-dua/IrisSample-IriAegis-26T/pull/41) tách riêng hai bản sửa từ #30 trên nền HuyHoang. Build và 6/6 ca Playwright Chrome đạt. Ở 360 px, gợi ý tìm kiếm hiển thị đủ trên một hàng, bộ lọc ở hàng sau.

Pixel 2 Android 9, Chrome 69, MB-01 và MB-05. Chạy chế độ phần mềm bằng `-gpu swangle`, trình giả lập báo Google SwiftShader. Vẫn thấy mảng đen khi xoay ở màn đăng nhập. Bản dùng GPU host cũng gặp lỗi dựng hình Android. Với SkiaGL, lần thử cuối của Báo cáo hiển thị đúng cả hai chiều. Chưa đủ bằng chứng để quy toàn bộ lỗi cho GPU. Phân biệt lỗi trang trắng do JavaScript đã sửa với hiện tượng mảng đen khi dựng hình.

## BrowserStack Live · lý do bị chặn ngày 14/12

Cả ba máy đều mở được liên kết HTTPS. Phiên dùng thử hết thời gian trước khi hoàn thành MB-01 và MB-02.

| Máy | Thao tác cuối cùng đã kiểm tra |
| --- | --- |
| iPhone 13 · iOS 15 | Hiện trang đăng nhập, chưa xác nhận đăng nhập hoặc cài đặt. |
| iPhone 14 · iOS 16 | Vào trang chủ Demo và mở Chia sẻ trong Safari, chưa xác nhận thêm và mở lại. |
| iPhone 15 Pro · iOS 17 | Đăng nhập Demo, bấm Add, chưa xác nhận mở từ biểu tượng. |

## MB-04 · kiểm tra camera ngày 15/12

- Pixel 2 Android 9 Chrome 69. PWA mở ở chế độ standalone. Khung ban đầu phụ thuộc aspect-ratio, co lại khi mất phần giữ chỗ. Đã bổ sung kích thước dự phòng và đặt vòng hướng dẫn tại gốc khung. Lượt thử khung 206 × 330 px vẫn lỗi ModuleFactory not set. Thử riêng bộ nạp chuyển đổi cú pháp gặp memory access out of bounds. Không đưa bộ nạp thử nghiệm vào bản phát hành.
- Pixel 7 Android 14. PWA standalone mở webcam 720 × 1280. Video và vòng hướng dẫn có cùng vị trí và kích thước 275 × 439 px. Mặt bị cắt ở mép trái, lượt xác thực hết thời gian. Chưa xác nhận giải pháp cho khung hình webcam.
- Pixel Tablet chưa xác nhận MB-04. 10/10 ca Playwright kiểm tra giao diện camera đạt, không thay thế thử nghiệm webcam.

## Đối chiếu với bảng nhóm 5 ngày 15/12/2026

Kiểm thử lại bản dựng b4a2ab3 của [PR #41](https://github.com/thang-nghien-dua/IrisSample-IriAegis-26T/pull/41) trên Pixel 2 Android 9, Chrome 69, GPU host và SkiaGL.

- MB-01 đạt sau khi thử lại. Đăng nhập Demo, mở và đóng menu, chuyển giữa Hôm nay, Môn học, Sinh viên, Điểm danh và Báo cáo. Ảnh đầu của Sinh viên còn trắng. Mở lại và chờ tải xong thì danh sách hiện đủ.
- MB-05 đạt với cấu hình trên. Xoay ngang ở Báo cáo rồi về dọc. Không thấy mảng đen trong ảnh Báo cáo ngang. Kết quả này không xác nhận SwiftShader đã hết lỗi.
- BUG-N5-003 và BUG-N5-004 đã đóng. BUG-N5-007 theo dõi riêng lỗi khởi tạo liveness trên Chrome 69.

Trên iPhone 16 Pro Max, người kiểm thử xác nhận MB-01, MB-02, MB-04 và MB-05 đạt trong phạm vi Demo. Lượt PWA lúc 07:43 hoàn tất kiểm tra camera và chuyển đến bước xem ảnh. Đối sánh danh tính vẫn là mô phỏng. Lượt trước trong Messenger không dùng để kết luận về PWA.
