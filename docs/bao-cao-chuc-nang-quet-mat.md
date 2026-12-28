# Báo cáo chức năng quét mặt và đăng nhập giảng viên

**Ngày ghi nhận:** 28/12/2026

**Phạm vi:** Web, liveness Nhóm 4, API/Face Service Nhóm 1 và cách khởi động hệ thống trên Windows.

## 1. Tóm tắt nghiệp vụ

Chức năng hiện hỗ trợ hai luồng cho tài khoản giảng viên (`ADMIN`):

1. **Chưa có khuôn mặt:** nhập tài khoản và mật khẩu đúng → thực hiện liveness → chọn gửi ảnh → Server Nhóm 1 kiểm tra và đăng ký khuôn mặt → server mới cấp access/refresh token để vào hệ thống.
2. **Đã có khuôn mặt:** có thể đăng nhập bằng mật khẩu; hoặc nhập email/mã tài khoản, chọn đăng nhập bằng khuôn mặt → liveness → xác minh khuôn mặt 1:1 → server cấp access/refresh token.

`SUPER_ADMIN` vẫn đăng nhập bằng mật khẩu và không đi qua luồng đăng ký/đăng nhập khuôn mặt dành cho giảng viên. Web không dùng luồng quét mặt này để đăng nhập sinh viên.

## 2. Thành phần và thay đổi

### Web và camera

- [`src/server/Auth.jsx`](../src/server/Auth.jsx): thêm nút **Đăng nhập bằng khuôn mặt**, màn hình enrollment/face-login, hiển thị tên tài khoản và các lỗi để thử lại hoặc quay về đăng nhập.
- [`src/server/Session.jsx`](../src/server/Session.jsx): thêm các thao tác bắt đầu face-login, hoàn tất đăng ký và xác minh khuôn mặt. Token tạm chỉ giữ trong state của trang đăng nhập; chỉ access/refresh token chính thức mới được ghi vào `sessionStorage`.
- [`src/server/client.js`](../src/server/client.js): bổ sung yêu cầu `requestWithToken` để gửi Bearer token tạm trực tiếp tới endpoint được phép, không tự refresh token đó thành access token.
- [`src/liveness/FullLivenessCamera.jsx`](../src/liveness/FullLivenessCamera.jsx): dùng camera và pipeline liveness chung cho đăng nhập, enrollment và các màn khác gọi `livenessRequired`. Ảnh preview được lật gương để người dùng xem; ảnh gửi server được giữ nguyên hướng camera.
- [`src/liveness/liveness-state-machine.js`](../src/liveness/liveness-state-machine.js), [`src/liveness/landmark-input.js`](../src/liveness/landmark-input.js), [`src/liveness/flash-challenge.js`](../src/liveness/flash-challenge.js): thực hiện theo dõi landmark, hiệu chuẩn mắt, chớp mắt/quay đầu và đo phản xạ màu trên Web.
- [`src/liveness/deepfake-frames.js`](../src/liveness/deepfake-frames.js) và [`src/liveness/client.js`](../src/liveness/client.js): lấy chuỗi frame, gọi các API liveness của Nhóm 4 và kiểm tra response.
- [`scripts/prepare-mediapipe-assets.mjs`](../scripts/prepare-mediapipe-assets.mjs), [`package.json`](../package.json), [`.gitignore`](../.gitignore): chép bốn file WASM từ dependency MediaPipe vào `public/mediapipe/wasm` trước `dev`/`build`; bỏ thư mục sinh tự động khỏi Git. Cách này tránh lỗi CORS khi trình duyệt tải WASM từ CDN. Đường dẫn CDN cũ trong camera được giữ lại dưới dạng comment theo yêu cầu trước đó.
- [`openapi.yml`](../openapi.yml) và [`DOI-CHIEU-API-SERVER.md`](../DOI-CHIEU-API-SERVER.md): ghi contract và đối chiếu endpoint đăng nhập khuôn mặt với API quản lý ảnh khuôn mặt.

### Server Nhóm 1

Các thay đổi backend hiện nằm trong clone riêng tại `.he-thong/nhom-1/server`, không nằm trong diff của repository Web:

- `server/app/routes.py`: bổ sung `/auth/face-login` và mở rộng `/auth/login` để phân biệt password login với luồng xác thực khuôn mặt.
- `server/app/admin_face_routes.py`: xác thực loại token theo endpoint, tái sử dụng xử lý đăng ký ảnh và thêm `/auth/face-enroll`; mở rộng `/auth/face-verify` để hoàn tất face-login.
- `server/app/auth.py`: thêm thời hạn cho token enrollment; token face-verify/face-login dùng tối đa 5 phút, token enrollment cũng 5 phút.
- `server/app/services/token_revocation_service.py`: giới hạn số lần yêu cầu bắt đầu face-login theo tài khoản và IP; lưu số lần xác minh sai và thu hồi token tạm bằng Redis.
- `server/app/services/admin_face_service.py` và `server/app/services/face_matching_service.py`: dùng Face Service để trích xuất embedding, kiểm tra trùng và đối sánh khuôn mặt.

**Trạng thái phát hành:** clone Nhóm 1 đang ở nhánh `main` và các thay đổi nêu trên còn chưa commit. `.he-thong/` bị gitignore trong repository Web; vì vậy những thay đổi backend này chỉ có ở máy hiện tại, chưa tự đi cùng khi clone/chia sẻ nhánh Web.

## 3. Liveness trên Web diễn ra như thế nào?

1. Người dùng tick đồng ý dùng ánh sáng nhiều màu và gửi ảnh để xác thực, sau đó bấm bắt đầu.
2. Web yêu cầu quyền camera, mở camera trước (mục tiêu 1280×720), kiểm tra trạng thái stream và tải FaceLandmarker. Ưu tiên GPU; nếu khởi tạo GPU thất bại thì thử CPU.
3. Bộ theo dõi yêu cầu đúng một khuôn mặt nằm trong vùng hướng dẫn, đủ sáng và ổn định. Mất mặt, có nhiều mặt, frame gián đoạn, video đứng hình hoặc chuyển động nhảy bất thường sẽ làm lượt bị đặt lại/từ chối.
4. Ba bước chủ động:
   - **Chớp mắt:** giữ đầu tương đối thẳng, mở mắt, nhắm cả hai mắt rồi mở lại.
   - **Quay đầu:** quay sang cả hai phía rồi trở lại nhìn thẳng.
   - **Phản xạ ánh sáng:** Web lấy challenge màu ngẫu nhiên từ Nhóm 4, hiển thị đúng thứ tự và đo thay đổi màu ở vùng mặt thay vì chỉ xét nền màn hình.
5. Trong lúc chớp mắt/quay đầu, Web lưu tối đa 12 frame cách nhau khoảng 150 ms. Sau các bước chủ động, ảnh/chuỗi frame được gửi tới dịch vụ Nhóm 4 để kiểm tra MiniVision, deepfake và, khi scanner đang hoạt động, vật thể trước camera.
6. Web chỉ cho nút **Sử dụng ảnh này** khi kết quả liveness là REAL. Deepfake `is_fake=true` cùng với MiniVision REAL sẽ bị từ chối; deepfake không có đủ cặp frame được xem là lỗi, không coi là đạt. Người dùng vẫn phải bấm nút để gửi ảnh sang quy trình đăng nhập/đăng ký.
7. Camera giải phóng stream, model và tác vụ đang chờ khi hủy, rời trang hoặc phiên bị gián đoạn. Ảnh gốc được tạo từ frame không lật gương; ảnh preview trên màn hình là bản crop/lật gương để xem.

Chi tiết các bước và giới hạn thuật toán Web/Nhóm 4 có trong [`LIVENESS.md`](../LIVENESS.md). Điều tra cảnh báo deepfake giả trên người thật được ghi riêng trong [`liveness-deepfake-false-positive.md`](./liveness-deepfake-false-positive.md).

## 4. Luồng A — giảng viên chưa có khuôn mặt

1. Web gửi `POST /api/v1/auth/login` với email/mã tài khoản, mật khẩu và `login_method: "password"`.
2. Nhóm 1 kiểm tra tài khoản, mật khẩu, trạng thái hoạt động và vai trò. Với `ADMIN` chưa có `face_embedding_512`, server **không** trả access/refresh token; server trả `face_enrollment_token` loại `face_enroll`, sống 5 phút.
3. Web giữ token enrollment trong state hiện tại, mở camera liveness và không tạo phiên đăng nhập chính thức.
4. Sau khi liveness đạt và người dùng bấm **Sử dụng ảnh này**, Web gửi frame gốc dạng multipart `image` tới `POST /api/v1/auth/face-enroll` kèm Bearer enrollment token.
5. Nhóm 1 chỉ chấp nhận đúng token `face_enroll`, đúng vai trò giảng viên còn hoạt động và tài khoản chưa có khuôn mặt.
6. Server kiểm tra file ảnh, gọi Face Service trích xuất vector, kiểm tra ảnh/chất lượng/số mặt, kiểm tra trùng và lưu ảnh/embedding. Khi mọi bước thành công, server ghi audit, thu hồi enrollment token rồi mới trả `access_token` và `refresh_token`.
7. Web xác nhận response hợp lệ, lưu hai token chính thức vào session và chuyển tới trang ứng dụng. Nếu server từ chối ảnh, Web giữ tài khoản ở bước quét để người dùng thử lại; không cấp session.

Nếu bước lưu dữ liệu đã commit nhưng Redis không sẵn sàng để thu hồi token, API có thể trả lỗi cấp phiên; khuôn mặt vẫn đã được lưu. Khi đó cần đăng nhập lại bằng mật khẩu để lấy phiên, không nên gửi lặp cùng token enrollment.

## 5. Luồng B — giảng viên đã có khuôn mặt

### B1. Đăng nhập bằng mật khẩu

1. Web gửi `/auth/login` với `login_method: "password"`.
2. Nhóm 1 xác nhận mật khẩu và thấy tài khoản đã có embedding.
3. Server cấp access/refresh token như đăng nhập password thông thường; không cần mở camera.

### B2. Đăng nhập bằng khuôn mặt

1. Người dùng nhập email hoặc mã tài khoản trước khi bấm **Đăng nhập bằng khuôn mặt**.
2. Web gọi `POST /api/v1/auth/face-login` với identifier. Nhóm 1 giới hạn số challenge theo tài khoản/IP; mặc định tối đa 5 yêu cầu trong 15 phút. Chỉ tài khoản `ADMIN` đang hoạt động và đã có embedding được nhận token; lỗi dùng thông báo chung để không tiết lộ trạng thái tài khoản.
3. Server trả `face_verify_token` loại `face_login`, có hiệu lực 5 phút; token này chưa phải phiên đăng nhập.
4. Web chạy liveness như mục 3, rồi gửi ảnh gốc dạng multipart tới `POST /api/v1/auth/face-verify` bằng Bearer token tạm.
5. Nhóm 1 kiểm tra token, tài khoản và ảnh; Face Service trích embedding theo model đã lưu, sau đó server thực hiện so khớp 1:1.
6. Nếu không khớp, server tăng bộ đếm Redis và trả số lần còn lại. Tối đa 5 lần sai trên cùng token; chạm giới hạn sẽ thu hồi token, người dùng phải bắt đầu lại.
7. Nếu khớp, server thu hồi token tạm, xóa bộ đếm, ghi audit và trả access/refresh token chính thức. Web lưu session rồi mở ứng dụng.

Backend vẫn hỗ trợ nhánh `login_method: "mfa"` cũ, nơi password đúng có thể trả token `face_verify`; UI hiện dùng password trực tiếp cho luồng đăng nhập bằng mật khẩu và `/auth/face-login` cho luồng không nhập mật khẩu.

## 6. Face Service: xử lý ảnh và dữ liệu lưu

- Web gọi dịch vụ liveness Nhóm 4 để đánh giá người thật; Web **không** trực tiếp gọi Face Service Nhóm 3. Face Service được gọi từ Server Nhóm 1.
- Trong enrollment, `AdminFaceService` gửi ảnh đến Face Service để lấy embedding R50 512 chiều và embedding phụ 192 chiều, kiểm tra model/chiều vector hợp lệ. Server không cho so sánh chéo model.
- Server kiểm tra hash SHA-256 của file ảnh và kiểm tra độ tương đồng embedding với khuôn mặt đã đăng ký cùng model để phát hiện trùng.
- Khi đăng ký thành công, server lưu ảnh gốc dưới thư mục quản trị (mặc định `uploads/admins`), đường dẫn và SHA-256 trong hồ sơ; embedding 192D/512D và tên model được lưu ở các trường khuôn mặt của Admin. Ảnh cũ chỉ được dọn sau khi bản mới commit thành công.
- Khi xác minh, server trích embedding bằng model tương ứng với hồ sơ đã lưu rồi so Cosine Similarity 1:1. Ngưỡng mặc định R50/MBF là 0.40 nhưng có thể bị cấu hình môi trường ghi đè; đây là ngưỡng đối sánh, không phải điểm liveness/deepfake.
- Các lỗi ảnh, không phát hiện mặt, nhiều mặt, chất lượng ảnh, timeout, model không khớp, Face Service không sẵn sàng và API key sai được phân loại thành mã lỗi riêng. Không dùng embedding giả khi Face Service thật bị lỗi.
- Backend ghi audit cho đăng ký/xác minh thành công và một số lần đăng nhập khuôn mặt thất bại; không nên ghi ảnh hoặc vector sinh trắc học vào log.

## 7. Cấu hình vận hành và lỗi Face Service đã sửa

[`scripts/windows/CHAY-HE-THONG.bat`](../scripts/windows/CHAY-HE-THONG.bat) dựng/chạy Face Service Nhóm 3, Liveness Nhóm 4 và Nhóm 1. Bản hiện tại:

- dùng cùng cấu hình API key cho Face Service và API Nhóm 1;
- kết nối container `nhom3-face` vào Docker network của Nhóm 1;
- cấu hình API gọi nội bộ `http://nhom3-face:8000` thay vì đi vòng qua cổng host;
- kiểm tra Face Service từ API trước khi tiếp tục migration/seed.

Thông báo **“Server không xác thực được với Face Service”** xuất hiện khi Face Service trả 401/403 do API key thiếu/sai; Nhóm 1 chuyển lỗi đó thành `FACE_SERVICE_AUTH_ERROR` (502). Trước khi sửa, container API chưa có cùng key với Face Service. Cấu hình mạng nội bộ cũng được chỉnh để API không phụ thuộc đường host port chỉ bind `127.0.0.1`.

File `.env` và source clone Nhóm 1 nằm trong `.he-thong/`, là dữ liệu cục bộ bị gitignore. Trước khi chạy `CHAY-HE-THONG.bat`, cần đặt biến môi trường `FACE_SERVICE_API_KEY` thành cùng một secret đã cấu hình cho Face Service. Script dừng với thông báo rõ ràng nếu biến chưa được đặt; không lưu secret trong repository.

Web được khởi động riêng bằng [`scripts/windows/CHAY-WEB.bat`](../scripts/windows/CHAY-WEB.bat), mặc định ở `http://127.0.0.1:5173/#/app`; API Nhóm 1 ở cổng 5000, Face Service ở 8001 trên host/8000 trong Docker, Liveness Nhóm 4 ở 8000 trên host.

## 8. Bảo mật và giới hạn cần hiểu

- Token enrollment/face-login là token tạm, giới hạn quyền và thời gian sống; không phải access token. Token thành công hoặc vượt số lần thử sẽ bị thu hồi qua Redis.
- **Giới hạn quan trọng:** ba bước liveness và kết quả MiniVision/deepfake được điều phối ở trình duyệt; request đăng ký/xác minh gửi ảnh tĩnh cuối cùng tới Nhóm 1. `submitFace` hiện không gửi kèm frame sequence, challenge token hay bằng chứng liveness có chữ ký để Nhóm 1 kiểm tra lại. Vì vậy server Nhóm 1 hiện xác minh ảnh/định danh, nhưng chưa tự chứng minh rằng liveness vừa diễn ra là cùng session với ảnh được gửi. Đây là giới hạn tích hợp, không nên mô tả là bảo đảm chống giả mạo hoàn toàn phía server.
- Cài WASM/model thành công và health 200 chỉ chứng minh các dịch vụ sẵn sàng, không chứng minh tỷ lệ chính xác trên mọi thiết bị/người dùng.
- Cảnh báo deepfake có thể là false positive; một ảnh chụp màn hình không đủ kết luận khuôn mặt là giả. Cần xem `fake_score`, `num_pairs` và đánh giá trên dữ liệu thật có đồng ý trước khi thay đổi ngưỡng.

## 9. Kiểm tra đã thực hiện và còn thiếu

- `npm run build` đã thành công ở lượt triển khai trước; trình duyệt đã khởi tạo FaceLandmarker bằng WASM cùng origin.
- Lần chạy hệ thống ngày 28/12: các cổng API, Face Service và Liveness trả HTTP 200; Face Service health từ bên trong container API trả `ok`; ứng dụng Web trả HTTP 200 tại cổng 5173.
- Endpoint embeddings có API key được thử bằng payload cố ý không phải ảnh và trả HTTP 400 thay vì 401/403. Đây là kiểm tra đường mạng/xác thực API key, **không** phải kiểm thử nhận diện khuôn mặt.
- Chưa xác minh trọn luồng enrollment và face-login bằng camera/người thật sau lần chạy hệ thống này; chưa chứng nhận trên iPhone/Safari thật. Các test fixture hoặc camera giả không thay thế đánh giá sinh trắc học thực tế.
- Source Nhóm 1 còn thay đổi chưa commit trong clone riêng; trước khi chia sẻ/bàn giao backend cần đưa thay đổi đó vào repository/nhánh được nhóm quản lý và chạy bộ test API tương ứng.
