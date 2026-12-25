#!/usr/bin/env python3
"""Nối 309 biểu mẫu TT 128/2025/TT-BCA với điều luật → assets/data/mau-dieu.json.

Đọc phần "Căn cứ …" và chú thích trong từng tệp Word của gói mẫu, lấy các điều của Bộ luật Tố tụng hình sự
và Luật Tư pháp người chưa thành niên mà mẫu tự ghi. Mẫu không tự ghi điều nào (biên bản, sổ, bìa) thì lấy ở TAY:
nối theo tên mẫu, đánh dấu để màn hình ghi rõ là phần mềm gợi ý.
Chạy: python3 -I scripts/thu-vien/noi-mau.py [--xem]"""
import collections, html, io, json, os, re, sys, unicodedata, zipfile
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TV = f'{R}/assets/data/thu-vien'
TT, CTN = 'bltths-2015', 'tu-phap-nctn'
rd = lambda i: {a['so'] for a in json.load(open(f'{TV}/{i}.json', encoding='utf-8'))['articles'] if not a.get('nhan')}
CO = {TT: rd(TT), CTN: rd(CTN)}
LAW = re.compile(r'(?P<tt>Bộ luật [Tt]ố tụng [Hh]ình sự|BLTTHS|Bộ [Ll]uật [Tt][Tt][Hh][Ss])|(?P<ctn>[Ll]uật [Tt]ư pháp người chưa thành niên)|(?P<kh>Bộ luật [Hh]ình sự|BLHS|Bộ luật|Luật|[Ll]uật|Thông tư|TTLT|Nghị định)')
NUM = re.compile(r'(?:[Đđ]iều|[Cc]ác điều)\s+(?:sau[^:]{0,20}:)?((?:(?:[Đđ]iều\s+)?\d+[a-zđ]?\b\s*(?:,|và|;|/|hoặc)?\s*)+)')

# Mẫu không tự ghi căn cứ: số mẫu → điều BLTTHS 2015 (đối chiếu tên điều).
TAY = json.load(open(f'{os.path.dirname(os.path.abspath(__file__))}/noi-mau-tay.json', encoding='utf-8'))

def can(t):
    out = {TT: [], CTN: []}
    for l in t.split('\n'):
        for m in NUM.finditer(l):
            q = LAW.search(l, m.end())
            k = TT if q and q['tt'] else CTN if q and q['ctn'] else None
            if not k: continue
            for n in re.findall(r'\d+[a-zđ]?', m[1]):
                if n in CO[k] and n not in out[k]: out[k].append(n)
    return out

def main():
    z = zipfile.ZipFile(f'{R}/assets/mau/mau-pack-TT128.zip'); J = json.loads(z.read('mau-pack.json'))
    mau, dieu, tay, thieu = {}, {TT: collections.defaultdict(list), CTN: collections.defaultdict(list)}, [], []
    for f in sorted(J['forms'], key=lambda f: (f['nhom'], f['stt'], f['so'])):
        d = zipfile.ZipFile(io.BytesIO(z.read(f"docx/{f['id']}.docx")))
        t = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'</w:p>', '\n', d.read('word/document.xml').decode())))
        t = unicodedata.normalize('NFC', t)  # một số mẫu gõ dấu tổ hợp: không chuẩn hóa thì sót điều
        c = can(t)
        if not c[TT] and not c[CTN]:
            c[TT] = TAY.get(f['so'], [])
            bad = [x for x in c[TT] if x not in CO[TT]]
            if bad: raise SystemExit(f"Mẫu {f['so']}: không có Điều {bad}")
            (tay if c[TT] else thieu).append(f['id'])
        mau[f['id']] = [f['so'], re.sub(r'\s+', ' ', f['ten']).strip(), f['nhom']]
        for k in c:
            for n in c[k]: dieu[k][n].append(f['id'])
    key = lambda n: (int(re.match(r'\d+', n)[0]), n)
    o = dict(tt=J['tt'], mau=mau, tay=tay, dieu={k: {n: v[n] for n in sorted(v, key=key)} for k, v in dieu.items()})
    s = json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    open(f'{R}/assets/data/mau-dieu.json', 'w', encoding='utf-8').write(s)
    print(len(mau), 'mẫu;', len(mau) - len(tay) - len(thieu), 'tự ghi căn cứ;', len(tay), 'nối tay;', len(thieu), 'không nối;', {k: len(v) for k, v in dieu.items()}, 'điều;', len(s.encode()) // 1024, 'KB')
    if '--xem' in sys.argv: print(' | '.join(f'{mau[i][0]}·{mau[i][1][:70]}' for i in thieu))

main()
