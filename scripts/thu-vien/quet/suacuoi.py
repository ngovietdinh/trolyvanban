"""Lớp sửa cuối: đối chiếu từng ảnh quét, áp sau khi đánh số lại."""
import json,re
PHAY=re.compile(r'(?<=[\wà-ỹ)]), (?=(?:Đối với|Không|Trong thời|Trường hợp|Việc|Nếu|Biên bản|Kết luận|Thời hạn|Thời điểm|Quyết định giải|Mức độ|Người đã|Người làm|Người đại|Khi|Sau khi|Các cơ quan này|Cơ quan công an có) )')
THOI={'nd-06-2019','nd-gtgt','nd-ho-kd','nd-pctn','xp-kdbh','xp-thue','nd-08-2015','ttlt-01-2017'}
def chay(i,r):
    if i.split('#')[0] not in THOI:
        for a in r['dieu']:
            a['vb']=[PHAY.sub('. ',x) for x in a['vb']]
            if a.get('mu'): a['mu']={'Mục I':'Mục 1','Mục 34':'Mục 4'}.get(a['mu'],a['mu'])
    C=json.load(open('sua-cuoi.json')).get(i,{}); AA={a['so']:a for a in r['dieu']}
    if i=='kd-bds-2026':
        for a in r['dieu']:
            a['vb']=[re.sub(r'(?: -)+$','',re.sub(r'(?<!chính trị)(?<!kinh tế)(?<!xây dựng)(?: [-—])+ (?=\w)',' ',x.replace('xây dựng - - thuộc','xây dựng thuộc'))) for x in a['vb']]
    for a in r['dieu']:
        a['ten']=re.sub(r'(?<=\w): (?=[a-zà-ỹđ])',' ',re.sub(r'[ .;:?]+$','',a['ten']))
        if a['ten'].count('“')==0: a['ten']=re.sub(r'["”?]+$','',a['ten'])
    for so,L in C.items():
        a=AA.get(so)
        if not a: print('  !! sửa cuối: không có Điều',so); continue
        for c,d in L:
            if c[0]=='#': a[c[1:]]=d; continue
            if c[0]=='~':
                n=sum(t.count(c[1:]) for t in a['vb'])
                if n<1: print('  !! sửa cuối Điều',so,repr(c))
                a['vb']=[t.replace(c[1:],d) for t in a['vb']]; continue
            k=[j for j,t in enumerate(a['vb']) if (t==c[:-1] if c.endswith(chr(0)) else t.startswith(c))]
            if len(k)!=1: print('  !! sửa cuối Điều',so,repr(c),len(k)); continue
            if d=='': del a['vb'][k[0]]
            elif d[0]=='=': a['vb'][k[0]]=d[1:]
            else: a['vb'][k[0]]=d+a['vb'][k[0]][len(c):]
