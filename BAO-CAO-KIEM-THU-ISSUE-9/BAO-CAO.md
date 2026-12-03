# Báo cáo kiểm thử — Tài khoản, môn học và ghi danh

- Issue: [#9 — Tài khoản, môn học, ghi danh + sửa test server-contract](https://github.com/thang-nghien-dua/IrisSample-IriAegis-26T/issues/9)
- Ngày chạy: 02/12/2026
- Nhánh: `Phuoc/test-CRUD`
- Bộ kiểm thử: Playwright, Chrome desktop 1440 × 1000 và mobile 390 × 844
- Lệnh chạy: `npx playwright test tests/ui/issue-9-account-course-enrollment.spec.js --reporter=line`
- Kết quả runner: 8/8 test pass trên hai viewport với fixture. Ngoài runner, đã chạy smoke test qua Web đang kết nối API Docker thật tại `127.0.0.1:5000`; chi tiết ở phần dưới.

## Bảng kết quả chức năng

| Chức năng | Kết quả | Ghi chú | Ảnh minh chứng |
|---|---|---|---|
| Đăng nhập Super Admin | Đạt trên server thật và fixture | Đăng nhập qua Web bằng Super Admin seed; trang chính tải danh sách môn từ API live. Tài khoản mới tạo cũng đăng nhập được. | [Ảnh live tài khoản mới](anh/live-server-admin-created.png) · Ảnh fixture: [desktop](anh/desktop-chrome-account-register-error.png) / [mobile](anh/mobile-chrome-account-register-error.png). |
| Tạo tài khoản giảng viên | Đạt trên server thật | Web tạo tài khoản `ADM_4CD34AFD1CD6` thành công; đăng nhập bằng tài khoản mới trả HTTP 200 và role `ADMIN`. Fixture OpenAPI riêng vẫn báo khác biệt schema. Tài khoản test được giữ lại theo xác nhận của người dùng vì backend không có API xóa Admin. | [Ảnh live](anh/live-server-admin-created.png) · Ảnh fixture: [Desktop](anh/desktop-chrome-account-register-error.png) · [Mobile](anh/mobile-chrome-account-register-error.png) |
| Sửa / xóa tài khoản giảng viên | Chưa kiểm thử | Trang quản trị hiện không cung cấp thao tác sửa/xóa tài khoản; API tương ứng cũng chưa có trong hợp đồng UI. | Chưa có ảnh. |
| Tạo môn học | Đạt trên server thật và fixture | Trên server: tạo `QA20261202X6`, gán giảng viên seed `ADM_001`. | [Fixture desktop](anh/desktop-chrome-course-created-list.png) · [Fixture mobile](anh/mobile-chrome-course-created-list.png) |
| Sửa môn học | Đạt trên server thật và fixture | Trên server: đổi tên thành “Kiểm thử live đã sửa 20261202”, tải lại và thấy dữ liệu mới. | [Fixture desktop](anh/desktop-chrome-course-edited-search.png) · [Fixture mobile](anh/mobile-chrome-course-edited-search.png) |
| Xem / tìm môn trong danh sách | Đạt trên server thật và fixture | Môn test xuất hiện trong danh sách và trang chi tiết live. | [Fixture desktop](anh/desktop-chrome-course-edited-search.png) · [Fixture mobile](anh/mobile-chrome-course-edited-search.png) |
| Xóa môn học | Đạt trên server thật và fixture | Xóa mềm qua Web; môn không còn trong danh sách live. | Ảnh fixture: [desktop](anh/desktop-chrome-course-edited-search.png) · [mobile](anh/mobile-chrome-course-edited-search.png) |
| Ghi danh sinh viên | Đạt trên server thật và fixture | Tạo sinh viên kiểm thử, ghi danh vào môn; danh sách live hiển thị trạng thái `Enrolled`. | [Fixture desktop](anh/desktop-chrome-enrollment-added.png) · [Fixture mobile](anh/mobile-chrome-enrollment-added.png) |
| Bỏ sinh viên khỏi môn | Đạt trên server thật và fixture | Hủy ghi danh trên live server; danh sách chuyển về 0. Hồ sơ sinh viên được xóa mềm sau test. | [Fixture desktop](anh/desktop-chrome-enrollment-removed.png) · [Fixture mobile](anh/mobile-chrome-enrollment-removed.png) |
| Kiểm thử với server Nhóm 1 thật | Đạt luồng đã yêu cầu | Health/login, tạo tài khoản mới + login lại, CRUD môn, tạo sinh viên, ghi danh/bỏ ghi danh chạy qua Web thật. Test account giữ lại; môn/sinh viên đã xóa mềm. | [Ảnh tài khoản live](anh/live-server-admin-created.png) |

## Kịch bản

Spec: [issue-9-account-course-enrollment.spec.js](../../tests/ui/issue-9-account-course-enrollment.spec.js)

1. Đăng nhập bằng vai trò Super Admin.
2. Tạo tài khoản giảng viên trên server thật; xác minh đăng nhập bằng tài khoản mới. Fixture riêng kiểm tra mismatch OpenAPI.
3. Tạo môn học, gán giảng viên, sửa, tìm kiếm, xóa.
4. Ghi danh một sinh viên vào môn và kiểm tra danh sách.
5. Bỏ ghi danh sinh viên và xác nhận danh sách được cập nhật.
6. Xác nhận Web không gửi query `status`/`sort` mà source route Nhóm 1 hiện không xử lý.
7. Chạy trên hai cấu hình viewport desktop và mobile; lưu ảnh trong thư mục `anh/`.

## Đối chiếu và việc cần tiếp tục

### Khác biệt giữa route và OpenAPI

Repo Nhóm 1 `trungkhanh253/Project_HKDN`, nhánh `main`, commit `e85ed7a7c63c8af71c458362f7786e25edaa7f17`: route đăng ký bắt `confirm_password` và `admin_code`, còn `docs/openapi.yml` không khai báo `confirm_password` và để `admin_code` tùy chọn. Payload mặc định của Web khớp route. Fixture của repo Web kiểm tra theo OpenAPI Web và báo mismatch; probe live với mã giảng viên trùng trả 409 theo dự kiến. Sau đó đăng ký bằng mã duy nhất thành công, và tài khoản mới đăng nhập được.

Route Nhóm 1 cũng không đọc query `status` ở danh sách môn hoặc `sort` ở danh sách ghi danh, dù `docs/openapi.yml` có mô tả chúng. Web profile mặc định đã ngừng gửi các query này; profile `openapi` vẫn giữ hỗ trợ theo đặc tả.

### Smoke test trực tiếp ngày 02/12/2026

- API `http://127.0.0.1:5000/api/v1/health` trả HTTP 200; đăng nhập Super Admin qua Web thành công và danh sách môn live tải được.
- Qua giao diện Web thật: tạo, sửa, xem chi tiết và xóa mềm môn `QA20261202X6`; tạo sinh viên `QA_STU_20261202X6`, ghi danh với trạng thái `Enrolled`, hủy ghi danh, rồi xóa mềm sinh viên.
- Đã kiểm tra lại API: môn và sinh viên không còn trong danh sách hoạt động; roster của môn đã xóa trả 404. Bản ghi soft-delete vẫn có thể còn trong DB theo thiết kế backend.
- Probe form đăng ký gửi email test mới nhưng cố ý dùng mã giảng viên đã tồn tại. Server trả HTTP 409 `ADMIN_CODE_EXISTS`, không tạo tài khoản; điều này xác nhận payload đã qua bước kiểm tra trường và chạm tới kiểm tra trùng mã.
- Sau khi người dùng xác nhận cho phép tạo test admin tồn tại lâu dài, Web tạo `ADM_4CD34AFD1CD6` (`LIVE_TEST_20261202_2016`) thành công; đăng nhập với tài khoản này trả HTTP 200, role `ADMIN`. Bản ghi được giữ lại vì backend không có endpoint xóa Admin.

### Phạm vi chưa được kiểm thử

- Chưa chạy toàn bộ regression 38 operation với backend thật; smoke test trực tiếp chỉ bao gồm các luồng được liệt kê ở trên.
- Chưa kiểm thử sửa/xóa tài khoản, đổi mật khẩu, quên/đặt lại mật khẩu và nhập CSV trong báo cáo này.
- Test account `ADM_4CD34AFD1CD6` còn trong DB; API Nhóm 1 hiện không có endpoint xóa Admin. Môn và sinh viên test đã xóa mềm.
