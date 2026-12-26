#!/usr/bin/env python3
"""Tách tên điều bị dính vào nội dung (bản Word gõ tên điều và khoản 1 chung một đoạn, hoặc tên điều quá dài).

Chạy sau dung.py: python3 -I scripts/thu-vien/ten-dieu.py [--xem]. Chỉ chuyển chữ từ đoạn đầu sang tên điều, không thêm bớt chữ nào."""
import json, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + '/assets/data/thu-vien/'
# Điều không chia khoản: ghi tay chỗ tên điều kết thúc.
TAY = {
    'bldan-su': {'80': 'Quốc tịch của pháp nhân', '81': 'Tài sản của pháp nhân', '85': 'Đại diện của pháp nhân', '380': 'Chấm dứt nghĩa vụ do hòa nhập bên có nghĩa vụ và bên có quyền',
                 '381': 'Chấm dứt nghĩa vụ do hết thời hiệu miễn trừ nghĩa vụ', '382': 'Chấm dứt nghĩa vụ khi bên có quyền là cá nhân chết hoặc pháp nhân chấm dứt tồn tại',
                 '383': 'Chấm dứt nghĩa vụ khi vật đặc định không còn', '384': 'Chấm dứt nghĩa vụ trong trường hợp phá sản', '385': 'Khái niệm hợp đồng', '624': 'Di chúc',
                 '627': 'Hình thức của di chúc', '689': 'Hiệu lực thi hành', '350': 'Chấm dứt cầm giữ', '379': 'Những trường hợp không được bù trừ nghĩa vụ', '626': 'Quyền của người lập di chúc',
                 '628': 'Di chúc bằng văn bản', '658': 'Thứ tự ưu tiên thanh toán'},
    'xlvphc-2026': {'103': 'Các biện pháp ngăn chặn và bảo đảm xử lý vi phạm hành chính'}, 'bvmt': {'97': 'Hệ thống quy chuẩn kỹ thuật môi trường'},
    'canh-tranh': {'27': 'Hành vi lạm dụng vị trí thống lĩnh thị trường, lạm dụng vị trí độc quyền bị cấm'},
    'kiem-toan-nn': {'9': 'Chức năng của Kiểm toán nhà nước', '73': 'Quy định chi tiết'}, 'nd-lam-nghiep': {'1': 'Phạm vi điều chỉnh', '2': 'Đối tượng áp dụng'}, 'tre-em': {'105': 'Xử lý vi phạm'}, 'ho-tich-2014': {'68': 'Trách nhiệm của Bộ Công an'},
}
# Đoạn đầu trọn vẹn là tên điều (nội dung sau đó không chia khoản).
TRON = {('xp-moi-truong-2022', '75'), ('xp-moi-truong', '84'), ('dat-dai-2024', '138'), ('dat-dai-2024', '228'), ('dat-dai-2024', '250'), ('ma-tuy', '22'), ('nd-96-2016', '45'), ('nd-163-2025', '118'), ('nd-170-2026', '43')}
BO = {('nd-bvmt', '1'), ('nd-dat-dai', '14'), ('nd-347-2026', '39')}  # có chú thích sửa đổi ở đầu hoặc vốn không có tên
KHOAN = re.compile(r'^(?:[1a]\s*[.)]|⁽\d+⁾|Điều \d|“|")')

def tach(i, a):
    v = a['vb']
    if not v or (i, a['so']) in BO: return None
    t = TAY.get(i, {}).get(a['so'])
    if t: return (t, v[0][len(t):].strip()) if v[0].startswith(t) else None
    if (i, a['so']) in TRON: return v[0].strip(), None
    m = re.match(r'^([^\n]{4,400}?)\s+(1\.\s.*)$', v[0], re.S)
    # "…sau đây:" là câu dẫn của nội dung, không phải tên điều
    if m and not m[1].rstrip().endswith((':', '.', ';', ',')) and not re.search(r'\b(khoản|Điều|mục|số|Phụ lục)$', m[1]): return m[1].strip(), m[2]
    if len(v) > 1 and KHOAN.match(v[1]) and not v[0].rstrip().endswith((':', '.', ';')): return v[0].strip(), None
    return None

def main():
    ml = json.load(open(R + 'muc-luc.json', encoding='utf-8')); n, con = 0, []
    w = lambda f, o: open(R + f, 'w', encoding='utf-8').write(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
    for i, l in ml.items():
        if all(s[1].strip() for s in l): continue
        d = json.load(open(f'{R}{i}.json', encoding='utf-8')); D = {a['so']: a for a in d['articles']}; doi = 0
        for s in l:
            if s[1].strip(): continue
            a = D[s[0]]; r = tach(i, a)
            if not r: con.append((i, s[0], (a['vb'] or [''])[0][:160], (a['vb'][1:] or [''])[0][:50])); continue
            truoc = ' '.join(a['vb'])
            a['ten'] = s[1] = r[0]; a['vb'] = ([r[1]] if r[1] else []) + a['vb'][1:]; doi += 1
            assert re.sub(r'\s', '', a['ten'] + ' '.join(a['vb'])) == re.sub(r'\s', '', truoc), (i, s[0])
            if '--xem' in sys.argv: print(i, s[0], '|', a['ten'][-90:], '|', a['vb'][0][:40])
        n += doi
        if doi and '--xem' not in sys.argv: w(f'{i}.json', d)
    if '--xem' not in sys.argv: w('muc-luc.json', ml)
    print(n, 'điều đã tách tên;', len(con), 'còn lại:'); [print('  ', *x, sep=' | ') for x in con]

main()
