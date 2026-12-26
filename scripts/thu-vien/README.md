# Dữ liệu Thư viện pháp luật

Kết quả ở `assets/data/thu-vien/`: `danh-muc.json` (danh mục), `muc-luc.json` (tên điều), `goi-y.json` (gợi ý theo tội danh, chọn tay), `lien-quan.json` (điều BLHS → văn bản, tính tự động; màn hình chỉ dùng chỗ nêu đích danh điều luật) và mỗi văn bản một tệp `<mã>.json`.

Chỉ lấy nguyên văn văn bản nhà nước từ vanban.chinhphu.vn và Công báo (congbao.chinhphu.vn). Không lấy tóm tắt, bình luận hay chú giải của các trang tra cứu.

## Tệp

| Tệp | Việc |
|---|---|
| `danh-sach.tsv` | Danh sách văn bản: chuyên ngành, mã, số, ngày, điều BLHS 2015 liên quan |
| `ghi-de.json` | Thông tin nhập tay: tên, ngày hết hiệu lực, văn bản thay thế, lưu ý hiệu lực |
| `dung.py` | Dựng dữ liệu: `NGAY=2026-12-24 python3 -I dung.py <thư mục làm việc> <thư mục repo>` |
| `ten-dieu.py` | Tách tên điều bị dính vào nội dung; chạy sau `dung.py` |
| `goi-y.tsv` | Điều nên xem của từng tội danh, chọn tay: tội (nhiều tội cách nhau bằng dấu phẩy), việc (tq thẩm quyền, dh định hướng, cc chứng cứ, hc hành chính, bt bồi thường), văn bản, điều, câu trích nguyên văn, khi nào cần xem |
| `goi-y.py` | Kiểm từng dòng `goi-y.tsv` (có điều đó, câu trích khớp từng chữ, có điều kiện xem) rồi ghi `goi-y.json`; sai một dòng thì dừng |
| `dung-lai.sh` | Chạy lần lượt `dung.py`, `ten-dieu.py`, `goi-y.py`: `NGAY=2026-12-26 sh dung-lai.sh <thư mục làm việc>` |
| `noi-mau.py` | Nối 309 mẫu TT 128/2025/TT-BCA với điều luật ghi trong mẫu → `assets/data/mau-dieu.json`; chạy lại khi đổi gói mẫu |
| `noi-mau-tay.json` | Mẫu không ghi căn cứ: điều BLTTHS nối theo tên mẫu (màn hình ghi “phần mềm gợi ý”) |
| `quet/` | Xử lý 26 văn bản chỉ có bản quét |

Thư mục làm việc cần có `meta.json`, `them.json` và `tach/<mã>.json` (văn bản đã tách điều). Tệp tải về, ảnh trang và kết quả nhận dạng thô nặng 4 GB nên không lưu trong repo.

## Văn bản quét (`quet/`)

1. Nhận dạng hai lần: Tesseract và VietOCR; `fuse.py` ghép hai kết quả, chọn theo mô hình ngôn ngữ (`lm.py`) học từ các văn bản có bản Word.
2. `w4.py` tách điều, khoản; `ref.py` so với đoạn trùng ở văn bản có bản Word.
3. `sua-tay.json`, `sua-cuoi.json`: từng chỗ sửa tay sau khi xem lại ảnh trang gốc (mã, điều, sai, đúng). `suacuoi.py` áp các chỗ này; `chuong.py` là tên chương, mục chép từ ảnh.
4. `dl08.py`, `kh08.py`: riêng Nghị định 08/2015/NĐ-CP.
5. `suadau.py`: sửa phần căn cứ ban hành. `gom.py` chép kết quả sang `tach/`.

Văn bản quét có `"quet": 1` trong danh mục; màn hình đọc hiện lời nhắc đối chiếu bản gốc. Khi Công báo đăng bản Word, thay bằng bản Word và bỏ cờ này.

## Sửa một chữ sai

Sửa trong `assets/data/thu-vien/<mã>.json` và ghi thêm vào `quet/sua-cuoi.json` để lần dựng sau không mất.
