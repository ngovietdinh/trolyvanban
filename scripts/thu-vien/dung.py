#!/usr/bin/env python3
# Dựng dữ liệu Thư viện pháp luật (assets/data/thu-vien) từ các văn bản đã tách điều (xem README.md cùng thư mục).
#   python3 -I dung.py <thư mục làm việc> <thư mục repo>
# Đầu vào: meta.json (danh mục vanban.chinhphu.vn), them.json (văn bản chỉ có trên Công báo), tach/<mã>.json (kết quả parse.py).
# Chỉ lấy nguyên văn văn bản nhà nước và chú thích hợp nhất; gợi ý theo tội danh tính tự động, không có nội dung biên soạn.
import json, re, os, sys, glob, math, collections, unicodedata

W, REPO = sys.argv[1], sys.argv[2]
OUT = os.path.join(REPO, 'assets/data/thu-vien')
HERE = os.path.join(REPO, 'scripts/thu-vien')
os.makedirs(OUT, exist_ok=True)
rd = lambda p: json.load(open(p, encoding='utf-8'))
M = rd(f'{W}/meta.json'); T = {e['id']: e for e in rd(f'{W}/them.json')}; GD = rd(f'{HERE}/ghi-de.json')
QUET = set(rd(f'{W}/quet.json'))  # văn bản nhận dạng từ bản quét
D = {os.path.basename(f)[:-5]: rd(f) for f in glob.glob(f'{W}/tach/*.json')}

LV = [('to-tung', 'Tố tụng, thi hành án hình sự', 'Điều tra, truy tố, xét xử, giam giữ, giám định, vật chứng, tương trợ tư pháp'),
      ('chuc-vu', 'Tham nhũng, lãng phí, chức vụ', 'Phòng, chống tham nhũng, thanh tra, tiết kiệm, bồi thường nhà nước'),
      ('tai-chinh', 'Tài chính, đầu tư, doanh nghiệp', 'Ngân sách, đấu thầu, đầu tư công, tài sản công, kế toán, phá sản'),
      ('thue', 'Thuế, hóa đơn', 'Quản lý thuế, hóa đơn, các luật thuế, phí và lệ phí'),
      ('ngan-hang', 'Ngân hàng, tiền tệ', 'Tổ chức tín dụng, rửa tiền, ngoại hối, vàng, thanh toán'),
      ('chung-khoan', 'Chứng khoán, tài sản mã hóa', 'Phát hành, giao dịch chứng khoán, trái phiếu, tài sản số'),
      ('bao-hiem', 'Bảo hiểm', 'Kinh doanh bảo hiểm, bảo hiểm xã hội, y tế, thất nghiệp'),
      ('hai-quan', 'Hải quan, thương mại', 'Xuất nhập khẩu, hàng giả, sở hữu trí tuệ, cạnh tranh, đa cấp'),
      ('moi-truong', 'Môi trường, tài nguyên', 'Chất thải, khoáng sản, rừng, thủy sản, nước, hóa chất, đê điều'),
      ('dat-dai', 'Đất đai, xây dựng, nhà ở', 'Đất đai, quy hoạch, xây dựng, bất động sản'),
      ('an-ninh-mang', 'An ninh mạng, dữ liệu', 'Dữ liệu cá nhân, viễn thông, giao dịch điện tử, bí mật nhà nước'),
      ('ma-tuy', 'Ma túy', 'Danh mục chất, cai nghiện, hoạt động hợp pháp'),
      ('giao-thong', 'Giao thông', 'Đường bộ, đường sắt, đường thủy, hàng hải, hàng không'),
      ('trat-tu', 'An ninh, trật tự, xã hội', 'Vũ khí, cháy nổ, cư trú, xuất nhập cảnh, lao động, gia đình, mua bán người'),
      ('hanh-chinh', 'Quản lý hành chính, quốc phòng', 'Con dấu, chứng thực, hộ tịch, bầu cử, tôn giáo, xuất bản, di sản, nghĩa vụ quân sự, biên giới'),
      ('y-te', 'Y tế, dược, an toàn thực phẩm', 'Khám chữa bệnh, thuốc, thực phẩm, hiến ghép mô tạng')]
ORD = {x[0]: i for i, x in enumerate(LV)}

nfc = lambda s: unicodedata.normalize('NFC', s or '').replace('\u00ad', '')
LOOK = str.maketrans('АВСЕНКМОРТХаеорсух', 'ABCEHKMOPTXaeopcyx')
def iso(s):
    if not s: return ''
    if re.fullmatch(r'\d{4}-\d\d-\d\d', s): return s
    d, m, y = re.split(r'[-/]', s); return f'{y}-{m.zfill(2)}-{d.zfill(2)}'
def dmy(s): return '/'.join(reversed(s.split('-'))) if s else ''
def cap(s): s = s.strip(); return s[:1].upper() + s[1:]
def lawcase(s):
    s = nfc(s).strip().rstrip('.')
    if s.isupper(): s = s[:1] + s[1:].lower()
    s = re.sub(r'^Bộ [Ll]uật\s+', 'Bộ luật ', s)
    m = re.match(r'^(Bộ luật|Luật)\s+(.*)$', s)
    return f'{m[1]} {cap(m[2])}' if m and not m[2].startswith('sửa đổi') else s

def goc(i, dau):
    """Văn bản hợp nhất → (loại + tên gốc, số gốc, ngày ký, ngày hiệu lực) đọc từ phần mở đầu."""
    J = re.sub(r'\s+', ' ', ' '.join(nfc(x) for x in dau))
    best = None
    for m in re.finditer(r'(Bộ luật|Luật|Pháp lệnh|Nghị định|Thông tư liên tịch|Thông tư)\s([^;.“”]{0,260}?)\s*(?:số\s*)?(\d+/\d{4}/[A-ZĐ][\w\-Đ&]*|\d+/\d{4}/PL-[\w]+)\s*,?\s*(?:ngày\s*(\d+)\s*tháng\s*(\d+)\s*năm\s*(\d{4}))?(.{0,500})', J):
        if 'hiệu lực' in m[7][:400]: best = m; break
    if not best: return None
    m = best; e = re.search(r'(?:có )?hiệu lực (?:thi hành )?(?:kể )?từ ngày\s*(\d+)\s*tháng\s*(\d+)\s*năm\s*(\d{4})', m[7])
    k = f'{m[6]}-{m[5].zfill(2)}-{m[4].zfill(2)}' if m[4] else ''
    return m[1], m[2].strip(), m[3], k, f'{e[3]}-{e[2].zfill(2)}-{e[1].zfill(2)}' if e else ''

LOAI = [('QH', 'luat'), ('UBTVQH', 'phap-lenh'), ('TTLT', 'ttlt'), ('NĐ', 'nghi-dinh'), ('NQ', 'nghi-quyet'), ('TT', 'thong-tu')]
def info(i, r):
    v = M.get(i); t = T.get(i); g = GD.get(i, {})
    dau = [x for x in r['dau']]
    if v:
        so, ky, tu, mo, hn = nfc(v['so']).translate(LOOK), iso(v['ngay']), iso(v['hieuLuc']), nfc(v['trich']).translate(LOOK), ''
        if 'VBHN' in so:
            hn = f"Văn bản hợp nhất {so} ngày {dmy(ky)}"; o = goc(i, dau)
            if o:
                so, ky, tu = o[2], o[3], o[4] or tu
                if o[0] in ('Luật', 'Bộ luật', 'Pháp lệnh') and re.search(r'/(QH|PL|UBTVQH)', so): mo = f'{o[0]} {o[1]}' if not mo.upper().startswith(o[0].upper()) else mo
            elif 'so' not in g: print('  ! không đọc được văn bản gốc', i, dau[:4])
    else:
        J = nfc(' '.join(dau)); n = re.search(r'(?:số|Số)\s*:\s*(\d+/\d{4}/[\w\-ĐÐ&]+)', J)
        so = (n[1] if n else re.search(r'_(\d+[-/]20\d\d[-/][^.]*)\.', t['ten'][0])[1].replace('-', '/', 2)).replace('Ð', 'Đ')
        ky, tu, mo = iso(t['ngay']), iso(t['hieuLuc']), cap(nfc(t['trich'])); hn = ''
        if not ky:
            m = re.search(r'ngày\s*(\d+)\s*tháng\s*(\d+)\s*năm\s*(\d{4})', J)
            tail = nfc(' '.join(r['cuoi'] + [x for a in r['dieu'][-2:] for x in a['vb']]))
            m = m or re.search(r'thông qua ngày\s*(\d+)\s*tháng\s*(\d+)\s*năm\s*(\d{4})', tail)
            if m: ky = f'{m[3]}-{m[2].zfill(2)}-{m[1].zfill(2)}'
        if not tu:
            for a in r['dieu'][::-1][:4]:
                m = re.search(r'(?:Nghị định|Luật|Nghị quyết|Thông tư)[^.]{0,20} có hiệu lực (?:thi hành )?(?:kể )?từ ngày\s*(\d+)\s*tháng\s*(\d+)\s*năm\s*(\d{4})', nfc(' '.join(a['vb'])))
                if m: tu = f'{m[3]}-{m[2].zfill(2)}-{m[1].zfill(2)}'; break
        if not mo:
            x = [nfc(l) for l in dau]; k = next((q for q, l in enumerate(x) if l.strip() in ('NGHỊ ĐỊNH', 'NGHỊ QUYẾT', 'LUẬT')), -1)
            e = next((q for q in range(k + 1, len(x)) if x[q].startswith('Căn cứ')), k + 1); mo = cap(' '.join(x[k + 1:e]))
    loai = next((b for a, b in LOAI if (a in so if a != 'TT' else '/TT-' in so)), 'khac')
    if loai == 'luat' and '/QH' in so and re.search(r'^(Bộ luật)', mo, re.I): loai = 'bo-luat'
    d = dict(id=i, lv=(v or t)['linhVuc'], loai=loai, so=so, ky=ky, tu=tu)
    if loai in ('luat', 'bo-luat', 'phap-lenh') and re.match(r'(Bộ luật|Luật|Pháp lệnh)', mo, re.I):
        d['ten'] = lawcase(mo)
        if re.match(r'Luật sửa đổi', d['ten']): d['ten'], d['moTa'] = f'Luật {so}', cap(d['ten'][5:])
    elif '/QH' in so: d['loai'] = 'nghi-quyet'; d['ten'], d['moTa'] = f'Nghị quyết {so}', cap(mo)
    else:
        nm = {'nghi-dinh': 'Nghị định', 'nghi-quyet': 'Nghị quyết', 'ttlt': 'Thông tư liên tịch', 'thong-tu': 'Thông tư'}.get(loai, '')
        mo = re.sub(r'^(Nghị định|Thông tư liên tịch|Thông tư|Nghị quyết)\s+(?=quy định|về)', '', mo, flags=re.I)
        d['ten'], d['moTa'] = f'{nm} {so}', cap(re.sub(r'\s+', ' ', mo)).rstrip('.')
    if hn: d['hn'] = hn
    d.update({k: v for k, v in g.items()})
    toi = (v or t).get('toi', '')
    d['toi'] = toi
    if i in QUET: d['quet'] = 1
    if v and v.get('trang'): d['url'] = 'https://congbao.chinhphu.vn' + v['trang']
    elif v: d['url'] = f"https://vanban.chinhphu.vn/?pageid=27160&docid={v['docid']}" if v.get('docid') else ''
    elif t and t.get('trang'): d['url'] = 'https://congbao.chinhphu.vn' + t['trang']
    d['nguon'] = 'Cổng thông tin điện tử Chính phủ (bản quét)' if i in QUET else ('Công báo' if i in T else 'Công báo, Cổng thông tin điện tử Chính phủ')
    return {k: x for k, x in d.items() if x not in ('', None)}

KY = re.compile(r'^((TM|KT|TL|Q|TUQ)\. |CHỦ TỊCH|PHÓ |THỦ TƯỚNG|BỘ TRƯỞNG|THỨ TRƯỞNG|CHỦ NHIỆM|Nơi nhận|CỘNG HÒA XÃ HỘI|Độc lập|Trần Thanh Mẫn|_+$)')
SMALL = re.compile(r'([.…_]\s?){6,}')
def dong(l): return SMALL.sub('………', nfc(l)).strip()
def phuluc(pl):
    out, dem = [], collections.Counter()
    for p in pl:
        vb = [dong(x) for x in p['vb']]; vb = [x for x in vb if x and x.strip('| …')]
        ls = [nfc(x).strip() for x in p['ten'].split('\n') if x.strip()]
        ls = [x for x in ls if not KY.match(x)]
        if not ls and not vb: continue
        if len(' '.join(vb)) < 30 and not (ls and re.match(r'(PHỤ LỤC|Phụ lục|DANH MỤC|Mẫu)', ls[0])): continue
        if not ls: ls = ['Phụ lục']
        m = re.match(r'^(PHỤ LỤC|Phụ lục|Mẫu số|Mẫu|MẪU SỐ|Biểu mẫu)\s*(?:số\s*)?([IVXLC\d]+[\w./\-]*|[A-Z]{1,3}\d+\w*)?\b[.:]?\s*(.*)$', ls[0])
        if m: nhan = cap(m[1].lower()) + (f' {m[2]}' if m[2] else ''); ten = ' '.join([m[3]] + ls[1:]).strip(' .:-–')
        else: nhan, ten = 'Phụ lục', ' '.join(ls)
        ten = re.sub(r'\s*\(?(Ban hành )?([Kk]èm theo|BH theo)[^)]{0,260}\)?', '', ten).strip()
        if len(ten) > 240: vb.insert(0, ten); ten = ten[:120].rsplit(' ', 1)[0] + '…'
        dem[nhan] += 1
        if not vb and out and not out[-1]['vb']: out.pop()
        out.append(dict(so='', nhan=nhan, ten=ten or nhan, vb=vb))
    out = [x for x in out if x['vb']]
    for k, x in enumerate(out): x['so'] = f'pl{k + 1}'
    return out

BO = re.compile(r'^(CỘNG HÒA|CỘNG HOÀ|Độc lập|QUỐC HỘI|CHÍNH PHỦ|LUẬT$|BỘ LUẬT|NGHỊ ĐỊNH$|THÔNG TƯ|NGHỊ QUYẾT$|PHÁP LỆNH$|Số\s*:|Người ký|Email|Cơ quan:|Thời gian ký|VĂN PHÒNG|BỘ |ỦY BAN|_)')
def modau(dau):
    x = [dong(l) for t in dau for l in ([t] if len(t) > 400 else t.split('\n'))]
    k = next((q for q, l in enumerate(x) if re.match(r'(Căn cứ|(Bộ luật|Luật|Nghị định|Pháp lệnh|Thông tư).{5,250}hiệu lực)', l)), None)
    return [l for l in x[k:] if l and not BO.match(l)] if k is not None else []

def dung(i, r):
    d = info(i, r); arts, seen = [], set()
    for a in r['dieu']:
        so = a['so']
        while so in seen: so += "'"
        seen.add(so); x = dict(so=so, ten=nfc(a['ten']).strip().rstrip('.'))
        if a['ph']: x['phan'] = nfc(a['ph'])
        if a['ch']: x['chuong'] = re.sub(r'^Chương\s+', '', a['ch']); x['chuongTen'] = nfc(a['chT'])
        if a['mu']: x['muc'] = f"{a['mu']}. {nfc(a['muT'])}".strip()
        elif a['muT']: x['muc'] = nfc(a['muT'])
        x['vb'] = [dong(l) for l in a['vb'] if dong(l)]
        while x['vb'] and re.fullmatch(r'(VĂN PHÒNG QUỐC HỘI|QUỐC HỘI|CHÍNH PHỦ|VĂN PHÒNG|TM\. .*)', x['vb'][-1]): x['vb'].pop()
        if a.get('ct'): x['ct'] = [nfc(c) for c in a['ct']]
        arts.append(x)
    n = len(arts); arts += phuluc(r['pl'])
    d['soDieu'] = n
    if len(arts) > n: d['soPL'] = len(arts) - n
    md = modau(r['dau'])
    full = {k: d[k] for k in d if k not in ('toi', 'lv')}
    if md: full['moDau'] = md
    full['articles'] = arts
    return d, full

def trim(t): return re.sub(r'⁽[⁰¹²³⁴-⁹]+⁾', '', t).strip()
def suadoi(cat, docs):
    """Văn bản sửa đổi nào có trong thư viện thì ghi vào văn bản bị sửa (sua: [mã…]); bản hợp nhất ra sau lần sửa thì thôi."""
    so = {d['so']: d for d in cat if d.get('so')}
    for d in cat:
        if d['id'] not in docs: continue
        t = ' '.join([d.get('moTa', '')] + [l for l in docs[d['id']].get('moDau', []) if re.match(r'(Quốc hội|Chính phủ) ban hành (Luật|Nghị định) sửa đổi', l)])
        if not re.match(r'[Ss]ửa đổi', t): continue
        for n in re.findall(r'(?:Nghị định số|(?:Luật|Bộ luật) [A-ZĐ][^;]{2,120}? số) (\d+/\d{4}/(?:NĐ-CP|QH\d+))', re.sub(r'(Luật|Nghị định) số \d+/\d{4}/QH\d+', '', t)):
            g = so.get(n)
            if not g or g is d or g.get('ky', '') >= d.get('ky', ''): continue
            h = re.search(r'ngày (\d+)/(\d+)/(\d{4})', g.get('hn', ''))
            if h and f'{h[3]}-{h[2]}-{h[1]}' >= d['ky']: continue
            g['sua'] = list(dict.fromkeys(g.get('sua', []) + [d['id']]))
    for d in cat:
        if d.get('sua'): d['sua'].sort(key=lambda i: next(x['ky'] for x in cat if x['id'] == i)); print('  sửa đổi:', d['id'], '←', ', '.join(d['sua']))

def main():
    cat, ml, docs = [], {}, {}
    for f in glob.glob(f'{OUT}/*.json'): os.remove(f)
    for i in list(M) + [t for t in T if t not in M]:
        if i not in D or not D[i]['dieu']: print('  ! thiếu', i); continue
        d, full = dung(i, D[i]); docs[i] = full; cat.append(d)
        s = json.dumps(full, ensure_ascii=False, separators=(',', ':')); open(f'{OUT}/{i}.json', 'w', encoding='utf-8').write(s)
        d['kb'] = round(len(s.encode()) / 1024)
        ml[i] = [[a['so'], trim(a['ten'])] + ([a['nhan']] if a.get('nhan') else []) for a in full['articles']]
    cat += khosan()
    RANK = {'bo-luat': 0, 'luat': 1, 'phap-lenh': 2, 'nghi-quyet': 3, 'nghi-dinh': 4, 'ttlt': 5, 'thong-tu': 6, 'cong-van': 7}
    cat.sort(key=lambda d: (ORD[d['lv']], RANK.get(d['loai'], 9)))
    for d in cat:
        if d.get('kho') == 'luat' and d['soDieu']: ml[d['id']] = [[a['so'], trim(a['ten'])] for a in rd(f"{REPO}/assets/data/luat/{d['id']}.json")['articles']]
    suadoi(cat, docs)
    lq = lienquan(cat, docs)
    w = lambda n, o: open(f'{OUT}/{n}.json', 'w', encoding='utf-8').write(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
    for d in cat: d.pop('toi', None)
    w('danh-muc', dict(capNhat=os.environ.get('NGAY', ''), linhVuc=[dict(id=a, ten=b, moTa=c) for a, b, c in LV], docs=cat)); w('muc-luc', ml); w('lien-quan', lq)
    print(len(cat), 'văn bản,', sum(d['soDieu'] for d in cat), 'điều,', len(lq), 'điều BLHS có gợi ý,', round(sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/*.json')) / 1e6, 1), 'MB')

KHO_MOTA = {'nq-54-2026': 'Thi hành Bộ luật Hình sự số 36/2026/QH16', 'cv-732-2026': 'Áp dụng một số quy định của Bộ luật Hình sự 2026 và Bộ luật Tố tụng hình sự 2026 từ ngày 03/12/2026'}
def khosan():
    """Văn bản đã có trong ứng dụng từ trước (assets/data/luat): chỉ đưa vào danh mục, không chép lại."""
    out = []
    for f in sorted(glob.glob(f'{REPO}/assets/data/luat/*.json')):
        i = os.path.basename(f)[:-5]
        if i == 'doi-chieu': continue
        x = rd(f); b = i.split('-')[0]
        d = dict(id=i, kho='luat', lv='to-tung', loai={'blhs': 'bo-luat', 'nq': 'nghi-quyet', 'cv': 'cong-van', 'ttlt': 'ttlt'}[b], ten=x['ten'].split(' về việc')[0] if b != 'blhs' else x['ten'], tu=x.get('tu', ''), den=x.get('den', ''), soDieu=len(x.get('articles', [])))
        m = re.search(r'\d+/\d{4}/[\w\-Đ]+|\d+-LCT/HĐNN7|732/TANDTC-PC', x['so']); s = re.findall(r'\d+/\d{4}/QH\d+', x['so'])
        d['so'] = s[0] if b == 'blhs' and s else (m[0] if m else '')
        m = re.match(r'(Thông tư liên tịch|Nghị quyết|Công văn) số (\S+)\s*(.*)$', d['ten'])
        if m: d['ten'] = f'{m[1]} {m[2]}'; d['moTa'] = KHO_MOTA.get(i) or cap(re.sub(r'^(quy định về|về)\s+', '', m[3]))
        out.append({k: v for k, v in d.items() if v != ''})
    return out

# ── Gợi ý theo tội danh ──
TOK = re.compile(r'[^\W\d_]+')
STOP = set('và hoặc của các những cho trong với theo tại đến từ là có được bị người nào thì phạt tù năm tháng đồng triệu tỷ trở lên dưới nếu không thuộc trường hợp khoản điểm điều này sau đây một số quy định về việc do hành vi phạm tội gây ra đã còn mà khi như làm để tiền cải tạo giam giữ hình án xử lý đối'.split())
def tk(s):
    w = [x for x in TOK.findall(nfc(s).lower())]; u = [x for x in w if x not in STOP]
    return u + [f'{a} {b}' for a, b in zip(w, w[1:]) if not (a in STOP and b in STOP)]
def dieu(s):
    o = []
    for p in filter(None, s.split(',')):
        m = re.fullmatch(r'(\d+)-(\d+)', p); o += [str(x) for x in range(int(m[1]), int(m[2]) + 1)] if m else [p]
    return o
# điều về tổ chức, thủ tục chung: không giúp xem xét tội danh
BO = re.compile(r'chuyển tiếp|điều khoản thi hành|hiệu lực|^chính sách|^thời hiệu|^hình thức xử phạt|^nguyên tắc (quản lý|xử phạt|triển khai|xác định, phân định)|^(trách nhiệm|nhiệm vụ|quyền hạn|nhiệm vụ, quyền hạn) (quản lý nhà nước|của (các )?(bộ|chính phủ|ngân hàng nhà nước|ủy ban|cục|phòng|cơ quan quản lý))|^thẩm quyền (xử phạt|của)|chính sách đầu tư|ưu đãi|kỷ luật|đăng ký dự tuyển|đánh giá (công|viên) chức|bồi dưỡng nghiệp vụ|tiền lương|tuyên truyền', re.I)
def lienquan(cat, docs):
    B = {a['so']: a for a in rd(f'{REPO}/assets/data/luat/blhs-2015.json')['articles']}
    df = collections.Counter(); N = 0; TF = {}
    for i, f in docs.items():
        for a in f['articles']:
            if a.get('nhan', '').startswith('Mẫu'): continue
            c = collections.Counter(tk(a['ten'])); c = collections.Counter({k: v * 3 for k, v in c.items()}); c.update(tk(' '.join(a['vb'])))
            TF[(i, a['so'])] = (c, sum(c.values()), a); df.update(c.keys()); N += 1
    avg = sum(x[1] for x in TF.values()) / N; idf = lambda t: math.log(1 + (N - df[t] + .5) / (df[t] + .5))
    out = collections.defaultdict(list)
    REF = re.compile(r'(?:Điều|điều)\s+(\d+[a-z]?)(?:\s+(?:và|hoặc)\s+Điều\s+(\d+))?\s+(?:của\s+)?Bộ luật Hình sự')
    REFS = re.compile(r'(?:các [Đđ]iều)\s+([\d,\svàhoặc]+?)\s+(?:của\s+)?Bộ luật Hình sự')
    for d in cat:
        i = d['id']
        if i not in docs: continue
        A = [x for x in docs[i]['articles'] if (i, x['so']) in TF]; ref = collections.defaultdict(list)
        for a in A:
            s = ' '.join(a['vb']); z = set()
            for m in REF.finditer(s): z.update(filter(None, m.groups()))
            for m in REFS.finditer(s): z.update(re.findall(r'\d+', m[1]))
            for c in z: ref[c].append(a['so'])
        for c in dieu(d.get('toi', '')):
            if c not in B: print('  ! không có Điều', c, i); continue
            b = B[c]; q = collections.Counter(tk(re.sub(r'^Tội ', '', b['ten']))); qk = collections.Counter(tk(' '.join(b['vb'][:12])))
            Q = {t: 3 * v for t, v in q.items()}
            for t, v in qk.items(): Q[t] = Q.get(t, 0) + min(v, 2) * .35
            sc = []
            for a in A:
                if a['ten'].lower().startswith(('hiệu lực thi hành', 'trách nhiệm thi hành', 'phạm vi điều chỉnh', 'đối tượng áp dụng', 'tổ chức thực hiện', 'áp dụng pháp luật', 'quy định chuyển tiếp', 'sửa đổi, bổ sung')) or 'bãi bỏ' in a['ten']: continue
                if BO.search(a['ten']) and a['so'] not in ref.get(c, []): continue
                tf, ln, _ = TF[(i, a['so'])]
                s = sum(w * idf(t) * tf[t] * 2.2 / (tf[t] + 1.2 * (.45 + .55 * ln / avg)) for t, w in Q.items() if t in tf)
                n = a['ten'].lower()
                if 'nghiêm cấm' in n or 'bị cấm' in n: s *= 1.6
                if n == 'giải thích từ ngữ': s *= .9
                if a['so'] in ref.get(c, []): s *= 1.5
                sc.append((s, a['so']))
            sc.sort(reverse=True)
            top = [so for s, so in sc[:5] if s >= sc[0][0] * .5] if sc else []
            out[c].append([i, top[:4]])
        for c, sos in ref.items():
            if c in B and c not in dieu(d.get('toi', '')) and int(re.match(r'\d+', c)[0]) >= 108 and d['loai'] in ('nghi-dinh', 'luat', 'bo-luat', 'nghi-quyet', 'ttlt', 'thong-tu'): out[c].append([i, sos[:4], 1])
    return dict(sorted(out.items(), key=lambda x: int(re.match(r'\d+', x[0])[0])))
main()
