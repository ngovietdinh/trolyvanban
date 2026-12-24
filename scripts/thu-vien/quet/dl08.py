import json,re,difflib,kh08
from ref import kd,gram
r=json.load(open('w4it/nd-08-2015.truoc.json')); d,l=kh08.chay(r); S=kh08.src()
W=re.compile(r'\w+|[^\w\s]'); out=[]; thieu=[]
for a in r['dieu']:
    g=a.pop('goc',{}); V=a['vb']; N=[]
    for k,t in enumerate(V):
        if k not in g: 
            G=gram(t); n=[gram(S[g[q][0]][1][g[q][1]][1]) for q in (k-1,k+1) if q in g]
            if len(G)>3 and any(len(G&x)>.75*len(G) for x in n): out.append((a['so'],k,'BỎ',t[:80])); continue
            out.append((a['so'],k,'GIỮ',t[:160])); N.append(t); continue
        s,j,q=g[k]; mk,w=S[s][1][j]; m,o=kh08.tach(t)
        if k-1 in g and g[k-1][0]==s and 1<j-g[k-1][1]<8:
            for x in range(g[k-1][1]+1,j): thieu.append((a['so'],k,s,' '.join(S[s][1][x])[:130]))
        A=W.findall(o); B=W.findall(w); f=w; pos=[(y.start(),y.end()) for y in W.finditer(w)]; po=[(y.start(),y.end()) for y in W.finditer(o)]; ch=[]
        for op,i1,i2,j1,j2 in difflib.SequenceMatcher(None,[kd(x) for x in A],[kd(x) for x in B],False).get_opcodes():
            if op=='equal': continue
            x=o[po[i1][0]:po[i2-1][1]] if i2>i1 else ''; y=w[pos[j1][0]:pos[j2-1][1]] if j2>j1 else ''
            if not re.search(r'\w',x+y): continue
            ch.append((x,y,o[max(0,po[i1][0]-25 if i1<len(po) else 0):po[i1][0] if i1<len(po) else 0]))
        N.append((mk+' ' if mk else '')+w)
        if ch: out.append((a['so'],k,'S%d %.2f'%(s,q),ch))
    a['vb']=N
json.dump(r,open('dl08.json','w'),ensure_ascii=False); json.dump([out,thieu],open('dl08.log.json','w'),ensure_ascii=False)
print(len(out),len(thieu))
for x in out:
    if x[2] in('BỎ',): continue
    if x[2]=='GIỮ': print(*x); continue
# ---- dựng bản cuối
r=json.load(open('w4it/nd-08-2015.truoc.json')); d,l=kh08.chay(r)
AA={a['so']:a for a in r['dieu']}
for a in r['dieu']:
    g=a.pop('goc',{}); V=a['vb']; N=[]
    for k,t in enumerate(V):
        if k not in g:
            G=gram(t); n=[gram(S[g[q][0]][1][g[q][1]][1]) for q in (k-1,k+1) if q in g]
            if len(G)>3 and any(len(G&x)>.75*len(G) for x in n): continue
            N.append(t); continue
        s,j,q=g[k]; mk,w=S[s][1][j]; m,o=kh08.tach(t)
        if s==0:
            po=[(y.start(),y.end()) for y in W.finditer(o)]; pw=[(y.start(),y.end()) for y in W.finditer(w)]; f=''; last=0
            A=W.findall(o);B=W.findall(w)
            for op,i1,i2,j1,j2 in difflib.SequenceMatcher(None,[kd(x) for x in A],[kd(x) for x in B],False).get_opcodes():
                if op=='equal': continue
                x=o[po[i1][0]:po[i2-1][1]] if i2>i1 else ''; y=w[pw[j1][0]:pw[j2-1][1]] if j2>j1 else ''
                if y in('Tổng','Chi cục') and x in ('','Đội'): f+=w[last:pw[j1][0]]+x; last=pw[j2-1][1]+(0 if x else 1)
            w=f+w[last:]
            w=re.sub(r'(?<=[a-zà-ỹ] )cục trưởng Cục Hải quan','Cục trưởng Cục Hải quan',w)
        N.append((mk+' ' if mk else '')+w)
    a['vb']=N
def dat(so,ten,vb,sau):
    a=dict(AA[sau]); a.update(so=so,ten=ten,vb=vb,ct=[]); k=[z for z,x in enumerate(r['dieu']) if x['so']==sau][0]; r['dieu'].insert(k+1,a); AA[so]=a
def thay(so,dau,moi):
    V=AA[so]['vb']; k=[z for z,x in enumerate(V) if x.startswith(dau)]; assert len(k)==1,(so,dau,k)
    if moi is None: del V[k[0]]
    else: V[k[0]]=moi if moi.endswith(chr(0)) else moi+V[k[0]][len(dau):]; V[k[0]]=V[k[0]].replace('\0','')
AA['2']['vb']=AA['2']['vb'][:4]
AA['54']['vb']=[]; dat('55','(được bãi bỏ)',[],'54'); dat('55a','(được bãi bỏ)',[],'55'); AA['78']['vb']=[]
k=[z for z,x in enumerate(AA['104']['vb']) if 'Điều 104a' in x][0]; v=AA['104']['vb'][k+1:]; AA['104']['vb']=AA['104']['vb'][:k]
dat('104a','Trang bị phương tiện phục vụ phòng, chống buôn lậu, vận chuyển trái phép hàng hóa qua biên giới',v,'104')
W0=S[0][1]; k=[z for z,x in enumerate(W0) if x[1].startswith('Điều 110.')][0]
dat('110','Hiệu lực thi hành của Nghị định',[(m+' ' if m else '')+b for m,b in W0[k+1:k+4]],'109')
AA['110'].update(ch='Chương IX',chT='ĐIỀU KHOẢN THI HÀNH',mu='',muT=''); r['pl']=[]
json.dump(r,open('dl08.json','w'),ensure_ascii=False)
print([x[:60] for x in AA['110']['vb']],[x[:50] for x in v])
for a in r['dieu']:
    for i,x in enumerate(a['vb']):
        if re.search(r'Chi cục trưởng Chi cục Hải quan(?! khu)|Chi cục Hải quan(?! khu)|Cục Hải quan tỉnh|Tổng cục|cục trưởng',x): print(a['so'],i,[x[max(0,m.start()-25):m.end()+25] for m in re.finditer(r'Chi cục Hải quan(?! khu)|Cục Hải quan tỉnh|Tổng cục|(?<!Chi )cục trưởng',x)])
# ---- sửa tay
def the(so,c,d):
    n=0; V=AA[so]['vb']
    for z,x in enumerate(V):
        if c in x: V[z]=x.replace(c,d); n+=1
    assert n,(so,c)
for so in ('13','24'): the(so,'cục trưởng cục Hải quan','Cục trưởng Cục Hải quan') if any('cục trưởng cục' in x for x in AA[so]['vb']) else 0
the('24','Tổng cục Hải quan','Cục Hải quan')
the('17','theo quy định tại Khoản 1 Điều 26','theo quy định tại Điều 26'); the('19',' ban hành trước ngày hiệu lực của Nghị định này',' ban hành')
the('26','Chi cục trưởng Chi cục Hải quan','Đội trưởng Hải quan'); the('29','Chi cục trưởng Chi cục Hải quan','Đội trưởng Hải quan')
the('40','Cục trưởng Cục Hải quan tỉnh, thành phố','Chi cục trưởng Chi cục Hải quan khu vực')
the('88','Chi cục Hải quan','Hải quan')
thay('20','là.?° ','1a. '); 
V=AA['34']['vb']; k=[z for z,x in enumerate(V) if x.startswith('a) Bố trí')][0]
V[k]='a) Bố trí khu vực lưu giữ riêng hàng hóa xuất khẩu, nhập khẩu, quá cảnh và hàng hóa nhập khẩu quá 90 ngày kể từ ngày đến cửa khẩu nhưng không có người đến nhận; hàng hóa vi phạm pháp luật hải quan;'
for so,c in (('35','A F1'),('48','ra nước ngoài'),('64',', Hãng'),('68','Thuyền trưởng'),('91','quản, kiểm'),('25','hành Luật'),('111','BỘ TÀI')):
    V=AA[so]['vb']; V[:]=[x for x in V if not x.startswith(c)]
T={}
for f,P in S:
    for m,b in P:
        q=re.match(r'[“"]?Điều (\d+[a-zđ]?)\. ?(.{4,})',b)
        if q: T.setdefault(q[1],[]).append(q[2].rstrip('” .'))
for a in r['dieu']:
    if 'bãi bỏ' in a['ten']: a['ten']='(được bãi bỏ)'; continue
    c=T.get(a['so'],[]); 
    if not c: print('? tên',a['so'],a['ten']); continue
    b=max(c,key=lambda y:difflib.SequenceMatcher(None,kd(a['ten']),kd(y)).ratio()); q=difflib.SequenceMatcher(None,kd(a['ten']),kd(b)).ratio()
    if q<.97: print('tên',a['so'],round(q,2),a['ten'],'⇒',b)
    if q>.7: a['ten']=b
for a in r['dieu']:
    a.pop('ct',0); a['vb']=[re.sub(r'\s+',' ',x).strip().replace('” (được','(được') for x in a['vb'] if x.strip()]
    for z,x in enumerate(a['vb']):
        a['vb'][z]=re.sub(r'”?[.;]?$',lambda m:m[0] if '“' in x else m[0].replace('”',''),x)
# mạch ký hiệu
def mach(a):
    o=[];n=0;d='';L='abcdđeghiklmnopqrstuvxy'
    for z,x in enumerate(a['vb']):
        m=kh08.tach(x)[0]
        if re.fullmatch(r'\d+\.',m):
            if int(m[:-1])!=n+1: o.append((z,m,x[:50]))
            n=int(m[:-1]);d=''
        elif re.fullmatch(r'[a-zđ]\)',m):
            if L.find(m[0])!=(L.find(d)+1 if d else 0): o.append((z,m,x[:50]))
            d=m[0];e=0
        elif re.match(r'[a-zđ]\.\d',m):
            q=int(re.search(r'\d+',m)[0])
            if m[0]!=d or q!=e+1: o.append((z,m,x[:50]))
            e=q
        elif m: o.append((z,m,x[:50]))
    return o
for a in r['dieu']:
    q=mach(a)
    if q: print('mạch',a['so'],q)
json.dump(r,open('dl08.json','w'),ensure_ascii=False)
def chen(so,sau,moi):
    V=AA[so]['vb']; k=[z for z,x in enumerate(V) if x.startswith(sau)]; assert len(k)==1,(so,sau,k); V.insert(k[0]+1,moi)
chen('5','b) Tài sản di chuyển','c) Hàng hóa của cá nhân được hưởng quyền ưu đãi miễn trừ;')
chen('43','Trường hợp cảng đích ghi','a.2) Đối với phương thức vận tải đường sắt là ga đường sắt liên vận quốc tế ở biên giới;')
chen('11','Cục Hải quan tiến hành thẩm định','a) Thẩm định:'); thay('107','b) Vật dụng',None)
for a in r['dieu']:
    if mach(a): print('MẠCH',a['so'],mach(a))
r['warn']=[]; json.dump(r,open('w4/nd-08-2015.json','w'),ensure_ascii=False); print('GHI',len(r['dieu']),sum(len(a['vb']) for a in r['dieu']))
V=AA['67']['vb']; k=[z for z,x in enumerate(V) if x.startswith('a) Trên cơ sở thông tin khai')][0]
V[k]=[ (m+' '+b) for f,P in S for m,b in P if b.startswith('Trên cơ sở thông tin khai hồ sơ hải quan đối với tàu biển')][0]; del V[k+1]
thay('40','2. Đội trưởng','2. Đội trưởng Hải quan thực hiện kiểm tra theo quyết định của Chi cục trưởng Chi cục Hải quan khu vực.\0')
def bo(so,dau):
    V=AA[so]['vb']; k=[z for z,x in enumerate(V) if x.startswith(dau)]; print('bỏ',so,dau,len(k))
    for z in k[::-1]: del V[z]
bo('10','hàng hoá;'); bo('10','ngày (24/24'); bo('10','h b.5)')
for so,c in (('10','b.4'),('10','b.5'),('10','b.3'),('50','5.'),('29','2.'),('29','1.'),('29','3.'),('20','1a'),('25','2.')):
    for z,x in enumerate(AA[so]['vb']):
        if x.startswith(c): print(so,z,x[:400])
json.dump(r,open('w4/nd-08-2015.json','w'),ensure_ascii=False)
thay('29','2. Thẩm quyền','2. Thẩm quyền quyết định hình thức, mức độ kiểm tra thực tế hàng hóa:\0'); thay('50','5. 1mi','5. Thủ')
for a in r['dieu']:
    for z,x in enumerate(a['vb']):
        if re.search(r'có hiệu lực thi hành từ ngày|Cụm từ|[\[\]|\'"#£`^]|\b\d[a-z]{2,}',x): print('NGHI',a['so'],z,x[:150])
json.dump(r,open('w4/nd-08-2015.json','w'),ensure_ascii=False); print('CUOI')
