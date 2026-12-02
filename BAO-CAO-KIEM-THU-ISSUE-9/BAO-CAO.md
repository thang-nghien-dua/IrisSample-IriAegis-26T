# Báo cáo kiểm thử — Tài khoản, môn học và ghi danh

- Issue: [#9 — Tài khoản, môn học, ghi danh + sửa test server-contract](https://github.com/thang-nghien-dua/IrisSample-IriAegis-26T/issues/9)
- Ngày chạy: 02/12/2026
- Nhánh: `Phuoc/test-CRUD`
- Bộ kiểm thử: Playwright, Chrome desktop 1440 × 1000 và mobile 390 × 844
- Lệnh chạy: `npx playwright test tests/ui/issue-9-account-course-enrollment.spec.js --reporter=line`
- Kết quả runner: 6/6 test pass. Trong đó test tạo tài khoản pass vì đã xác nhận và ghi nhận lỗi API contract như mong đợi; **không đồng nghĩa chức năng tạo tài khoản đạt**.

## Bảng kết quả chức năng

| Chức năng | Kết quả | Ghi chú | Ảnh minh chứng |
|---|---|---|---|
| Đăng nhập Super Admin | Đạt trong fixture | Điều hướng đến màn Môn học phụ trách. Chưa xác nhận bằng thông tin đăng nhập server Nhóm 1. | Ảnh nằm trong test flow đăng ký; xem [ảnh desktop](anh/desktop-chrome-account-register-error.png) / [ảnh mobile](anh/mobile-chrome-account-register-error.png). |
| Tạo tài khoản giảng viên | Lỗi | Payload gửi `confirm_password`, không được API contract chấp nhận. UI hiển thị lỗi; tài khoản không được tạo. | [Desktop](anh/desktop-chrome-account-register-error.png) · [Mobile](anh/mobile-chrome-account-register-error.png) |
| Sửa / xóa tài khoản giảng viên | Chưa kiểm thử | Trang quản trị hiện không cung cấp thao tác sửa/xóa tài khoản; API tương ứng cũng chưa có trong hợp đồng UI. | Chưa có ảnh. |
| Tạo môn học | Đạt trong fixture | Tạo môn `ISSUE9`, gán giảng viên hiện có `ADM1`. | [Desktop](anh/desktop-chrome-course-created-list.png) · [Mobile](anh/mobile-chrome-course-created-list.png) |
| Sửa môn học | Đạt trong fixture | Đổi tên môn và lưu thành công. | [Desktop](anh/desktop-chrome-course-edited-search.png) · [Mobile](anh/mobile-chrome-course-edited-search.png) |
| Xem / tìm môn trong danh sách | Đạt trong fixture | Tìm đúng tên môn sau khi sửa. | [Desktop](anh/desktop-chrome-course-edited-search.png) · [Mobile](anh/mobile-chrome-course-edited-search.png) |
| Xóa môn học | Đạt trong fixture | Xác nhận xóa; môn không còn trong kết quả tìm kiếm. | Ảnh danh sách trước xóa: [desktop](anh/desktop-chrome-course-edited-search.png) · [mobile](anh/mobile-chrome-course-edited-search.png) |
| Ghi danh sinh viên | Đạt trong fixture | Ghi danh `SV030`; tìm trong danh sách để kiểm tra do danh sách phân trang. | [Desktop](anh/desktop-chrome-enrollment-added.png) · [Mobile](anh/mobile-chrome-enrollment-added.png) |
| Bỏ sinh viên khỏi môn | Đạt trong fixture | Gỡ ghi danh `SV030`; kiểm tra sinh viên không còn trong kết quả tìm kiếm. | [Desktop](anh/desktop-chrome-enrollment-removed.png) · [Mobile](anh/mobile-chrome-enrollment-removed.png) |
| Kiểm thử với server Nhóm 1 thật | Chưa xác nhận | Bộ chạy lần này dùng API fixture, không gửi thay đổi lên server thật. Cần tài khoản kiểm thử được nhóm cấp để chạy xác nhận tích hợp. | Không có ảnh server thật. |

## Kịch bản

Spec: [issue-9-account-course-enrollment.spec.js](../../tests/ui/issue-9-account-course-enrollment.spec.js)

1. Đăng nhập bằng vai trò Super Admin.
2. Tạo tài khoản giảng viên và kiểm tra phản hồi lỗi contract.
3. Tạo môn học, gán giảng viên, sửa, tìm kiếm, xóa.
4. Ghi danh một sinh viên vào môn và kiểm tra danh sách.
5. Bỏ ghi danh sinh viên và xác nhận danh sách được cập nhật.
6. Chạy trên hai cấu hình viewport desktop và mobile; lưu ảnh trong thư mục `anh/`.

## Lỗi và việc cần tiếp tục

### Payload tạo tài khoản

Fixture kiểm tra theo OpenAPI phát hiện trường `confirm_password` dư trong request đăng ký. Cần đối chiếu payload thực tế với `server/app/routes.py` và `docs/openapi.yml` của Nhóm 1 trước khi sửa. Hiện chưa thể kết luận đây có phải lỗi phía server hay khác biệt giữa tài liệu và server bản mới.

### Phạm vi chưa được xác nhận

- Chưa chạy trên server Nhóm 1 thật như yêu cầu trong Issue #9.
- Chưa kiểm thử sửa/xóa tài khoản, đổi mật khẩu, quên/đặt lại mật khẩu và nhập CSV trong báo cáo này.
- Kết quả môn học và ghi danh xác nhận UI/payload qua fixture, không chứng minh dữ liệu đã được lưu trên server thật.
