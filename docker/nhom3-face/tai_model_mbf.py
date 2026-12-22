"""Tải model khuôn mặt MBF (w600k_mbf.onnx, 512 chiều) cho Face-service Nhóm 3.

Server Nhóm 1 xin vector bằng model "mbf", nhưng scripts/download_models.py của Nhóm 3
không tải file này. Thiếu nó, đăng ký khuôn mặt báo "cần model mbf 512" (BUG-STU-FACE-001).
CHAY-HE-THONG.bat chạy file này trong container Python, chỉ dùng thư viện chuẩn.

Dùng: python tai_model_mbf.py <thư mục models>
"""

import hashlib
import io
import sys
import urllib.request
import zipfile
from pathlib import Path

URL = "https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_s.zip"
MODEL = "w600k_mbf.onnx"
SHA256 = "9cc6e4a75f0e2bf0b1aed94578f144d15175f357bdc05e815e5c4a02b319eb4f"


def dung_ma_bam(data: bytes) -> bool:
    return hashlib.sha256(data).hexdigest() == SHA256


def main() -> None:
    dich = Path(sys.argv[1]) / MODEL
    if dich.exists() and dung_ma_bam(dich.read_bytes()):
        print(f"{MODEL} da co san.")
        return

    print(f"Dang tai {MODEL} (goi buffalo_s, khoang 122 MB)...", flush=True)
    with urllib.request.urlopen(URL, timeout=120) as phan_hoi:
        goi = phan_hoi.read()
    with zipfile.ZipFile(io.BytesIO(goi)) as z:
        data = z.read(MODEL)
    if not dung_ma_bam(data):
        sys.exit(f"{MODEL} tai ve bi hong (sai ma SHA-256). Chay lai file .bat.")

    # Ghi file tạm rồi đổi tên, để mất điện giữa chừng không để lại model hỏng.
    tam = dich.with_name(MODEL + ".tmp")
    tam.write_bytes(data)
    tam.replace(dich)
    print(f"Da luu {MODEL}.")


if __name__ == "__main__":
    main()
