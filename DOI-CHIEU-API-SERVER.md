# Đối chiếu Web với API nhóm 1

Ngày cập nhật: **02/12/2026**. Nguồn chính: `openapi.yml` trong repository; đối chiếu bổ sung với `server/app/routes.py` và `docs/openapi.yml` của repo Nhóm 1. Phạm vi: chế độ **Server** của Web, không dùng các thao tác mock làm bằng chứng kết nối API.

## 0. Cập nhật 23/12/2026: chức năng mới của Nhóm 1

Đối chiếu với `trungkhanh253/Project_HKDN`, nhánh `main`, commit `9906173`. Mục này thay cho các chỗ bên dưới còn ghi 38 operation hoặc ghi chưa có API sao lưu, sửa/xóa/ảnh Admin.

| Chức năng | API | Màn hình |
|---|---|---|
| Số tín chỉ (1–30), mô tả môn | `credits`, `description` trong POST/PUT `/subjects` | Form và chi tiết môn |
| Lớp sinh viên | `class_name` trong POST/PUT `/students` | Form, danh sách, hồ sơ |
| Sửa, khóa, xóa Admin | PUT, DELETE `/admins/{admin_id}` | Quản trị viên, Hồ sơ của tôi |
| Khuôn mặt Admin | POST `/admins/{admin_id}/face`, POST `.../face/verify`, GET `.../photo` | Chi tiết quản trị viên, Hồ sơ của tôi |
| Sao lưu, khôi phục | `/system/backups`, `/system/restore` | Sao lưu & khôi phục (Super Admin) |

- `openapi.yml` được bổ sung các operation và trường trên từ `docs/openapi.yml` của Nhóm 1, thành 50 operation Web; phần cũ giữ nguyên. `POST /auth/face-verify` chỉ dùng cho bước 2 khi giảng viên đăng nhập; xác thực trong Hồ sơ vẫn dùng `/admins/{admin_id}/face/verify`.
- File sao lưu phải tải về nguyên byte. Đọc rồi ghi lại JSON bằng JavaScript đổi `1.0` thành `1`, server sẽ báo sai `checksum_sha256`.
- Khôi phục ghi đè bản ghi có trong bản sao lưu, không xóa bản ghi thêm sau đó.
- Server giới hạn tải lên 16 MB (`MAX_CONTENT_LENGTH_MB`), nên file sao lưu lớn hơn chỉ khôi phục được từ bản lưu trên server.
- Xác thực khuôn mặt Admin chỉ so khớp ảnh, chưa qua liveness.
- `tests/ui/server-contract.spec.js` đang hỏng từ trước đợt này (còn theo giao diện cũ), nên không dùng làm bằng chứng cho 50 operation.

## 0b. Cập nhật 02/01/2027: điểm danh QR

Đối chiếu với `main` của Nhóm 1, commit `f1dd578`. Thêm 5 operation vào `openapi.yml`: ba API `/attendance/qr/sessions*` cho giảng viên, `/student/me/qr-scan` và `/student/me/qr-checkin` cho sinh viên. Tài khoản sinh viên đăng nhập web chỉ thấy màn điểm danh QR. Cơ chế: [docs/diem-danh-qr.md](docs/diem-danh-qr.md).

## 1. Kết quả

- Có **38 operation dành cho Web**: một operation là một cặp HTTP method + URL, không phải một màn hình.
- Frontend đã có vị trí thực hiện cho **38/38 operation**. Bài kiểm tra trình duyệt thao tác qua UI đã gọi đủ cả 38, bao gồm refresh token.
- Không phát hiện lời gọi tới endpoint nghiệp vụ do frontend tự đặt trong luồng kiểm tra này.
- **3 operation `/sync/*`** được tách khỏi phạm vi Web theo phần mô tả API dành cho Android.
- Đã bổ sung các khả năng thiếu và sửa request bị lẫn trường của backend cũ. Các response có schema được kiểm tra kiểu dữ liệu và trường bắt buộc.
- Bài kiểm tra hợp đồng **38/38 operation dùng fixture**, không phải request tới backend. Smoke test trực tiếp một phần luồng trên API thật ngày 02/12 được ghi trong [báo cáo Issue #9](BAO-CAO-KIEM-THU-ISSUE-9/BAO-CAO.md); chưa kiểm thử live toàn bộ 38 operation. Endpoint ghi `planned` vẫn phụ thuộc nhóm 1 triển khai.
- Tính theo định nghĩa đầu của mỗi operation Web: **6 implemented, 28 planned, 4 không ghi x-status**. Đây là nhãn trong file, không phải kết quả kiểm tra server đang triển khai thực tế.

**38/38 operation không đồng nghĩa đầy đủ chức năng Android.** Còn thiếu ở chế độ server: đối sánh danh tính/chống trùng mặt, sửa/xóa và ảnh Admin, cập nhật hồ sơ, bootstrap đầu tiên, kiosk mã/mật khẩu và backup tương đương Android. UI không tự tạo các quy tắc cảnh báo vắng hoặc công cụ sinh dữ liệu MockCheckin trên server. Thống kê cá nhân, xuất toàn bộ kết quả phân trang, chọn tất cả và CSV người nhận đã được bổ sung phía FE. Chi tiết bằng chứng và phân loại ở [DOI-CHIEU-ANDROID-WEB.md](DOI-CHIEU-ANDROID-WEB.md).

Không thể gọi toàn bộ YAML là một hợp đồng đã thống nhất hoàn toàn: file có path trùng và các định nghĩa khác nhau. Các điểm này được liệt kê ở mục 5; giữ nguyên file nhóm 1 gửi.

## 2. Các phần thiếu / chưa khớp đã sửa

| Trước đợt kiểm tra | Sau khi sửa |
|---|---|
| Chỉ có lịch sử theo ngày qua `/attendance` | Thêm tab Lịch sử dùng `/checkins`, lọc môn hoặc tất cả môn được phép, mã sinh viên, từ/đến ngày, sort và phân trang. |
| Các query theo YAML không đồng nhất với source Nhóm 1 | Giữ `instructor_id`, sort, `q`, limit/offset cho danh sách môn; bỏ query `status` vì route hiện không đọc. Bỏ sort danh sách ghi danh vì route chỉ đọc `q`, limit/offset. |
| Form môn chưa có `subject_status` | Chọn một trong ba giá trị server Nhóm 1 đang dùng: ASSIGNED, UNASSIGNED, ACTIVE (BUG-SUB-025). API chưa quy định enum; khi Nhóm 1 chốt danh sách thì sửa `SUBJECT_STATUSES` trong `src/server/validation.js`. |
| Form tạo Admin phải tương thích hai hợp đồng khác nhau | Profile mặc định `legacy-source` theo route Nhóm 1: yêu cầu `admin_code` và `confirm_password`, cố định vai trò `ADMIN`; profile `openapi` mới theo YAML, cho chọn vai trò và không gửi trường xác nhận. |
| ADMIN bị chặn toàn bộ trang tài khoản | Cho phép xem danh sách/chi tiết tài khoản của chính mình theo quyền API; không có nút tạo/nhập quản trị viên. Backend vẫn phải thực thi RBAC. |
| Đăng nhập chỉ nhập email | Chấp nhận email hoặc mã tài khoản; gửi `email` hoặc `username` tương ứng. |
| Reset/đổi mật khẩu khác tên trường giữa source và YAML | Profile mặc định `legacy-source` gửi `token`/`old_password` cùng `confirm_password` theo route Nhóm 1; profile `openapi` gửi `reset_token`/`current_password` theo YAML. |
| Form sửa sinh viên gửi khả năng đổi mật khẩu chưa có trong operation PUT | Không gửi `checkin_password` khi sửa. Hỗ trợ `photo_path` trong phần ảnh tham chiếu nâng cao; upload ảnh mới vẫn dùng endpoint ảnh. |
| CSV chưa có trường form `subject_id` | Cho nhập môn ghi danh khi gửi CSV sinh viên; có thể mở nhập từ chi tiết môn. Mẫu CSV bao gồm các cột tùy chọn mô tả trong API. |
| Trạng thái ghi danh bị cố định | Có thể gửi `enrollment_status` khi ghi danh, mặc định `Enrolled`. Không giả lập một API cập nhật ghi danh chưa được mô tả. |
| Gửi báo cáo bắt buộc cả hai ngày | Cho phép bỏ trống theo schema, chỉ gửi ngày đã nhập; vẫn từ chối khoảng ngày đảo ngược khi có cả hai. |
| Upload PNG luôn mang tên `.jpg` | Tên file theo đúng MIME JPEG/PNG; GET ảnh kiểm tra MIME trước khi hiển thị. |
| Điểm danh gửi metadata ngoài phần chung của hai định nghĩa; đòi response có ID dù schema không bắt | Payload giữ sinh viên/môn/ngày/giờ/UUID; xác nhận response đúng sinh viên/môn. Không đòi trường tùy chọn phải luôn có. |
| FE tự chặn ngày tương lai trong chế độ server dù YAML chưa có quy tắc này | Bỏ quy tắc riêng đó; gửi ngày hợp lệ về server để backend quyết định chính sách nghiệp vụ. |

### Bổ sung luồng FE ngày 17/11/2026

| Luồng | Cách dùng hợp đồng hiện có |
|---|---|
| Lượt đã điểm danh trên danh sách lớp | Đọc `GET /attendance` theo môn/ngày qua `limit=100` và `offset`, không chỉ lấy trang đầu. Sau ghi nhận đọc lại; lỗi tải không giả thành danh sách chưa ai điểm danh. |
| Xuất toàn bộ báo cáo | Đọc đủ trang `/attendance` hoặc `/checkins`, giữ bộ lọc và sort. Từ chối file khi trang lỗi, tổng thay đổi hoặc trả lặp ID; cho phép hủy. Đây không phải snapshot giao dịch của server. |
| Thống kê từng sinh viên | Dialog đọc `/checkins` với mã SV/môn/khoảng ngày và `/subjects/{subject_id}/attendance-summary`. Tỷ lệ là số server trả trong khoảng 0–1, UI đổi sang phần trăm. Không tự tính ngưỡng cảnh báo hoặc vắng từ lịch local. |
| Chọn người nhận email | Gọi PUT người nhận với `is_selected`; chọn tất cả chỉ cập nhật những dòng thay đổi. Khi lỗi một phần, tải lại dữ liệu server và hiển thị số đã xử lý. |
| Nhập CSV người nhận | CSV tối đa 1 MB/500 dòng, kiểm tra toàn file trước khi gửi. Chỉ lấy `email_address`, `recipient_name`, `is_selected`, xem trước và gọi POST từng email mới. Email đã có/trùng trong file được bỏ qua; 409 do trùng trên server cũng được ghi nhận. Lỗi mạng/5xx dừng nhập, giữ kết quả từng dòng để thử lại, không rollback hoặc báo tất cả thành công. |
| Quay về báo cáo từ email | Giữ môn, ngày, tab, khoảng ngày, mã sinh viên và sort trong đường dẫn nội bộ. Không thêm query vào request API ngoài đặc tả. |

Không bổ sung hoặc sửa endpoint, schema, model hoặc source backend trong đợt này. Các request mới đều dùng các operation đã có; `openapi.yml` vẫn giữ nguyên các điểm cần Nhóm 1 xác nhận.

## 3. Ma trận toàn bộ operation Web

**Frontend** bên dưới nghĩa là đã có luồng gọi và được chạm tới qua test UI; không có nghĩa endpoint planned đã hoạt động trên một server triển khai thật. Limit danh sách thông thường cố định 25 bản ghi/trang, offset qua nút phân trang; không cần một control cho mọi con số limit.

Với path trùng, công cụ giữ cả hai định nghĩa để kiểm tra. Cột mô tả chính dùng bản xuất hiện trước, có schema Web/Public và `x-status`; các khác biệt không được âm thầm bỏ qua.

| Method + endpoint | API mô tả | Tham số / trường gửi | Frontend |
|---|---|---|---|
| `GET /health` | implemented | Không có body/query riêng | Kết nối → Kiểm tra kết nối — [source](src/server/Auth.jsx) |
| `POST /auth/login` | implemented | `email`, `username`, `password` | Đăng nhập bằng email hoặc mã — [source](src/server/Session.jsx) |
| `POST /auth/face-verify` | implemented | Bearer `face_verify_token`, ảnh `image` | Đăng nhập giảng viên bước 2, sau khi đủ 3 bước — [source](src/server/face-login.js) |
| `POST /auth/refresh` | implemented | `refresh_token` | Tự làm mới token sau 401 — [source](src/server/client.js) |
| `GET /auth/me` | implemented | Không có body/query riêng | Khôi phục phiên — [source](src/server/Session.jsx) |
| `POST /auth/logout` | planned | `refresh_token` | Đăng xuất — [source](src/server/Session.jsx) |
| `POST /auth/forgot-password` | planned | `email` | Yêu cầu mã qua email — [source](src/server/Auth.jsx) |
| `POST /auth/reset-password` | planned | `email`, `reset_token`, `new_password` | Đặt lại mật khẩu — [source](src/server/Auth.jsx) |
| `POST /auth/change-password` | planned | `current_password`, `new_password` | Hồ sơ / lần đăng nhập đầu — [source](src/server/Operations.jsx) |
| `POST /auth/register` | planned | `email`, `password`, `full_name`, `admin_id`, `admin_code`, `phone`, `role` | Super Admin → tạo tài khoản, chọn vai trò — [source](src/server/Catalog.jsx) |
| `GET /students` | Có định nghĩa trùng | `limit`, `offset`, `q`, `sort` | Danh sách, tìm kiếm, sắp xếp, phân trang — [source](src/server/Catalog.jsx) |
| `POST /students` | Có định nghĩa trùng | `student_id`, `full_name`, `email`, `phone`, `class_name`, `subject_id` | Thêm sinh viên, có thể ghi danh ngay. Web không gửi `checkin_password`; đọc `invitation_status` để báo email tài khoản đã gửi được chưa — [source](src/server/Catalog.jsx) |
| `GET /students/{student_id}/photo` | planned | Không có body/query riêng | Tải ảnh qua Bearer token — [source](src/server/Catalog.jsx) |
| `POST /students/{student_id}/photo` | planned | `file` | Chụp/chọn và upload JPEG/PNG — [source](src/server/Catalog.jsx) |
| `GET /subjects` | planned | `limit`, `offset`, `q`, `sort`, `status`, `instructor_id` | Tìm, lọc `instructor_id`, sắp xếp, phân trang; không gửi `status` vì route Nhóm 1 hiện bỏ qua tham số này — [source](src/server/Catalog.jsx) |
| `POST /subjects` | planned | `subject_id`, `subject_name`, `time_slot`, `instructor_id`, `subject_status`, `semester_start_date`, `semester_end_date` | Tạo môn có trạng thái và thông tin học kỳ — [source](src/server/Catalog.jsx) |
| `GET /subjects/{subject_id}` | planned | Không có body/query riêng | Chi tiết môn — [source](src/server/Catalog.jsx) |
| `PUT /subjects/{subject_id}` | planned | `subject_name`, `time_slot`, `instructor_id`, `subject_status`, `semester_start_date`, `semester_end_date` | Sửa môn — [source](src/server/Catalog.jsx) |
| `DELETE /subjects/{subject_id}` | planned | Không có body/query riêng | Xóa mềm môn — [source](src/server/Catalog.jsx) |
| `GET /subjects/{subject_id}/students` | planned | `limit`, `offset`, `q`, `sort` | Danh sách ghi danh, tìm kiếm và phân trang; không gửi `sort` vì route Nhóm 1 hiện không xử lý — [source](src/server/Catalog.jsx) |
| `POST /subjects/{subject_id}/students` | planned | `student_id`, `enrollment_status` | Ghi danh, enrollment_status — [source](src/server/Catalog.jsx) |
| `DELETE /subjects/{subject_id}/students/{student_id}` | planned | Không có body/query riêng | Bỏ khỏi môn — [source](src/server/Catalog.jsx) |
| `GET /checkins` | planned | `subject_id`, `student_id`, `date_from`, `date_to`, `limit`, `offset`, `sort` | Lịch sử theo môn/mã SV/khoảng ngày/sort/phân trang — [source](src/server/Reports.jsx) |
| `DELETE /checkins/{checkin_id}` | planned | Không có body/query riêng | Xóa mềm lượt điểm danh — [source](src/server/Reports.jsx) |
| `POST /attendance` | Có định nghĩa trùng | `student_id`, `subject_id`, `checkin_date`, `checkin_time`, `uuid`, `device_id` | Điểm danh thủ công, UUID ổn định khi retry — [source](src/server/Attendance.jsx) |
| `GET /subjects/{subject_id}/attendance-summary` | planned | `date_from`, `date_to` | Tổng hợp theo khoảng ngày — [source](src/server/Reports.jsx) |
| `GET /admins` | planned | `limit`, `offset`, `q`, `sort`, `role` | Danh sách tài khoản; ADMIN chỉ xem chính mình theo API — [source](src/server/Catalog.jsx) |
| `GET /admins/{admin_id}` | planned | Không có body/query riêng | Chi tiết tài khoản theo quyền — [source](src/server/Catalog.jsx) |
| `GET /subjects/{subject_id}/email-recipients` | planned | Không có body/query riêng | Danh sách người nhận — [source](src/server/Operations.jsx) |
| `POST /subjects/{subject_id}/email-recipients` | planned | `email_address`, `recipient_name`, `is_selected` | Thêm người nhận — [source](src/server/Operations.jsx) |
| `PUT /subjects/{subject_id}/email-recipients/{email_id}` | planned | `email_address`, `recipient_name`, `is_selected` | Sửa người nhận, is_selected — [source](src/server/Operations.jsx) |
| `DELETE /subjects/{subject_id}/email-recipients/{email_id}` | planned | Không có body/query riêng | Xóa người nhận — [source](src/server/Operations.jsx) |
| `POST /subjects/{subject_id}/send-report` | planned | `date_from`, `date_to` | Gửi với khoảng ngày tùy chọn, chờ job — [source](src/server/Operations.jsx) |
| `POST /import/csv` | implemented | `file`, `type`, `subject_id` | Ba loại CSV, subject_id tùy chọn, xem trước và gửi — [source](src/server/Jobs.jsx) |
| `GET /jobs/{id}` | implemented | Không có body/query riêng | Polling/tra cứu trạng thái tác vụ — [source](src/server/Jobs.jsx) |
| `GET /students/{id}` | Không ghi x-status | Không có body/query riêng | Chi tiết sinh viên — [source](src/server/Catalog.jsx) |
| `PUT /students/{id}` | Không ghi x-status | `full_name`, `email`, `phone`, `photo_path` | Sửa sinh viên; ảnh qua endpoint ảnh — [source](src/server/Catalog.jsx) |
| `DELETE /students/{id}` | Không ghi x-status | Không có body/query riêng | Xóa mềm hồ sơ — [source](src/server/Catalog.jsx) |
| `GET /attendance` | Không ghi x-status | `subject_id`, `date`, `limit`, `offset` | Lượt điểm danh theo môn/ngày — [source](src/server/Reports.jsx) |

## 4. Có chức năng nào thừa không?

Trong chế độ Server không thêm API đăng nhập sinh viên, API đối sánh khuôn mặt, API liveness, API sao lưu/khôi phục hoặc API sửa/xóa Admin khi YAML chưa mô tả chúng.

| Phần ngoài operation server | Cách xử lý |
|---|---|
| Camera, MediaPipe phát hiện mặt và ảnh xem trước | Là xử lý trên trình duyệt. Không gửi `liveness: true`, ảnh hoặc kết quả nhận diện tự tạo vào `/attendance`. Ảnh hồ sơ sinh viên gửi đúng endpoint `/photo` khi người dùng chọn lưu. |
| Xuất CSV trang báo cáo | Là chuyển các hàng server đã trả thành file tải xuống tại trình duyệt; không tạo endpoint export không có trong YAML. Nhãn ghi đúng chỉ trang đang xem. |
| Bộ giao diện, điều hướng, xác nhận xóa, thông báo / thử lại | Thành phần UX phục vụ các operation có thật, không phải nghiệp vụ backend mới. |
| Khởi tạo Super Admin, backup JSON, mống mắt, đối sánh danh tính giả lập, các luồng Android chờ API | Chưa khả dụng trên Web (chế độ Demo đã gỡ). Không tính vào số chức năng server đã tích hợp. Liveness thật qua dịch vụ nhóm 4 được kiểm tra riêng. |
| UUID/seq/updated_at/deleted_at, vector và đường dẫn nội bộ Android | Metadata / dữ liệu hệ thống; không biến mỗi trường thành một form chỉnh sửa. Không dùng `/sync` để lách API Web còn thiếu. |

Ba operation không dùng trên Web là `POST /sync/push`, `GET /sync/pull`, `GET /sync/status`. Đây là loại trừ đúng phạm vi, không phải thiếu chức năng.

## 5. Phần nhóm 1 cần chốt

### 5.1. Hai path bị khai báo trùng

**`/students`:** một định nghĩa dùng `StudentPublic`/`StudentCreate`, có `checkin_password` khi thêm; định nghĩa sau dùng `StudentRecord` và không nêu trường mật khẩu trong request thêm. Cách mô tả sort cũng khác. `StudentRecord` còn chứa dữ liệu không phù hợp để trả cho Web, trong khi mô tả Public yêu cầu bỏ chúng.

**`/attendance`:** định nghĩa trước bắt `uuid`, cho bỏ ngày/giờ, có `device_id`; định nghĩa sau bắt ngày/giờ, không bắt UUID và có `status`. Response trước có schema bản ghi trực tiếp, phần sau chỉ có mô tả.

Frontend hiện gửi **phần chung** cho lượt điểm danh: `student_id`, `subject_id`, `checkin_date`, `checkin_time`, `uuid`. Với sinh viên, mặc định ưu tiên bản Web/Public khi thêm. Unit test chứng minh `checkin_password` hợp lệ ở định nghĩa đầu nhưng không thuộc danh sách field của định nghĩa sau, nên không khẳng định hai bản là tương đương.

Nhóm 1 cần gộp mỗi URL thành một path, mỗi method một operation. Không sửa file gốc chỉ để công cụ im cảnh báo.

### 5.2. YAML và source backend

| Nội dung | Theo `server/app/routes.py` Nhóm 1 (main, commit `e85ed7a`) | Theo `docs/openapi.yml` Nhóm 1 |
|---|---|---|
| Đổi mật khẩu | `old_password`, `new_password`, `confirm_password` | `current_password`, `new_password` |
| Reset mật khẩu | `email`, `token`, `new_password`, `confirm_password` | `email`, `reset_token`, `new_password` |
| Tạo tài khoản | Bắt `email`, `password`, `confirm_password`, `full_name`, `admin_code`; luôn tạo ADMIN, tự sinh `admin_id` | Bắt `email`, `password`, `full_name`; `admin_code` tùy chọn, nhận role `ADMIN`/`SUPER_ADMIN` |
| Sort giảm dần | Dạng `field:desc` | Dạng `-field` theo mô tả chung |
| Lọc danh sách môn | `list_subjects` đọc `q`, `sort`, `instructor_id`; không đọc `status` | `GET /subjects` có query `status` và `instructor_id` |
| Danh sách ghi danh | `get_subject_students` đọc `limit`, `offset`, `q`; không đọc `sort` | Dùng tham số chung gồm cả `sort` |
| Response tạo tài khoản | `{message, admin: {...}}` | Mô tả response trực tiếp là `AdminPublic` |

Mặc định Web hiện theo `server/app/routes.py` của Nhóm 1:

```dotenv
VITE_API_PROFILE=legacy-source
```

Chỉ bật profile YAML khi cần kiểm thử hợp đồng OpenAPI của Web, bằng cách đổi `.env.local` rồi khởi động lại Vite:

```dotenv
VITE_API_PROFILE=openapi
```

Profile source đổi tên trường auth, giới hạn tạo tài khoản ADMIN và chuyển cú pháp sort theo source. Với query route không hỗ trợ, Web không gửi chúng. **Profile không thể làm xuất hiện endpoint hoặc tính năng lọc mà backend chưa triển khai**, cũng không thay route thiếu bằng dữ liệu giả. Lớp ánh xạ nằm trong `src/server/contract.js`.

### 5.3. Các phần chưa có API

Đối sánh ảnh điểm danh, mống mắt, backup/restore, cập nhật hồ sơ và sửa/xóa/ảnh Admin vẫn chưa có operation Web trong file. Liveness nhóm 4 đã được nối riêng qua dịch vụ MiniVision và luồng chủ động trên Web; nhóm 1 chưa mô tả cách ràng buộc kết quả đó vào danh tính/lượt điểm danh. Vì vậy không gọi liveness REAL là đã xác thực đúng sinh viên. Xem [LIVENESS.md](LIVENESS.md).

### 5.4. Đối chiếu trực tiếp repo Nhóm 1 ngày 02/12/2026

Đã kiểm tra repo `trungkhanh253/Project_HKDN`, nhánh `main`, commit `e85ed7a7c63c8af71c458362f7786e25edaa7f17`. Đây là snapshot làm căn cứ dưới đây; không sửa source backend Nhóm 1.

| Endpoint / hành vi | `routes.py` | `docs/openapi.yml` | Xử lý ở Web |
|---|---|---|---|
| `POST /auth/register` | Bắt `confirm_password` và `admin_code`; luôn tạo `ADMIN`; trả `{message, admin}` | Không khai báo trường xác nhận; `admin_code` tùy chọn; cho phép gửi cả hai role; mô tả response là `AdminPublic` | Mặc định `legacy-source` đã gửi đúng payload route: `confirm_password`, `admin_code`, role `ADMIN`. Web không đổi profile mặc định. |
| `POST /auth/reset-password` | Bắt `email`, `token`, `new_password`, `confirm_password` | Bắt `email`, `reset_token`, `new_password` | `resetBody` mặc định gửi theo `routes.py`; profile `openapi` vẫn giữ đúng YAML. |
| `POST /auth/change-password` | Bắt `old_password`, `new_password`, `confirm_password` | Bắt `current_password`, `new_password` | `changePasswordBody` mặc định gửi theo `routes.py`; xác nhận mật khẩu được gửi vì route yêu cầu. |
| `GET /subjects` | Đọc `limit`, `offset`, `q`, `sort`, `instructor_id`; `sort` dùng `field:desc` | Có thêm query `status`; mô tả sort theo cú pháp `-field` | Bỏ bộ lọc `status` không được source xử lý; giữ sort và lọc giảng viên theo source profile. |
| `GET /subjects/{subject_id}/students` | Đọc `limit`, `offset`, `q`; không đọc `sort` | Dùng tham số chung có cả `sort` | Bỏ UI sort và query `sort`; giữ tìm kiếm/phân trang. |
| `POST /subjects/{subject_id}/students` | Đọc `student_id`, tùy chọn `enrollment_status` mặc định `Enrolled` | Schema `EnrollmentCreate` có các trường tương ứng | Web gửi đúng endpoint và payload. |
| `GET /subjects/{subject_id}` và `GET /admins/{admin_id}` | Handler hiện không gắn `@require_auth` | Khai báo security Bearer | Web tiếp tục yêu cầu phiên đăng nhập; cần Nhóm 1 chốt/sửa phân quyền ở backend. |

Các endpoint đăng nhập, refresh, logout, tạo/sửa/xóa môn và bỏ ghi danh có đường dẫn khớp. Route đăng nhập nhận `email`, `username` hoặc `admin_id`; giá trị `username` cũng được so với `admin_code`. Web gửi `email` cho địa chỉ email, nếu không thì gửi `username`. Logout gửi Access Token qua Bearer và Refresh Token trong JSON; refresh gửi `refresh_token` trong JSON, cả hai đều được source nhận.

## 6. Bằng chứng kiểm tra

- `scripts/openapi-contract.mjs` đọc trực tiếp YAML, giữ nguyên các biến thể path trùng và dùng AJV để kiểm tra schema.
- `src/api-contract.test.js` kiểm tra mapper, trường thừa/thiếu, endpoint ngoài đặc tả, enum/type, phản hồi thiếu và các mâu thuẫn thật giữa hai định nghĩa.
- `tests/ui/server-fixture.js` kiểm tra request sinh từ UI với schema/query; response mẫu thành công có schema cũng được kiểm tra. Trường hợp không có schema được ghi nhận, không tự suy ra schema từ fixture.
- `tests/ui/server-contract.spec.js` đi qua đủ **38/38** operation bằng thao tác giao diện, gồm đăng nhập bằng mã, refresh, quyền tạo Admin, CRUD/ghi danh, ảnh, lịch sử/tổng hợp, email, ba loại CSV và đăng xuất. Kết quả đính kèm `api-coverage.json` có `missing: []`, `violations: []`.
- Kiểm tra lại ngày 16/11/2026: **54/54 kiểm thử Node**, **16/16 bài `server.spec.js` và `server-contract.spec.js` trên Chrome desktop/mobile** đạt. Bài contract phát sinh đủ 38 operation. Những kết quả WebKit của đợt trước không được tính là lần kiểm tra lại này.
- Đã xem ảnh form tài khoản và tab lịch sử ở 390 px. WebKit là mô phỏng, không phải xác nhận Safari trên iPhone thật.

Smoke test trực tiếp ngày 02/12/2026: health/login, đăng ký Admin, CRUD môn và ghi danh/bỏ ghi danh đã chạy qua Web tới API Docker ở `127.0.0.1:5000`. Đây là tập luồng chọn lọc, không thay thế regression 38 operation; tài khoản test được giữ lại theo xác nhận, môn và sinh viên test đã xóa mềm. Chi tiết và ảnh trong [báo cáo Issue #9](BAO-CAO-KIEM-THU-ISSUE-9/BAO-CAO.md).

Kiểm thử 38/38 xác nhận cấu trúc và luồng frontend theo fixture; live smoke chỉ xác nhận các thao tác được liệt kê trong báo cáo, chưa kiểm tra Redis, email, toàn bộ DB behavior hoặc tất cả operation. Phân quyền thực tế vẫn do backend thực thi, không chỉ dựa vào việc ẩn nút trên UI.

## 7. Chạy lại khi API thay đổi

```powershell
npm.cmd run audit:api
npm.cmd test
npm.cmd run test:ui -- tests/ui/server-contract.spec.js
npm.cmd run test:webkit -- tests/ui/server-contract.spec.js
```

`audit:api` kiểm tra ma trận tĩnh; bài Playwright kiểm tra request thực sự phát sinh từ UI với backend giả lập. Khi thêm operation vào YAML, ma trận thiếu sẽ làm kiểm thử báo lỗi. Khi nhóm 1 sửa path trùng, cập nhật phần kiểm tra xung đột và chốt schema mới trước khi sửa fixture.

Bản trước thay đổi: `../iris-aegis-backups/truoc-doi-chieu-api-20261115/`. Ảnh và kết quả kiểm thử: `../iris-aegis-backups/doi-chieu-api-20261115/`.
