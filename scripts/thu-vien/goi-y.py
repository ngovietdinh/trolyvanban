#!/usr/bin/env python3
"""Gợi ý văn bản theo tội danh, chọn tay: goi-y.tsv → assets/data/thu-vien/goi-y.json.

Mỗi dòng: tội (số điều BLHS 2015, nhiều tội cách nhau dấu phẩy), việc, mã văn bản, số điều, câu trích nguyên văn, khi nào cần xem.
Câu trích phải nằm đúng trong điều đã nêu, nếu không thì dừng; khoản, điểm được suy ra từ chỗ có câu trích.
Chạy sau dung.py và ten-dieu.py:  python3 -I scripts/thu-vien/goi-y.py
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TV = os.path.join(HERE, '..', '..', 'assets', 'data', 'thu-vien')
LUAT = os.path.join(TV, '..', 'luat')
VIEC = ['tq', 'dh', 'cc', 'hc', 'bt']


def rd(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def vi_tri(vb, trich):
    """(khoản, điểm) chứa câu trích; None nếu không thấy."""
    k = d = ''
    for v in vb:
        m = re.match(r'(\d+[a-zđ]?)\.', v)
        if m:
            k, d = m[1], ''
        m = re.match(r'([a-zđ]{1,2})\)', v)
        if m:
            d = m[1]
        if trich in v:
            return k, d
    return None


def main():
    cat = {d['id']: d for d in rd(f'{TV}/danh-muc.json')['docs']}
    blhs = {a['so'] for a in rd(f'{LUAT}/blhs-2015.json')['articles']}
    docs, out, loi = {}, {}, []
    with open(f'{HERE}/goi-y.tsv', encoding='utf-8') as f:
        rows = [l.rstrip('\n').split('\t') for l in f if l.strip() and not l.startswith('#')]
    for n, r in enumerate(rows, 1):
        if len(r) != 6:
            loi.append(f'dòng {n}: thiếu cột'); continue
        toi, viec, i, so, trich, khi = r
        for t in toi.split(','):
            if t not in blhs: loi.append(f'{t}: không có trong BLHS 2015')
        if viec not in VIEC: loi.append(f'{toi} {i} {so}: việc "{viec}" không hợp lệ')
        if not khi: loi.append(f'{toi} {i} {so}: chưa ghi khi nào cần xem')
        if i not in cat: loi.append(f'{toi}: không có văn bản {i}'); continue
        if i not in docs:
            p = f'{TV}/{i}.json'
            docs[i] = rd(p if os.path.exists(p) else f'{LUAT}/{i}.json')['articles']
        a = next((x for x in docs[i] if x['so'] == so), None)
        if not a: loi.append(f'{toi}: {i} không có Điều {so}'); continue
        vt = vi_tri(a['vb'], trich) if trich else ('', '')
        if vt is None: loi.append(f'{toi}: {i} Điều {so} không có câu "{trich[:70]}"'); continue
        for t in toi.split(','):
            row = [viec, i, so, *vt, trich, khi]
            if any(x[:6] == row[:6] for x in out.get(t, [])): loi.append(f'{t}: trùng {i} Điều {so} "{trich[:50]}"')
            out.setdefault(t, []).append(row)
    if loi:
        sys.exit('\n'.join(loi))
    for l in out.values():
        l.sort(key=lambda x: VIEC.index(x[0]))
    with open(f'{TV}/goi-y.json', 'w', encoding='utf-8') as f:
        json.dump(dict(sorted(out.items(), key=lambda x: (int(re.match(r'\d+', x[0])[0]), x[0]))), f, ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'tội,', sum(map(len, out.values())), 'điều')


main()
