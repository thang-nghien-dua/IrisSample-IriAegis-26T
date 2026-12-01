# Kiểm thử báo cáo điểm danh

- **Người kiểm thử:** Võ Văn Kiệt
- **Ngày kiểm thử:** 01/12/2026
- **Môi trường:** Web chế độ Server; kết nối API phản hồi thành công.

## Kết quả kiểm thử

| Hạng mục | Kết quả | Ghi nhận |
|---|---|---|
| Báo cáo theo ngày | Đạt | Môn LTW05, ngày 01/12/2026 hiển thị 2 lượt điểm danh. |
| Xuất CSV trang đang xem | Đạt | CSV có 2 lượt, khớp mã sinh viên, môn, ngày và giờ trên web. |
| Xuất CSV toàn bộ | Đạt | CSV có 2 lượt, khớp dữ liệu báo cáo theo ngày. |
| Xóa lượt điểm danh | Đạt | Sau khi xóa, danh sách và CSV đã cập nhật trùng khớp. |
| Lịch sử và sắp xếp | Lỗi | Server báo `Tham số 'sort' hợp lệ: checkin_date, checkin_time, updated_at.` Cần đối chiếu giá trị `sort` web gửi với API Nhóm 1. |
| Tổng hợp học kỳ | Đạt | Môn HKDN05 trong khoảng đã chọn hiển thị 1 ngày có bản ghi, 1 lượt có mặt, 0 lượt vắng và tỷ lệ 100%. |
| Xuất CSV tổng hợp | Đạt | Số liệu trong CSV khớp với tổng hợp trên web. |
| Email báo cáo | Không kiểm thử | Theo xác nhận của nhóm trưởng, Nhóm 1 chưa có API gửi email. |

## Kiểm tra trên điện thoại

Đã mở web trên Chrome Android; dữ liệu báo cáo hiển thị trên điện thoại.

## Ảnh minh chứng

- `01-BaoCaoTheoNgay.png` — Báo cáo theo ngày.
- `02-LichSu.png` — Lỗi tham số sắp xếp trong Lịch sử.
- `03-TongHopHocKy.png` — Báo cáo tổng hợp học kỳ.
- `04-WebDienThoaiAndroid.jpg` — Giao diện web trên điện thoại Android.

## File CSV

- `diem-danh-LTW05-day-trang-1.csv` — CSV trang đang xem.
- `diem-danh-LTW05-day-toan-bo.csv` — CSV toàn bộ dữ liệu theo ngày.
- `diem-danh-LTW05-summary-trang-1.csv` — CSV tổng hợp học kỳ.
