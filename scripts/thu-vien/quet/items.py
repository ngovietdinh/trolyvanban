# Dòng chữ nhận dạng → đoạn (items) cho parse.split
import re,os,json,statistics as st,glob,unicodedata
import fuse
LET='abcdđeghiklmnopqrstuvxy'
FIXL={'ø':'g','0':'o','1':'i','q':'q','9':'g','ð':'đ','đ':'đ','ä':'a','â':'a','ă':'a','€':'e','ê':'e','c':'c','©':'c','6':'b','ö':'ô','8':'g','ơ':'o','ô':'o','j':'i','!':'i','|':'l'}
def words(lm,b,use=True):
    c='fw/%s.json'%b; src=['fuse.py','ocr/%s.f.tsv'%b]+[x for x in ['ocr/%s.v.json'%b] if os.path.exists(x)]
    if use and os.path.exists(c) and os.path.getmtime(c)>max(map(os.path.getmtime,src)): return json.load(open(c))
    P=fuse.page(lm,b,use)
    if use: json.dump(P,open(c+'.tmp%d'%os.getpid(),'w'),ensure_ascii=False); os.rename(c+'.tmp%d'%os.getpid(),c)
    return P
def lines(lm,b,use=True):
    R=[]
    for l in words(lm,b,use):
        l=[w for w in l if w[6].strip()]
        if l and len(l[0][5])<=4 and (not l[0][5][-1].isalnum() or len(l[0][5])<=2): l=[l[0][:6]+[l[0][5]]]+l[1:]
        dau=lambda w:len(w[6])>1 and w[6][-1] in '.,)}]'
        rac=lambda w:not dau(w) and (not any(c.isalnum() for c in w[6]) and (w[4]<70 or w[6][0] not in '-–+"“”') or (len(w[6])<=2 and w[4]<25 and w[2]<40))
        while l and rac(l[0]): l=l[1:]
        while l and rac(l[-1]) and l[-1][6] not in ('.',';',':',','): l=l[:-1]
        if not l: continue
        x0=min(w[0] for w in l); x1=max(w[0]+w[2] for w in l); y0=min(w[1] for w in l); y1=max(w[1]+w[3] for w in l)
        R.append({'x0':x0,'x1':x1,'y0':y0,'y1':y1,'h':st.median(w[3] for w in l),'t':' '.join(w[6] for w in l),'cf':st.mean(w[4] for w in l),'n':len(l)})
    R.sort(key=lambda r:r['y0'])
    # gộp mảnh cùng dòng
    G=[]
    for r in R:
        if G and (min(G[-1]['x1'],r['x1'])-max(G[-1]['x0'],r['x0'])<60) and min(G[-1]['y1'],r['y1'])-max(G[-1]['y0'],r['y0'])>.6*min(G[-1]['y1']-G[-1]['y0'],r['y1']-r['y0']) :
            g=G[-1]; a,c=(g,r) if g['x0']<=r['x0'] else (r,g)
            gap=c['x0']-a['x1']
            g.update(t=a['t']+('   ' if gap>120 else ' ')+c['t'],x0=min(g['x0'],r['x0']),x1=max(g['x1'],r['x1']),y0=min(g['y0'],r['y0']),y1=max(g['y1'],r['y1']),cf=min(g['cf'],r['cf']),n=g['n']+r['n'])
        else: G.append(r)
    if use is not None: sofix(b,G)
    return G
KD=lambda w:re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFD',w.lower().replace('đ','d')).encode('ascii','ignore').decode())
TK={'dieu','diem','khoan','han','qua','ngay','thang','nam','so','tu','la','va','den','trong','du','duoi','truoc','muc','chuong','gom','cac','lan','voi','hoac','toi','thu','bang','con','ky'}
SOF=[]
def sofix(b,G):
    """Chữ số viện dẫn, thời hạn, số tiền: lấy theo VietOCR khi hai bộ đọc khác nhau; ghi SOF để soát lại."""
    import difflib
    try: V=json.load(open('ocr/%s.v.json'%b))
    except FileNotFoundError: return
    for g in G:
        VV=sorted([(min(q[0] for q in bx),vt) for _,bx,vt,cf in V if bx and cf>=.72 and g['y0']-4<=(min(q[1] for q in bx)+max(q[1]+q[3] for q in bx))/2<=g['y1']+4])
        for _,vt in VV:
            A=g['t'].split(); C=vt.split()
            sm=difflib.SequenceMatcher(None,[KD(w) for w in A],[KD(w) for w in C],autojunk=False)
            D=[]
            for op,i1,i2,j1,j2 in sm.get_opcodes():
                if op=='insert' and j2-j1==1 and j1 and re.fullmatch(r'\d{1,3}',C[j1]) and KD(C[j1-1])=='khoan' and i1 and i1<len(A) and KD(A[i1-1])=='khoan' and KD(A[i1])=='dieu': D.append((i1,i1,j1)); continue
                if op!='replace': continue
                if i2-i1==j2-j1: D+=[(i,i+1,j1+i-i1) for i in range(i1,i2)]
                elif j2-j1==1: D.append((i1,i2,j1))
            for i1,i2,j in reversed(D):
                v=C[j].strip('.,;:)'); a=' '.join(A[i1:i2])
                if i1==i2: A[i1:i1]=[v]; continue
                if i1==0 or j==0: continue
                m=re.match(r'^(\W*)(.*?)([.,;:)]*)$',a); x=m[2]; ps=KD(A[i1-1])
                so=re.fullmatch(r'\d{1,3}',v) and (ps in TK or ps.isdigit()) and len(x)<=6 and int(v)>0
                tien=re.fullmatch(r'\d{1,3}(\.\d{3})+',v) and re.search(r'\d',x) and not re.fullmatch(r'\d{1,3}(\.\d{3})+',x)
                vso=re.match(r'^(\d{1,3})(/(?:19|20)\d\d.*)$',v); xso=re.match(r'^(\S{1,4}?)(/\d{4}.*)$',x)
                if vso and xso and vso[1]!=xso[1] and vso[2][:5]==xso[2][:5] and len(vso[1])>=len(re.sub(r'\D','',xso[1])):
                    SOF_((b,' '.join(A[max(0,i1-4):i2+3]),x,vso[1]+xso[2])); A[i1:i2]=[m[1]+vso[1]+xso[2]+m[3]]; continue
                nam=re.fullmatch(r'(19|20)\d\d',v) and ps=='nam'
                if x==v or not(so or tien or nam): continue
                hop=bool(re.fullmatch(r'\d{1,4}',x)) or (tien is None and re.search(r'[a-zđ]{3,}',x))
                if re.fullmatch(r'\D{3,}',x) and KD(x).isalpha() and len(x)>3: continue
                if ps in('la','va','hoac','voi','cac','den','trong','tu','gom','con','bang') and not re.search(r'\d',x) and re.fullmatch(r'[a-zà-ỹđ]{2,}',x): continue
                if hop: SOF_((b,' '.join(A[max(0,i1-4):i2+3]),x,v))
                A[i1:i2]=[m[1].strip('[|]!¡') +v+m[3]]
            g['t']=' '.join(A) if '   ' not in g['t'] else g['t']
def sua(t):
    t=re.sub(r'(?<=/20[12]\d/)[QO0][HN][I1l]?([5-6])\b',lambda m:'QH1'+m[1],t); t=re.sub(r'(?<=/)QH[I1l]{2}\b','QH11',t); t=re.sub(r'(?<=/20[12]\d/)N[ĐDÐ]-?[CG]P\b','NĐ-CP',t)
    t=re.sub(r'\b([Bb])ởi sung\b',r'\1ổ sung',t); t=re.sub(r'\b([Tt])hì (?=trường|phần|xã|trấn)',r'\1hị ',t)
    t=re.sub(r'(khoản|điểm|Điều|số|ngày|tháng|và|,)( +)[Il]([0-9Il]?)(?=[ ,.;/])(?! *\))',lambda m:m[1]+m[2]+'1'+m[3].replace('I','1').replace('l','1') if m[1]!='điểm' else m[0],t)
    t=re.sub(r'\((nếu có|kèm theo|sau đây[^()]{0,60})[\]}]',r'(\1)',t); t=re.sub(r'(khoản|điểm \S khoản|Điều|số|và) [|\]\[!](?= (?:Điều|và|của|khoản))',r'\1 1',t); t=re.sub(r'\b(Điều|Điểm) [|\]\[IlL](?: ?)(\d\d)\b',r'Điều 1\2',t); t=re.sub(r'(?<=[ ,])[\[|IlL](\d)(?= (?:ngày|tháng|giờ|năm)\b)',r'1\1',t); t=re.sub(r'(?<= )[ØøúÚũŨUOD](\d)(?= (?:ngày|tháng|giờ|năm)\b)',r'0\1',t)
    t=re.sub(r'\b(?:Lly|Ly|Ủỷ|Uỷ|Ùy|Úy) ban\b','Ủy ban',t); t=re.sub(r'\b[EB][lt]([ưuữ]?ữ|am)\b',lambda m:'giam' if m[1]=='am' else 'giữ',t); t=re.sub(r'\bH[ịỊ] (hại|cáo|can|đơn)',r'Bị \1',t); t=re.sub(r'\bkhiếu nại, tổ c[áảã]o\b','khiếu nại, tố cáo',t); t=re.sub(r'\bĐiều n[aảạà]y\b','Điều này',t); t=re.sub(r'\bBộ luật n[aảạà]y\b','Bộ luật này',t); t=re.sub(r'\bdẫn đ[ắâă]t, tạm','dẫn độ, tạm',t)
    t=re.sub(r'^(["“‘]?)[lI|][aàáạâ](?=[.,)] ?[A-ZĐÀÁẢÃẠÂÊÔƠƯỨỦỐỘ“])',r'\g<1>1a',t); t=re.sub(r'\b(khoản|Điều|điểm \S khoản) l[aàáạâ]\b',r'\1 1a',t)
    t=re.sub(r'(?<=/20[12]\d/)(?:GHI|QHI|Q[HN]|OH|0H)(1?[3-6]|I[3-6])\b',lambda m:'QH1'+m[1][-1],t); t=re.sub(r'(?<=/N[ĐDQ]-)(?:ŒP|CTP|€P|GP|CPP|ŒC?P)\b','CP',t); t=re.sub(r'\b(Điều|khoản|tháng|điều|và|,) §(?!\d)',r'\1 8',t); t=re.sub(r'§(?=\d)','8',t)
    t=re.sub(r'(?<=[a-zđ] và )¡(?= khoản)|(?<=, )¡(?=[ ,])','i',t); t=re.sub(r'\b[ØøGg][1i]?(?:ao|có|1ao|1có)(?= nhiệm vụ)','giao',t)
    t=re.sub(r'\bngày [lIJL|\]](\d) tháng',r'ngày 1\1 tháng',t); t=re.sub(r'\btháng (0?)[lIO!\[\]|](?=[l!\]I]?( |$|[.,;]))',lambda m:'tháng '+(m[1] or '')+'1',t); t=re.sub(r'\btháng 01[l!\]I]','tháng 01',t); t=re.sub(r'\bngày 0[!\[\]lI]','ngày 01',t)
    t=re.sub(r'\b(Điểm|Điều) (?=[LIl]?\d)','Điều ',t); t=re.sub(r'\b(Điều|khoản) [LIl](\d)\b',r'\1 1\2',t); t=re.sub(r'\bkhoản L\b','khoản 1',t); t=re.sub(r'\bkhoản S\b','khoản 5',t); t=re.sub(r'\bĐiều L(\d)',r'Điều 1\1',t); t=re.sub(r'\b(Điều|khoản) [¡!](?=[ ,;.])',r'\1 1',t)
    t=re.sub(r'\bChương (?:IH|HI|HH|IIl|IHI)\b','Chương III',t)
    t=re.sub(r'\bkhóan\b','khoản',t); t=re.sub(r'\s*_{1,}\s*',' ',t); t=re.sub(r'\s+([,;:.)])',r'\1',t)
    return re.sub(r' {2,}',' ',t).strip()
def noise(r):
    t=r['t']; al=sum(c.isalnum() for c in t)
    return al<=1 or (al/len(t.replace(' ',''))<.5) or (r['cf']<35 and al<12)
CTD=re.compile(r'^\W*\S{0,5}? ?((?:Điều|Khoản|Điểm|Mục|Chương|Đoạn|Cụm từ|Từ|Tên|Phụ lục|Mẫu|Nội dung|Quy định|Điêu|Khoån|Điêm|Mẫu số)\b(?! ?\d+[.]).{0,60}\b(?:được|bao gồm|bị)\b ?.{0,60}(?:bãi bỏ|sửa đổi|bổ sung|thay thế|thay|theo quy định|đính chính|hết hiệu))')
def SOF_(e):
    if re.search(r"\.000",e[3]) and ".000" not in e[2]: return
    SOF.append(e)
def build(lm,i,pages,use=True,hn=False):
    P=[]; FT=[]
    for p in pages:
        L=[r for r in lines(lm,'%s-%03d'%(i,p),use) if not noise(r)]
        while L and L[0]['y0']<330 and L[0]['x1']-L[0]['x0']<150 and L[0]['x0']>900: L=L[1:]
        P.append((p,L))
    if hn:
        # chú thích cuối trang của bản hợp nhất: chữ nhỏ nên số chữ trên một đơn vị dài cao hơn thân bài
        D=lambda r:len(r['t'])/(r['x1']-r['x0']); dm=st.median(D(r) for p,L in P for r in L if r['x1']-r['x0']>1500)
        for q,(p,L) in enumerate(P):
            k=len(L)
            for j in range(len(L)-1,-1,-1):
                r=L[j]
                if r['x1']-r['x0']>1300:
                    if D(r)<dm*1.1: break
                    k=j
                elif D(r)<dm*1.02 and j<k-1: break
            # dòng mở đầu bằng "Điều này được sửa đổi…": chắc chắn là chú thích
            c=[j for j,r in enumerate(L) if CTD.match(r['t']) and r['y0']>1500]
            if c and c[0]<k: k=c[0]
            # dòng đầu của chú thích có thể ngắn
            if k<len(L) and any(r['x1']-r['x0']>1300 for r in L[k:]):
                f=''
                for r in L[k:]:
                    t=sua(r['t']); f+=('\n' if f and (re.match(r'^\d{1,3} ?[A-ZĐ]',t) or CTD.match(t)) else ' ')+t
                FT.append((p,[(CTD.match(z) and z[CTD.match(z).start(1):]) or re.sub(r'^[\d\'"“*]{1,3} ?(?=[A-ZĐ“])','',z.strip()) for z in f.strip().split('\n')])); P[q]=(p,L[:k])
    build.ft=FT
    X=[r['x0'] for p,L in P for r in L if r['x1']-r['x0']>1300]; X1=[r['x1'] for p,L in P for r in L if r['x1']-r['x0']>1300]
    gl=st.quantiles(X,n=10)[1]
    IT=[];cur=None;prev=None
    for p,L in P:
        W=[r for r in L if r['x1']-r['x0']>1300]
        # lề trái: cụm x0 nhỏ nhất có từ 2 dòng; trang toàn dòng thụt đầu thì suy từ lề chung
        xs=sorted(r['x0'] for r in L if r['x1']-r['x0']>250)
        left=next((st.median([y for y in xs if x<=y<=x+30]) for x in xs if sum(x<=y<=x+30 for y in xs)>=2),gl)
        if left>gl+90: left=gl
        right=st.quantiles([r['x1'] for r in W],n=10)[8] if len(W)>4 else st.quantiles(X1,n=10)[8]
        for r in L:
            t=r['t'].strip(); ind=r['x0']-left; mid=abs((r['x0']+r['x1'])/2-(left+right)/2); wd=r['x1']-r['x0']
            cen=ind>130 and mid<90 and right-r['x1']>110 and not (abs(ind-150)<25 and (t[-1] in '.,;:' or re.match(r'\S{1,3}[.,)}\]] ',t)) and not re.match(r'(Chương|CHƯƠNG|Mục|MỤC|Phần|PHẦN)\b',t))
            new=cur is None or cen!=cur['c'] or (not cen and ind>45) or (not cen and prev and right-prev['x1']>160 and re.search(r'[.;:]$',prev['t'])) or (not cen and prev and ind>-25 and re.search(r'[.;:]$',prev['t'].strip()) and right-prev['x1']>60 and re.match(r'(\d{1,2}[.,]|[a-zđ][)}]) ?\S',t))
            if cen and cur is not None and cur['c'] and (re.match(r'(Chương|CHƯƠNG|Mục|MỤC|Phần|PHẦN|PHỤ LỤC|Phụ lục|Mẫu)\b',t) or cur['t'].isupper()!=t.isupper()): new=True
            if new:
                cur={'t':t,'b':False,'c':cen,'fn':[],'p':p,'ind':ind,'cf':r['cf']}; IT.append(cur)
            else: cur['t']+=(' ' if not cur['t'].endswith('-') or cur['t'].endswith(' -') else '')+t; cur['cf']=min(cur['cf'],r['cf'])
            prev=r
    return IT
Q={'g':'gøqs9ọợ8','đ':'dđðd','d':'dđ','i':'i1l!íìj','l':'l1i|!í[','o':'o0ø6','e':'eêéè€','a':'aâăáàä','h':'hn','n':'nñh','k':'k','m':'m','b':'bh6','c':'cẹce€£©','p':'pø','q':'qg','r':'r','s':'s','t':'tf','u':'u','v':'vy','x':'x','y':'yv'}
CONF=[set(x) for x in ('35','38','56','58','68','17','36','89','39','23','27','14','47','06','69','59')]
def khac(v,n):
    a,b=str(v),str(n)
    if a==b: return 0
    if len(a)==len(b) and sum(x!=y for x,y in zip(a,b))==1: return .5 if any({x,y} in CONF for x,y in zip(a,b) if x!=y) else .9
    if len(a)>len(b) and a.endswith(b): return .5
    return 1.2
def day(W,gia,yeu,toi):
    """Gán số thứ tự tăng dần cho các đoạn có dấu mục. W: (loại, giá trị); loại N chắc, w yếu. Quy hoạch động theo số vừa gán."""
    S={0:(0,None)}; T=[]
    for loai,v in W:
        R={}
        def dat(n,c,k,g):
            if n not in R or c<R[n][0]: R[n]=(c,k,g)
        for k,(c,_) in S.items():
            dat(k,c+(2 if loai=='N' else yeu(v)),k,0)
            for n in range(k+1,min(k+7,toi)+1): dat(n,c+.8*(n-k-1)+(gia(v,n) if loai=='N' else .25),k,n)
            if k and loai=='N': dat(1,c+2.2+gia(v,1),k,1)
        T.append(R); S={n:(r[0],None) for n,r in R.items()}
    if not T: return []
    k=min(T[-1],key=lambda n:T[-1][n][0]); O=[]
    for R in reversed(T): _,pk,g=R[k]; O.append(g); k=pk
    return O[::-1]
YEU=re.compile(r'^(\S{1,4}[.,:]|\S{1,3}) ?([ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ].*)$')
def yeu_(t):
    """Đoạn có dấu số hỏng ở đầu: «L. Khi…», «lệ Yêu cầu…», «11Làm…»."""
    m=re.match(r'^(\d{1,2}|[^\w\s]{1,3})([ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ][^A-Z].*)$',t) or re.match(r'^(?:\W{1,3} )?(\S{1,4}[.,:-]) +(\S.*)$',t) or re.match(r'^(\S{1,3}) ([ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ].*)$',t)
    if not m or not (m[2][0].isupper() or m[1] in ('I.','L.')): return None
    a=m[1]
    if a[-1] in '.,:-' and (len(a)<=3 or not a[:-1].isalpha()): return a,m[2],.8
    if not a.isalpha() or (a.islower() and len(a)<=3 and a not in('và','là','do','có','ở','từ','bị','về','tại')): return a,m[2],.5
    return None
def soma(b,log):
    """Số khoản và chữ điểm trong một điều (văn bản không phải luật sửa đổi)."""
    # điểm bị đọc thành số khoản: a) … 2. … c)
    for j in range(1,len(b)-1):
        x,y,z=b[j-1],b[j],b[j+1]
        if y['k']=='N' and x['k']=='L' and z['k']=='L' and x['v'] in LET and LET.index(x['v'])+2<len(LET) and (z['v']==LET[LET.index(x['v'])+2] or z['v'][:1] in Q.get(LET[LET.index(x['v'])+2],'')) and z['v']!='a': y['k']='L'; y['v']=LET[LET.index(x['v'])+1]
        elif y['k']=='N' and x['k']=='L' and z['k']=='L' and x['v'] in LET and len(z['v'])==1 and z['v']!='a' and int(y['v'] if y['v'].isdigit() else 0)!=max([int(q['v']) for q in b[:j] if q['k']=='N' and q['v'].isdigit()] or [0])+1 and re.search(r'[;.]$',x['t']) and not y['t'].endswith(':'): y['k']='L'; y['v']=LET[min(LET.index(x['v'])+1,len(LET)-1)]
    W=[]
    for x in b:
        if x['k']=='N': W.append((x,'N',int(x['v']) if x['v'].isdigit() else 0,x['r']))
        elif x['k'] in ('?','','C') and not re.match('(Chương|Mục)',x['t']):
            y=yeu_(x['t'])
            if y: W.append((x,'w',y[2],y[1]))
    O=day([(a,v) for _,a,v,_ in W],lambda v,n:khac(v,n) if v else .4,lambda v:v,60)
    if sum(1 for g in O if g)==1 and not any(a=='N' for _,a,_,_ in W): O=[0]*len(O)
    for (x,a,v,r),n in zip(W,O):
        if not n: continue
        if a!='N' or v!=n: log.append((x['t'][:24],n))
        x['t']='%d. %s'%(n,r); x['k']='N'; x['b']=False; x['c']=False
    # thiếu một số, giữa hai số liền mạch có đúng một đoạn "… sau đây:" → đoạn đó mang số thiếu
    tr=0; giua=[]
    for x in b:
        if x['k']=='N' and re.match(r'\d+\. ',x['t']):
            n=int(x['t'].split('.')[0])
            C=[y for y in giua if y['t'].endswith(':')]
            if n==tr+2 and tr and len(C)==1:
                y=C[0]; log.append((y['t'][:24],n-1)); r=y.get('r') if y['k'] in('L','?') else y['t']; y.update(t='%d. %s'%(n-1,r[:1].upper()+r[1:]),k='N',b=False,c=False)
            tr=n; giua=[]
        else: giua.append(x)
    G=[[]]
    for x in b:
        if x['k']=='N': G.append([x])
        elif x['k']!='C' or re.match(r'^\S{1,2}[)}]',x['t']): G[-1].append(x)
    for g in G:
        W=[]
        for j,x in enumerate(g):
            if x['k']=='N': continue
            if x['k']=='C':
                m=re.match(r'^(\S{1,2})[)}]\s*(\S.*)$',x['t']); x.update(k='L',v=m[1].lower(),r=m[2])
            if x['k']=='L': W.append((x,'N',x['v'],x['r']))
            elif x['k']=='?' : W.append((x,'w',.5 if len(x['v'])<=2 and x['v'] not in('do','có','ở') else 0,x['r']))
            elif j and g[j-1]['t'].endswith(':') and j+1<len(g) and g[j+1]['k']=='L' and not any(y['k']=='L' for y in g[:j]): W.append((x,'w',0,x['t']))
        if not any(a=='N' for _,a,_,_ in W): continue
        gia=lambda v,n:0 if v==LET[n-1] else .3 if v[:1] in Q.get(LET[n-1],'') else 1 if v in LET else .4
        O=day([(a,v) for _,a,v,_ in W],gia,lambda v:v,len(LET))
        for (x,a,v,r),n in zip(W,O):
            if not n: continue
            if a!='N' or v!=LET[n-1]: log.append((x['t'][:24],LET[n-1]))
            x['t']=LET[n-1]+') '+r; x['k']='L'; x['b']=False; x['c']=False
def lap(b,log):
    """Số còn thiếu giữa hai số liền mạch: nếu giữa chúng chỉ có đúng một đoạn không dấu thì đoạn đó mang số thiếu."""
    bo=lambda t:re.sub(r'^(?:[^\w"“(]+|\S{1,2}[.,)}\-] ?|[a-zà-ỹ]\S?(?= [A-ZĐ])|(?=\w*\W)[^\s()“"]{1,3}(?= )) *','',t) if not re.match(r'[-–+] ',t) else t
    so=lambda x:int(re.match(r'\d+',x['t'])[0]) if x['k']=='N' else 0
    tr=0; giua=[]
    for x in list(b):
        n=so(x)
        if n:
            if n==tr+2 and giua:
                C=giua[:1] if tr==0 else giua if len(giua)==1 else []
                for y in C: log.append((y['t'][:24],n-1)); r=bo(y['t']); y.update(t='%d. %s'%(n-1,r[:1].upper()+r[1:]),k='N',b=False,c=False)
            tr=n; giua=[]
        elif x['k'] in('','?') and len(x['t'])>15: giua.append(x)
    ex=0; giua=[]
    for x in b:
        if x['k']=='N': ex=0; giua=[]
        elif x['k']=='L':
            v=x['t'][:1]; n=LET.index(v) if v in LET else -1
            if n==ex+1 and giua and (len(giua)==1 or ex==0):
                y=giua[-1] if ex==0 else giua[0]
                if ex or b.index(y)==b.index(x)-1: log.append((y['t'][:24],LET[ex])); r=bo(y['t']); y.update(t='%s) %s'%(LET[ex],r[:1].upper()+r[1:]),k='L',b=False,c=False)
            ex=n+1; giua=[]
        elif x['k'] in('','?') and not (ex==0 and x['t'].endswith(':')): giua.append(x)
    for x in b:
        if x['k'] in('','?'): x['t']=re.sub(r'^[^\w"“(+–-]+(?=\w)','',x['t'])
def lists(IT,sd=False):
    """Sửa ký hiệu đầu khoản, điểm theo mạch thứ tự: g bị đọc thành ø, đ thành d, 2 thành 3…"""
    log=[]
    I2=[]
    for x in IT:
        m=re.match(r'^(\S*\s*[ĐDH][iì][êềểễệế]u \d+[.,:] .{5,300}?[^,;:]) ?[—–-]? ?(?<!khoản )(?<!Điều )1[.,] ?([A-ZĐ].*)$',x['t'])
        if m and not x['c']: I2+=[dict(x,t=m[1]),dict(x,t='1. '+m[2])]
        else: I2.append(x)
    IT[:]=I2
    so=lambda x:(lambda m:int(m[1]) if m and not x['c'] else None)(re.match(r'^Điều (\d+)[.,] ',x['t']))
    co={so(x) for x in IT}; I2=[]; last=0
    for x in IT:
        n=so(x)
        if n: last=n if n==last+1 or n==last+2 else last
        m=None if n and n!=last else re.match(r'^(.{12,}?[^\s]) Điều %d[.] ([A-ZĐ].*)$'%(last+1),x['t'])
        if m and not sd and last+1 not in co and not re.search(r'(tại|theo|và|của|khoản \d+|quy định)$',m[1]):
            m2=re.match(r'^(.*?[^,;:.]) ?[.]? ?1 ?[.,] ?([A-ZĐ].*)$',m[2]); I2.append(dict(x,t=re.sub(r',$','.',m[1]))); last+=1
            I2+=[dict(x,t='Điều %d. %s'%(last,m2[1])),dict(x,t='1. '+m2[2])] if m2 else [dict(x,t='Điều %d. %s'%(last,m[2]))]
        else: I2.append(x)
    IT[:]=I2; truoc=0
    # đoạn bị cắt ở chỗ sang trang: dòng sau bắt đầu bằng chữ thường, dòng trước chưa hết câu
    I2=[]
    for x in IT:
        if I2 and not x['c'] and not I2[-1]['c'] and re.match(r'[a-zà-ỹđ]{2,} [a-zà-ỹđ]{2,}',x['t']) and not re.match(r'\S{1,2} [A-ZĐ]',x['t']) and re.search(r'[^.;:!?”"]$',I2[-1]['t'].strip()): I2[-1]=dict(I2[-1],t=I2[-1]['t']+' '+x['t'])
        else: I2.append(x)
    IT[:]=I2
    for x in IT:
        t=sua(x['t']); t=re.sub(r'^[„‚"“_—–-]+ ?(?=\d{1,2}[.,] )','',t); t=re.sub(r'^\S{0,2} ?H?[ĐDH]?[iì][êềểễệế]u(?= \d+[.,] [A-ZĐ])','Điều',t); t=re.sub(r'^(Diều|Điêu|Điểu|Điệu|điều|Điễu|Diêu|Điều)(?=\s+\d+[a-zđ]?\s*[.,:]\s+[ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ“"])','Điều',t)
        m=re.match(r'^[ĐD]i[êềểễệế]u ?(?!\d+[a-zđ]?[.,:])(\S{1,6}|\d \d+|\d+ \d)[.,:] ([ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ].*)$',t)
        if m and len(t)<260 and not re.search(r'[.;:]$',t): t='Điều 0. '+m[2]
        m=re.match(r'^(\d{2,3})\. ([^a-z].{8,250}[^.;:,])$',t)
        if m and not sd and int(m[1])==truoc+1 and int(m[1])>40: t='Điều '+t
        m=re.match(r'^Điều\s+(\d+[a-zđ]?)\s*[.:,]\s*(.*)$',t); x['t']=t; x['k']=''
        if m and m[1].isdigit(): truoc=int(m[1])
        if m and (not m[2] or m[2][0].isupper() or m[2][0] in '“"') and len(t)<330: x['b']=True; x['t']='Điều %s. %s'%(m[1],m[2]); x['k']='D'; continue
        if x['c'] and not re.match(r'^\d{1,2}[.,] |^\S{1,2}[)]',t): x['b']=True; x['k']='D' if re.match('(Chương|CHƯƠNG|Mục|MỤC)',t) else 'C'; continue
        m=re.match(r'^(\S{1,3})\s*[.,]\s+(\S.*)$',t) or re.match(r'^([2-9]|1\d?)\s+([ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ].*)$',t)
        if m and re.fullmatch(r'[\dlIiíìoOø!|JjSsBZz+]{1,2}',m[1]) and (m[2][0].isupper() or m[2][0] in '“"' or m[1].isdigit()):
            x['k']='N'; x['v']=m[1].translate(str.maketrans('lIiíì!|JjoOøSsBZz','11111111100055822')); x['r']=m[2]; continue
        m=re.match(r'^["“‘\']?(\S{1,3}|trong)\s*[)}\]](?:[)}\]])?\s*(\S.*)$',t)
        if m: x['k']='L'; x['v']=m[1].lower(); x['r']=m[2]; continue
        m=re.match(r'^(\S{1,3})\s+([ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ].*)$',t)
        if m and x['ind']>45: x['k']='?'; x['v']=m[1].lower(); x['r']=m[2]
    # số điều: đọc sai một chữ số thì theo mạch trước, sau
    H=[(x,int(re.match(r'Điều (\d+)',x['t'])[1])) for x in IT if x['k']=='D' and re.match(r'Điều \d+\.',x['t'])]; last=0
    if not sd:
        for j,(x,n) in enumerate(H):
            sau=[b for a,b in H[j+1:j+4]]
            if n==0 and sau[:1]==[last+1]: x['k']=''; continue
            if n!=last+1 and (n==0 or last+2 in sau[:1] or last+3 in sau[1:2] or last+4 in sau[2:3]): log.append((x['t'][:24],last+1)); n=last+1; x['t']=re.sub(r'\d+',str(n),x['t'],count=1)
            elif n!=last+1: log.append(('??'+x['t'][:30],last+1,x['p']))
            last=max(n,last) if n<last+6 else last
    # số chương La Mã: đọc sai thì theo mạch
    if not sd:
        LM=lambda n:''.join(['','X','XX','XXX','XL','L'][n//10]+['','I','II','III','IV','V','VI','VII','VIII','IX'][n%10])
        CH=[(x,m) for x in IT for m in [re.match(r'^\W{0,2}(Chương|CHƯƠNG) ?([^\s.]{1,9})\.?(\s.*)?$',x['t'])] if m and (x['c'] or x['k']=='D') and len(x['t'])<160 and not re.search(r'(này|Điều|của)',x['t'][:30])]
        gia={LM(n):n for n in range(1,50)}; dung=[gia.get(m[2].upper()) for x,m in CH]
        if CH:
            O=day([('N',d or 0) for d in dung],lambda v,n:0 if v==n else .5 if not v else .9,lambda v:v,49)
            for (x,m),d,n in zip(CH,dung,O):
                if not n: continue
                if d!=n: log.append((x['t'][:24],LM(n)))
                x['t']='%s %s%s'%(m[1],LM(n),m[3] or ''); x['k']='D'; x['b']=True
    # theo từng điều
    B=[[]]
    for x in IT:
        if x['k']=='D': B.append([])
        else: B[-1].append(x)
    HD=[None]+[x['t'] for x in IT if x['k']=='D']
    for b,hd in zip(B,HD):
        if not sd and hd and re.match(r'Điều \d',hd) and not re.search('sửa đổi|bổ sung',hd,re.I): soma(b,log); lap(b,log); continue
        N=[x for x in b if x['k']=='N']; ns=[int(x['v']) if x['v'].isdigit() else -1 for x in N]
        if N:
            m=len(N); hit=sum(a==j+1 for j,a in enumerate(ns))
            nghich=sum(b2<a2 for a2,b2 in zip(ns,ns[1:]))
            if (ns[-1]==m and nghich<=max(1,.2*m)) or hit>=.7*m or (m==1 and ns[0]<1):
                for j,x in enumerate(N):
                    if ns[j]!=j+1: log.append((x['t'][:24],j+1))
                    x['t']='%d. %s'%(j+1,x['r'])
            else:
                k=0
                for j,x in enumerate(N):
                    n=ns[j]; nx=ns[j+1] if j+1<m else 0
                    if n!=k+1 and (n<1 or nx==k+2 or (not sd and n!=1 and (n<=k+2))): log.append((x['t'][:24],k+1)); n=k+1
                    elif n!=k+1 and n!=1: log.append(('??'+x['t'][:30],k+1,x['p']))
                    k=n; x['t']='%d. %s'%(n,x['r'])
        G=[[]]
        for x in b:
            if x['k'] in 'NC' and x['k']: G.append([])
            else: G[-1].append(x)
        for g in G:
            ex=0
            def m_(v,e): return v==LET[e] or v[:1] in Q.get(LET[e],'')
            for j,x in enumerate(g):
                if ex>=len(LET) or x['k'] not in('L','?'): continue
                nxt=next((y for y in g[j+1:] if y['k']=='L'),None)
                if x['k']=='?':
                    # mất dấu ngoặc: chỉ nhận khi mạch phía sau đúng là chữ kế tiếp
                    if (nxt is not None and ex+1<len(LET) and m_(nxt['v'],ex+1) and (ex>0 or m_(x['v'],0))) or (nxt is None and ex>0 and x['v'][:1]==LET[ex] and len(x['v'])<=2 and x['v'] not in('do','có','ở')): 
                        log.append((x['t'][:24],LET[ex])); x['t']=LET[ex]+') '+x['r']; ex+=1
                    continue
                v=x['v']
                if v==LET[ex] or m_(v,ex) or (nxt is not None and ex+1<len(LET) and m_(nxt['v'],ex+1)) or v not in LET:
                    if v!=LET[ex]: log.append((x['t'][:24],LET[ex]))
                    x['t']=LET[ex]+') '+x['r']; ex+=1; continue
                if v=='a': x['t']='a) '+x['r']; ex=1; continue
                if not sd and v in LET and LET.index(v)==ex+1: log.append((x['t'][:24],LET[ex])); x['t']=LET[ex]+') '+x['r']; ex+=1; continue
                if v in LET and ex<LET.index(v)<=ex+3: log.append(('??'+x['t'][:30],LET[ex],x['p'])); x['t']=v+') '+x['r']; ex=LET.index(v)+1; continue
                log.append(('??'+x['t'][:30],LET[ex],x['p']))
                if v in LET and LET.index(v)>ex: x['t']=v+') '+x['r']; ex=LET.index(v)+1
    for a,b in zip(IT,IT[1:]):
        if a['k']=='L' and b['k']=='L' and a['t'].endswith(':') and not re.search(r'(sau|sau đây|gồm|như sau|là|bao gồm|đối với|trường hợp)\s*:$',a['t']): a['t']=a['t'][:-1]+';'
        a['t']=re.sub(r'(?<=[a-zà-ỹ])\. (?=[a-zà-ỹđ])',', ',a['t'])
    return log
