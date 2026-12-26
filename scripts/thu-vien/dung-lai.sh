#!/bin/sh
# Dựng lại toàn bộ dữ liệu: sh scripts/thu-vien/dung-lai.sh <thư mục làm việc>. Đặt NGAY=yyyy-mm-dd là ngày cập nhật.
set -e
cd "$(dirname "$0")/../.."
python3 -I scripts/thu-vien/dung.py "$1" .
python3 -I scripts/thu-vien/ten-dieu.py
python3 -I scripts/thu-vien/goi-y.py
