import sys,json,re,os,pickle
from lm import LM,build as B
import items,chuan; from parse import split
if '-n' in sys.argv: c=0
elif os.path.exists('lm.pkl'): c=pickle.load(open('lm.pkl','rb'))
else: c=B(()); pickle.dump(c,open('lm.pkl','wb'))
lm=None if '-n' in sys.argv else LM(c); J=json.load(open('ocrjobs.json')); M=json.load(open('meta.json')); M.update({e['id']:dict(e,so='') for e in json.load(open('them.json'))})
for i in [a for a in sys.argv[1:] if a[0]!='-']:
    pg=[p for f,p in J if f[:-4]==i]; hn='VBHN' in M[i]['so']; IT=items.build(lm,i,pg,hn=hn); am=bool(re.search('sửa đổi, bổ sung',M[i]['trich'][:160],re.I)) and 'VBHN' not in M[i]['so']; lg=items.lists(IT,am)
    json.dump(IT,open('w4it/%s.json'%i,'w'),ensure_ascii=False)
    r=split(IT,{},am); 
    # chú thích cuối trang: gắn vào điều đang chạy ở cuối trang đó
    if hn:
        pos=[(x['p'],re.match(r'Điều (\d+[a-zđ]?)',x['t'])[1]) for x in IT if x['k']=='D' and re.match(r'Điều \d',x['t'])]; AA={a['so']:a for a in r['dieu']}
        for p,fs in items.build.ft:
            so=[s for q,s in pos if q<=p and s in AA]
            if so: AA[so[-1]].setdefault('ct',[]).extend(fs)
            else: r['dau']+=fs
    json.dump(items.SOF,open('w4it/%s.so.json'%i,'w'),ensure_ascii=False); items.SOF.clear()
    # mã chương La Mã đọc sai: theo mạch
    LG=[]
    for a in r['dieu']+r['pl']:
        a['ten']=chuan.chuan(a['ten'],LG); a['vb']=chuan.cau(chuan.tach([chuan.chuan(chuan.dauhn(t),LG) for t in a['vb']]))
        if a.get('ct'): a['ct']=[chuan.chuan(t,LG) for t in a['ct']]
    if am:
        SD=[]
        for a in r['dieu']: a['vb']=[x for x in chuan.suadoi(a['vb'],SD) if len(re.findall('[A-Za-zÀ-ỹđ]',x))>3 or re.match(r'^\W*\w{1,3}[.)]',x)]
        print('  sửa đổi',SD)
    if hn:
        for a in r['dieu']:
            a['ten']=chuan.ngoac(a['ten']); a['vb']=[chuan.ngoac(t) for t in a['vb']]; a['ct']=[t for t in (chuan.ngoac(t).strip(' .:"”')+'.' for t in a.get('ct',[])) if re.match(r'(Điều|Khoản|Điểm|Mục|Chương|Đoạn|Cụm từ|Từ|Tên|Nội dung)\b',t) and re.search(r'theo quy định tại .*\d{4}\.$',t) and len(t)<420 and not re.search(r'[!*|<>\[\]{}ˆ¬£§©®?]',t)]; a['ten']=a['ten'].lstrip('“" ')
            if 'được bãi bỏ' in a['ten']: a['ten']='(được bãi bỏ)'
            a['vb']=[t for t in a['vb'] if len(re.findall(r'[A-Za-zÀ-ỹđĐ]{3,}',t))>1 or re.search(r'\.$|^\S\)',t) and len(re.findall(r'[A-Za-zÀ-ỹđĐ]{3,}',t))]
    if chuan.TACH: print('  tách',len(chuan.TACH),chuan.TACH[:60]); chuan.TACH.clear()
    json.dump(LG,open('w4it/%s.chuan.json'%i,'w'),ensure_ascii=False)
    if hn and r['pl']: r['pl']=[dict(p,vb=['Phụ lục là biểu mẫu, bảng in trong bản quét. Xem bản gốc trên Công báo.']) for p in r['pl'][:1]]
    if not am and i!='bltths-2026': chuan.mucduoi(r['dieu'])
    # phần ký ở điều cuối: bỏ nét chữ ký, dấu bị đọc thành chữ
    if r['dieu']:
        a=r['dieu'][-1]; V=[]; ky=False
        k=[j for j,t in enumerate(a['vb']) if re.search(r'trách nhiệm (thi hành|tổ chức thực hiện|thực hiện).{0,20}(Nghị định|Thông tư)( này)?\W*$',t)]
        if k: a['vb']=a['vb'][:k[-1]+1]
        for t in a['vb']:
            if re.match(r'(Nơi nhận|XÁC THỰC|\W*TM\. ?|KT\. ?)',t) or re.search(r'(CHỦ|TỊCH|THỊ?CH).{0,12}QUỐC HỘI|^\W*(TM|KT)\. ',t): ky=True
            if re.search(r'QUỐC HỘI',t) and len(t)<45: t='CHỦ TỊCH QUỐC HỘI'
            elif re.search(r'Thanh Mẫn',t) and len(t)<45: t='Trần Thanh Mẫn'
            elif re.search(r'[<>£«»§¥{}©^`~=£⁄|]',t) and len(t)<90 or (ky and len(t)<22 and not re.search(r'[a-zà-ỹđ]{3,} [A-ZĐ][a-zà-ỹđ]+|[A-ZĐÀ-Ỹ]{3,} [A-ZĐÀ-Ỹ]{2,}',t)): continue
            V.append(t)
        a['vb']=V
    # sửa tay theo bản quét (sua-tay.json): {số điều: [[đầu đoạn hiện có, đoạn đúng | '' xóa | ['+', đoạn chèn sau]]]}
    H=json.load(open('sua-tay.json')).get(i,{}) if os.path.exists('sua-tay.json') else {}
    AA={a['so']:a for a in r['dieu']}
    # +số: tách điều bị dính. {"+29":["28","đầu đoạn mở điều mới","tên điều"]}
    for so,L in H.items():
        if so[0]!='+': continue
        a=AA[L[0]]; k=next(j for j,t in enumerate(a['vb']) if t.startswith(L[1])); b=dict(a,so=so[1:],ten=L[2],vb=a['vb'][k+1:],ct=[]); a['vb']=a['vb'][:k]
        if b['so'] not in AA: r['dieu'].insert(r['dieu'].index(a)+1,b); AA[b['so']]=b
    for so,L in H.items():
        if so[0]=='+': continue
        if so[0]=='@':
            # @ph, @ch, @chT: [[từ điều, giá trị], …] áp cho tới mốc kế tiếp
            v=None; mo=dict(L)
            for a in r['dieu']:
                v=mo.get(a['so'],v)
                if v is not None: a[so[1:]]=v
            continue
        if so=='*':
            for a in r['dieu']:
                for c,d in L: a['ten']=a['ten'].replace(c,d); a['vb']=[t.replace(c,d) for t in a['vb']]
            continue
        a=AA.get(so)
        if not a: print('  ! sửa tay: không có Điều',so); continue
        for c,d in L:
            if c[:1]=='#': a[c[1:]]=d; continue
            if c[:1]=='~':
                n=sum(t.count(c[1:]) for t in a['vb'])
                if n<1: print('  ! sửa tay Điều',so,repr(c))
                a['vb']=[t.replace(c[1:],d) for t in a['vb']]; continue
            q=re.match(r'(\d)@',c); c=c[2:] if q else c
            k=[j for j,t in enumerate(a['vb']) if t.startswith(c)]
            if q: k=k[int(q[1])-1:int(q[1])]
            if len(k)!=1: print('  ! sửa tay Điều',so,repr(c),len(k)); continue
            if isinstance(d,list): a['vb'][k[0]+1:k[0]+1]=d
            elif d=='': del a['vb'][k[0]]
            elif d[:1]=='=': a['vb'][k[0]]=d[1:]
            else: a['vb'][k[0]]=d+a['vb'][k[0]][len(c):]
    for a in r['dieu']: a['vb']=[x.strip() for t in a['vb'] if '\0' not in t for x in t.split('\n') if x.strip()]
    for a in r['dieu']: a['vb']=[re.sub(r'([đĐ]iểm|,|và|hoặc) ¡(?=[ ,;.”])',r'\1 i',x) for x in a['vb']]  # điểm i'
    import dso2
    for a in r['dieu']:
        V=a['vb']
        for k in range(len(V)-1):
            if V[k+1].startswith('a) ') and re.search(r'(sau đây|như sau|bao gồm)[.;]$',V[k]): V[k]=V[k][:-1]+':'
    for so in json.load(open('sua-tay.json')).get('@so',{}).get(i,[]):
        q=dso2.chay(AA[so]['vb'])
        if q: AA[so]['vb']=q[0]
        else: print('  ! không đánh số lại được',so)
    # tên chương viết hoa
    for a in r['dieu']:
        for k in ('chT','muT','phT'):
            v=a.get(k) or ''
            if sum(c.isupper() for c in v)>.5*sum(c.isalpha() for c in v): a[k]=v.upper()
    for a in r['dieu']: a['vb']=[re.sub(r'QH[I1l][5S]\b','QH15',re.sub(r'^(\d+)\. ?\. ?(?=[A-ZĐÀ-Ỹ])',r'\1. ',x)) for x in a['vb']]  # QHIS
    import suacuoi; suacuoi.chay(i,r)
    r['files']=['pdf/%s.pdf'%i]; json.dump(r,open('w4/%s.json'%i,'w'),ensure_ascii=False)
    import ref,glob as gl
    if gl.glob('gocx/%s~*'%i): ref.main(i); r=json.load(open('w4/%s.json'%i)); suacuoi.chay(i+'#sau',r); json.dump(r,open('w4/%s.json'%i,'w'),ensure_ascii=False)
    r=json.load(open('w4/%s.json'%i)); suacuoi.chay(i+'#sau2',r); __import__('chuong').ap(i,r); json.dump(r,open('w4/%s.json'%i,'w'),ensure_ascii=False)
    A=r['dieu']; print(i,'điều',len(A),A[-1]['so'] if A else '-','PL',len(r['pl']),r['warn'][:12],'sửa',sum(not str(x[0]).startswith('??') for x in lg),'ngờ',[x for x in lg if str(x[0]).startswith('??')][:40])
