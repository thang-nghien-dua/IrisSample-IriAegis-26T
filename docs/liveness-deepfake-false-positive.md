# Báo cáo: Liveness báo deepfake trên khuôn mặt thật

## Kết luận

Thông báo trong ảnh không chứng minh người dùng đang dùng deepfake. Nó cho biết model phân tích **chuỗi video** đã trả `is_fake: true`; model có thể báo nhầm. Ảnh chụp màn hình chỉ cho thấy kết quả cuối, không có `fake_score` hay điểm từng cặp frame để biết kết quả vượt ngưỡng bao nhiêu.

## Luồng tạo ra thông báo

1. Web lưu tối đa 12 frame, cách nhau khoảng 150 ms, trong lúc người dùng chớp mắt và quay đầu. Xem [`deepfake-frames.js`](../src/liveness/deepfake-frames.js).
2. Khi lượt liveness hoàn tất, Web cắt vùng mặt rồi gửi chuỗi frame tới `POST /api/v1/ai/detect-deepfake` với `pair_gap=1`. Xem [`client.js`](../src/liveness/client.js).
3. Dịch vụ Nhóm 4 so sánh các frame liên tiếp bằng model 6 kênh (RGB và sai khác giữa frame), sau đó gộp điểm. Cấu hình đang dùng có ngưỡng `0.6353` để trả `is_fake: true`; ngưỡng `0.4574` chỉ đánh dấu nghi ngờ.
4. Web hiện chỉ ghi đè kết quả thành `FAKE` khi MiniVision trả người thật (`passive.is_real`) **và** model deepfake trả `is_fake: true`. Đây là nhánh tạo đúng thông báo trong ảnh. Xem [`FullLivenessCamera.jsx`](../src/liveness/FullLivenessCamera.jsx).

Model chấm chuyển động qua nhiều frame, không chỉ chấm khuôn mặt tĩnh trong ảnh đang hiển thị. Một vài cặp frame có điểm cao có thể ảnh hưởng đáng kể đến điểm gộp vì thuật toán dành 60% trọng số cho nhóm 40% cặp có điểm cao nhất.

## Vì sao có thể báo nhầm

- Model là bộ phân loại, không phải bằng chứng tuyệt đối. Ánh sáng, nén video, nhòe khi quay đầu, tốc độ camera và sai khác giữa camera thật với dữ liệu huấn luyện có thể làm thay đổi điểm.
- Web đang cắt tất cả frame bằng một bounding box lấy ở cuối lượt. Nếu khuôn mặt dịch chuyển nhiều trong lúc quay đầu, các frame cũ có thể bị lệch hoặc cắt khác nhau; đây là yếu tố kỹ thuật đáng kiểm tra, chưa thể kết luận là nguyên nhân của lần chụp này.
- Tài liệu liveness hiện ghi nhận đã thử luồng với camera tổng hợp nhưng chưa đánh giá đầy đủ trên người thật/điện thoại thật. Model đã nạp thành công không đồng nghĩa với việc tỷ lệ báo nhầm đã được xác nhận.
- Giao diện thông thường không hiển thị điểm deepfake. Vì vậy không biết lần này điểm chỉ vừa vượt ngưỡng hay cao hơn nhiều.

## Điều đã xác nhận và điều còn thiếu

- Health của dịch vụ Nhóm 4 trả HTTP 200 và báo `deepfake_detector_loaded: true`; điều này xác nhận model đã nạp, không xác nhận độ chính xác của kết quả.
- Câu cảnh báo khớp với nhánh `passive.is_real && deepfake.is_fake` trong frontend.
- Chưa có phản hồi API của lần chụp này, gồm `fake_score`, `threshold`, `is_suspicious`, `num_pairs` và `pair_scores`; do đó chưa thể quy nguyên nhân cụ thể cho lần báo nhầm.

## Khuyến nghị

1. Thử lại trong tab đang hiển thị, dùng camera trực tiếp, ánh sáng đều, giữ mặt trong khung và quay đầu vừa phải; tắt virtual camera, bộ lọc hoặc hiệu ứng làm đẹp nếu có.
2. Nếu còn lặp lại, ghi nhận các trường điểm nêu trên từ response/log của dịch vụ cùng phiên bản model. Không lưu/chia sẻ video hoặc ảnh khuôn mặt nếu chưa có sự đồng ý.
3. Kiểm tra độ ổn định của crop theo từng frame và đánh giá model trên các lượt thật có sự đồng ý trước khi thay đổi ngưỡng.
4. Không hạ ngưỡng hoặc bỏ chặn deepfake chỉ dựa trên một ảnh chụp; việc đó có thể làm tăng lọt giả mạo.

Tham khảo thêm quy trình và giới hạn đã ghi trong [`LIVENESS.md`](../LIVENESS.md).
