"""ref.py <id>: sửa chữ nhận dạng sai theo bản Word của văn bản gốc và văn bản sửa đổi (gocx/<id>~*.docx).
Chỉ nhận chữ của bản Word khi hai cụm khác nhau trông giống nhau (nhầm nét chữ); khác nội dung thì giữ bản quét và in ra."""
import json,sys,re,glob,difflib,unicodedata,os
from collections import Counter,defaultdict
from dx import Doc
nfc=lambda s:unicodedata.normalize('NFC',s)
def kd(s):
    s=unicodedata.normalize('NFD',s.lower().replace('đ','d')); return ''.join(c for c in s if not unicodedata.combining(c))
import chuan
U=Counter()
for w,c in chuan.U.items(): U[w.lower()]+=c
TH=str.maketrans({'á':'a1','à':'a2','ả':'a3','ã':'a4','ạ':'a5','é':'e1','è':'e2','ẻ':'e3','ẽ':'e4','ẹ':'e5','ó':'o1','ò':'o2','ỏ':'o3','õ':'o4','ọ':'o5','ú':'u1','ù':'u2','ủ':'u3','ũ':'u4','ụ':'u5','ý':'y1','ỳ':'y2','ỷ':'y3','ỹ':'y4','ỵ':'y5','í':'i1','ì':'i2','ỉ':'i3','ĩ':'i4','ị':'i5'})
def dt(w):
    w=w.lower().translate(TH); d=re.sub(r'\D','',w); return re.sub(r'\d','',w)+d
W=re.compile(r'\w+|[^\w\s]')
def doan(i):
    P=[]
    for f in sorted(glob.glob('gocx/%s~*.docx'%i)):
        for x in Doc(f).items():
            t=re.sub(r'\x01.*?\x02|\x03.*?\x04','',re.sub(r'(?<=m)\x03([23])\x04',lambda m:'²' if m[1]=='2' else '³',x['t'])) if isinstance(x,dict) else ''
            for u in t.split('\n'):
                u=re.sub(r'\s+',' ',nfc(u)).strip()
                if len(u)>12: P.append(u)
    return P
def gram(s): 
    s=re.sub(r'[^a-z0-9]','',kd(s)); return {s[k:k+5] for k in range(0,max(1,len(s)-4))}
def main(i,ghi=True,nguon=None):
    P=nguon or doan(nguon or i); G=[gram(p) for p in P]; inv=defaultdict(list)
    for k,g in enumerate(G):
        for x in g: inv[x].append(k)
    D=json.load(open('w4/%s.json'%i)); vt=[]; st=Counter(); gh=[(0,'')]; log=[]; khac=[]
    def sua(t,so):
        g=gram(t)
        if len(t)<14: return t
        c=Counter(k for x in g for k in inv.get(x,()))
        best=None
        for k,n in c.most_common(6):
            j=n/max(1,len(g|G[k]))
            if best is None or j>best[0]: best=(j,k)
        gh[0]=(best[0],P[best[1]]) if best else (0,''); vt.append((so,)+(best or (0,-9)))
        if not best or best[0]<.55: st['không khớp']+=1; return t
        p=P[best[1]]; p=re.sub(r'^[“"]?Điều \d+[a-zđ]?\. ?','',p) if 'tên' in so else p; a=W.findall(t); b=W.findall(p); st['khớp']+=1
        al=[kd(x) for x in a]; bl=[kd(x) for x in b]
        out=[]; 
        # giữ khoảng trắng: dựng lại từ vị trí
        A=[(m.start(),m.end()) for m in W.finditer(t)]; B=[(m.start(),m.end()) for m in W.finditer(p)]; r=''; last=0
        for op,i1,i2,j1,j2 in difflib.SequenceMatcher(None,a,b,False).get_opcodes():
            if op=='equal': continue
            x=t[A[i1][0]:A[i2-1][1]] if i2>i1 else ''; y=p[B[j1][0]:B[j2-1][1]] if j2>j1 else ''
            sx,sy=re.sub(r'\W','',kd(x)),re.sub(r'\W','',kd(y)); ok=False
            dx_,dy=re.findall(r'\d+',x),re.findall(r'\d+',y)
            if i1==0 and re.match(r'[“"]?(\d+[a-zđ]?\.|[a-zđ]\)|-)',t[:6]) and i2<=2: continue
            if x and y:
                if dx_!=dy: ok=False
                elif sx==sy: ok=True
                else: ok=difflib.SequenceMatcher(None,sx,sy).ratio()>=(.6 if max(i2-i1,j2-j1)<=2 else .75) and abs(len(sx)-len(sy))<=max(2,len(sx)*.35)
                if x.lower()==y.lower() and i1>0: ok=x.isupper() or not y.isupper()
            elif x and not y: ok=not sx and not x.strip() in '”“;:,.()' 
            elif y and not x: ok=y.strip() in (',',';','-')
            if x and len(y)>3 and re.search(r'[`^›¬ˆ]|(?:^| )[A-ZÀ-Ỹ] ',x) and len(re.findall(r'\w{2,}',x))<=len(x.split())/2 and not dx_: ok=True
            if ok and (('”' in y and '”' not in x) or (' ' in x and ' ' not in y and sx==sy) or (x and y and len(x.split())==len(y.split()) and [dt(w) for w in x.split()]==[dt(w) for w in y.split()] and x.lower()!=y.lower())): continue
            if not x and i1==len(a) and len(y.split())>=1 and not re.search(r'[.;:”,/]$',t): ok=True
            if ok and (y in ('biễu',) or (len(y)>3 and y.isupper() and not x.isupper())): continue
            if ok and not sx and i2>=len(a)-1: continue
            if not ok and x and y and re.fullmatch(r'[\dOoôlIL|\[§S]{1,3}',x) and re.fullmatch(r'\d{1,3}',y) and not x.isdigit() and len(x)==len(y): ok=True
            if ok:
                q0=A[i1][0] if i2>i1 else (A[i1-1][1] if i1 else 0); q1=A[i2-1][1] if i2>i1 else q0
                if not x: r+=t[last:q0]+y; last=q1
                elif not y: r+=t[last:q0].rstrip()+' '; last=q1; 
                else: r+=t[last:q0]+y; last=q1
                st['sửa']+=1; log.append((so,x,y))
            elif (sx or len(sy)>1) and not ('tên' in so and not x and y.startswith('Điều')): khac.append((so,' '.join(a[max(0,i1-3):i1]),x,y))
        r+=t[last:]; r=re.sub(r' +',' ',r).strip()
        return r
    KH=re.compile(r'^(\d+)\. '); DI=re.compile(r'^([a-zđ])\) '); AB='abcdđeghiklmnopqrstuvxy'
    for a in D['dieu']:
        a['ten']=sua(a['ten'],a['so']+' tên'); vb=[]; k0=0; d0=''
        for t in a['vb']:
            gh[0]=(0,''); t=sua(t,a['so']); m=KH.match(t); w=KH.match(gh[0][1])
            if gh[0][0]>.7 and w and int(w[1])==k0+1 and (not m or m[1]!=w[1]) and not DI.match(t):
                log.append((a['so'],t[:12],w[0])); t=w[0]+(t[m.end():] if m else t); m=KH.match(t)
            if m: k0=int(m[1]); d0=''
            m=DI.match(t); w=DI.match(gh[0][1])
            if gh[0][0]>.7 and w and w[1] in AB and AB.index(w[1])==(AB.index(d0)+1 if d0 in AB and d0 else 0) and (not m or m[1]!=w[1]) and not KH.match(t):
                log.append((a['so'],t[:12],w[0])); t=w[0]+(t[m.end():] if m else t); m=DI.match(t)
            if m: d0=m[1]
            vb.append(t)
        a['vb']=vb
    co={k for so,j,k in vt if j>.5}; het=''.join(kd(t) for a in D['dieu'] for t in [a['ten']]+a['vb'])
    for (s1,j1,k1),(s2,j2,k2) in zip(vt,vt[1:]):
        if j1>.75 and j2>.75 and 1<k2-k1<6:
            th=[P[k] for k in range(k1+1,k2) if k not in co and kd(P[k])[4:40] not in het]
            if th: print('  THIẾU? sau',s1,repr(P[k1][:50]),':',' // '.join(x[:160] for x in th)); 
    muc(D,i)
    for p in D['pl']: p['ten']=re.sub(r'^(PHỤ LỤC(?: [IVX]+)?)[^\wÀ-ỹ]+(?=\w)',r'\1 ',p['ten']); p['ten']=p['ten'].upper() if sum(c.isupper() for c in p['ten'])>.6*sum(c.isalpha() for c in p['ten']) else p['ten']
    json.dump([log,khac],open('w4it/%s.ref.json'%i,'w'),ensure_ascii=False)
    print(i,'nguồn',len(P),dict(st))
    if ghi: json.dump(D,open('w4/%s.json'%i,'w'),ensure_ascii=False)
    return log,khac
GOC={'nd-08-2015':'08-2015','nd-06-2019':'06-2019','nd-gtgt':'181-2025','nd-ho-kd':'68-2026','nd-pctn':'59-2019','xp-thue':'125-2020'}
def muc(D,i):
    '''Tên chương, mục theo bản Word của văn bản gốc.'''
    import parse
    if i not in GOC: return
    giu='@ch' in json.load(open('sua-tay.json')).get(i,{})
    it=[];no={}
    for f in sorted(glob.glob('gocx/%s~%s*.docx'%(i,GOC[i]))):
        d=Doc(f); it+=d.items()
    r=parse.split(it,no); B={a['so']:a for a in r['dieu']}; T={}
    for a in r['dieu']: T.setdefault((a['ch'],''),a['chT']); T.setdefault((a['ch'],a['mu']),a['muT'])
    sim=lambda x,y: difflib.SequenceMatcher(None,kd(x),kd(y)).ratio()
    da=set()
    for a in D['dieu']:
        b=B.get(a['so'])
        if b:
            x=a['ten']; y=nfc(re.sub(r'\s+',' ',b['ten'])).strip()
            v=re.sub(r'^.*?(?=[A-Za-zÀ-ỹĐđ]{2,} [A-Za-zÀ-ỹĐđ]{2,})','',a['vb'][0]) if a['vb'] else ''
            if len(x)>len(y)+15 and sim(x[:len(y)],y)>.93: print('  tách tên',a['so'],repr(x[len(y):][:50])); a['ten']=y; a['vb'].insert(0,x[len(y):].strip())
            elif not x and a['vb'] and len(a['vb'][0])>len(y)+15 and sim(a['vb'][0][:len(y)],y)>.93: a['ten']=y; a['vb'][0]=a['vb'][0][len(y):].strip()
            elif not x and a['vb'] and sim(a['vb'][0],y)>.93: print('  tên từ đoạn đầu',a['so']); a['ten']=y; a['vb'].pop(0)
            elif a['vb'] and not re.match(r'\d+\. ',a['vb'][0]) and len(y)>len(x)+7:
                e=re.sub(r'\W','',kd(y)); f=re.sub(r'\W','',kd(a['vb'][0]))
                q=e[-min(len(f),12):]
                if f.endswith(q) and len(f)<len(e) and sim(x+' '+v,y)>.88: print('  tên điều',a['so'],repr(x[-40:]),'+',repr(a['vb'][0][:60]),'→',repr(y[-60:])); a['ten']=y; a['vb'].pop(0)
                elif sim(x,y)<.8: print('  ? tên điều',a['so'],repr(x),'≠',repr(y),'|',repr(a['vb'][0][:80]))
            for k in () if giu else ('ch','chT','mu','muT'):
                x,y=a.get(k,''),nfc(b.get(k,''))
                if x==y: continue
                if k[-1]!='T' and (x,y) not in da: print('  mục',a['so'],k,repr(x[:80]),'→',repr(y[:80])); da.add((x,y))
                if k[-1]=='T' and x and sim(x,y)<.6 and (x,y) not in da: print('  tên mục KHÁC',a['so'],k,repr(x[:140]),'→',repr(y[:140])); da.add((x,y))
                a[k]=y
        else:
            p=[c for c in D['dieu'] if c['so']==re.sub(r'\D+$','',a['so'])]
            if p and p[0].get('ch')==a.get('ch'): a['chT']=p[0]['chT']
            if p and p[0].get('mu')==a.get('mu') and a.get('mu'): a['muT']=p[0]['muT']
    thieu=[k for k in B if k not in {a['so'] for a in D['dieu']}]
    if thieu: print('  bản gốc có, bản quét không có điều',thieu)
if __name__=='__main__':
    log,khac=main(sys.argv[1],'-n' not in sys.argv)
    print('SỬA',len(log)); print(' | '.join('%s: %s→%s'%x for x in log))
    print('KHÁC',len(khac)); print('\n'.join('%s | …%s [%s] ≠ [%s]'%x for x in khac))
