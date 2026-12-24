"""Chuẩn hóa chữ sau nhận dạng, đối chiếu với kho văn bản lấy từ tệp chữ (không phải bản quét)."""
import re,json,glob,collections,os,pickle
W=re.compile(r"\w+|[^\w\s]")
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../assets/data/')
def kho():
    c='chuan.pkl'
    if os.path.exists(c): return pickle.load(open(c,'rb'))
    ocr=set(json.load(open('ocr_ids.json')))
    U=collections.Counter();B=collections.Counter()
    for f in glob.glob('w1/*.json')+glob.glob(R+'luat/*.json')+glob.glob(R+'thu-vien/*.json'):
        i=os.path.basename(f)[:-5]
        if i in ocr or i in('danh-muc','muc-luc','lien-quan','doi-chieu'): continue
        o=json.load(open(f)); A=o.get('articles') or o.get('dieu') or []
        for a in A:
            for t in [a.get('ten') or '']+(a.get('vb') or []):
                if not isinstance(t,str): continue
                T=['^']+W.findall(t)+['$']; U.update(T); B.update(zip(T,T[1:]))
    pickle.dump((U,B),open(c,'wb')); return U,B
U,B=kho()
VN='ăâêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ'
import unicodedata
def goc(w): return unicodedata.normalize('NFD',w.lower().replace('đ','d')).encode('ascii','ignore').decode()
DAU=collections.defaultdict(list)
for _w,_n in U.items():
    if _n>=30 and _w[0].isalpha() and _w==_w.lower() and len(_w)>1: DAU[goc(_w)].append(_w)
def gan(w):
    """các chữ trong kho cách w một phép sửa"""
    o=set(); L='abcdđeghiklmnopqrstuvxy'+VN
    for i in range(len(w)+1):
        if i<len(w):
            o.add(w[:i]+w[i+1:])
            for c in L: o.add(w[:i]+c+w[i+1:])
        for c in L: o.add(w[:i]+c+w[i:])
    return [x for x in o if U[x]>=20]
CUM=[(r'(?<=\d )m (?=(?:nhà|sàn|đất|rừng)\b)','m² '),(r'\b(số|giá 0?1|bình quân 0?1|diện tích) m (?=(?:nhà|sàn|đất)\b)',r'\1 m² '),(r'\bBỏ luật','Bộ luật'),(r'\bUy ban\b','Ủy ban'),(r'\bkhởi (tổ|tô)\b','khởi tố'),(r'\btruy (tổ|tô)\b','truy tố'),(r'\bvì l do\b','vì lý do'),(r'\bkhông da trở ngại','không do trở ngại'),(r'\bphê chuẩn vũ\b','phê chuẩn và'),(r'\bĐiều (\d+[a-z]?) của Bộ luật nảy','Điều \\1 của Bộ luật này'),(r'\bcơ quan v tế','cơ quan y tế'),(r'\bbản n sơ thẩm','bản án sơ thẩm'),(r'\bTòa n (?=quân|nhân)','Tòa án '),(r'\bvăn bản tả tụng','văn bản tố tụng'),(r'\btoàn hỗ\b','toàn bộ'),(r'\bđưa xu án','đưa vụ án'),(r'\bquyền sử hữu','quyền sở hữu'),(r'\bđối với bản án sự thẩm','đối với bản án sơ thẩm'),(r'\b[Cc]ư quan\b','cơ quan'),(r'\bnghĩa ụ\b','nghĩa vụ')]
def dauhn(t):
    """Bản hợp nhất: số chú thích in cao sát dấu mục bị đọc thành ký tự lạ; chữ đầu mất nét"""
    m=re.match(r'^(\d{1,2}[a-zđ]?|[a-zđ]\d?)([.)])\s*[^\w(\[“"]*[\d®°º”“"\'!*¬ˆ^]{0,4}[^\w(\[“"]*\s*\(?(?=được bãi bỏ)',t)
    if m: return m[1]+m[2]+' ('+re.sub(r'(?<=bãi bỏ)[^\w]*$',')',t[m.end():])
    m=re.match(r'^(\d{1,2}[a-zđ]?|[a-zđ]\d?)([.)])\s*(\S+)( .*)?$',t,re.S)
    if m:
        w=m[3]
        if not w[0].isalpha() and re.search(r'^[^\wà-ỹ(\[“"]|^[\d]{0,3}[^\w\s]+$',w) and len(w)<6 and not re.match(r'^[\d.,/]+$',w) and m[4] and re.match(r' [A-ZĐÀ-Ỹ]',m[4]): return m[1]+m[2]+m[4]
        if w.isalpha() and w==w.lower() and m[4]:
            n=(W.findall(m[4]) or ['.'])[0]
            C=sorted(((B[(p+w,n)],p+w) for p in ('Tr','Ph','Th','Kh','Nh','Ch','Gi','Ng','B','C','D','Đ','G','H','K','L','M','N','P','Q','R','S','T','V','X')),reverse=True)
            if C[0][0]>=8 and B[(w,n)]<C[0][0]*50: return m[1]+m[2]+' '+C[0][1]+m[4]
            if B[(w.capitalize(),n)]>=8: return m[1]+m[2]+' '+w.capitalize()+m[4]
    return t
def ngoac(t):
    """Bản hợp nhất: dấu ” ! ? ° lẻ sau chữ là số chú thích in cao"""
    if '“' not in t and '"' not in t: t=re.sub(r'(?<=[\wà-ỹ)])\s?[”"\'’°ˆ^]+[!?°\'\d”.]{0,3}(?=[\s.,;:)]|$)','',t); 
    t=re.sub(r'(?<=[a-zà-ỹđ)])\s?[!?](?=\s?[a-zà-ỹđA-Z]|$)','',t) if '?' in t or '!' in t else t
    return re.sub(r'\s*\.::?$|(?<=\d)\.:$','.',t).replace('.:','.') if re.search(r'được (sửa|bổ|bãi)',t) else t
CUM+=[(r'\bngày [lIJL|\]!?](?=\d tháng)','ngày 1'),(r'\btháng [¡!I|l](?=[02] năm)','tháng 1'),(r'\btháng [?](?=\d năm)','tháng '),(r'\btháng (?:0[lIO!\[\]|]|O[l1I]|Ø\]?|0 ?\[)(?= năm)','tháng 01'),(r'\b([Kk]hoản) [¡\[](?= )',r'\1 1'),(r'\b([Kk]hoản) ¡(?=\d)',r'\1 1'),(r'\bĐiều †','Điều 1'),(r'\bkhoản \](?=, \d)','khoản 1'),(r'\bhô sơ','hồ sơ'),(r'\btiền công hoặcthu nhập','tiền công hoặc thu nhập'),(r'(?<=năm 20\d\d)\s?[,.;:¬\-~?\s]{2,}\d?$','.')]
_hoa=lambda m:m[0].lower() if m[0].isupper() and all(re.search('[À-ỸĂĐĨŨƠƯẠ-Ỹ]',w) and w not in('NĐ','QĐ','TƯ','HĐ','CĐ','ĐH','LĐ','ĐT') for w in m[0].split()) and '"' not in m[0] else m[0]
CUM+=[(r'(?<=[;:]) ?[-.:]{1,3}$',''),(r'(?<=\.) -[ .-]{0,8}$',''),(r'\b3[lI](?= tháng)','31'),(r'\bnhập nội từ biến','nhập nội từ biển'),(r'(?<=[a-zà-ỹ,] )(?:[A-ZÀ-ỸĐ]{2,} ){0,2}[A-ZÀ-ỸĐ]{2,}(?= [a-zà-ỹ])',_hoa),(r'(?<=[a-zà-ỹ]),(?=[a-zà-ỹ]{2})',', '),(r'(?<!\.)\.\.$','.'),(r'(?<=\w),: ?',', '),(r'\bloài dùng để chi\b','loài dùng để chỉ'),(r'(?<=[a-zà-ỹ] )đê (?=nuôi|bảo|xử|thực|làm|có)','để '),(r'(?<=[a-zà-ỹ] )11(?= (?:của )?CITES)','II'),(r'(?<=, )11(?= (?:của )?CITES)','II'),(r'\bNhóm 1A\b','Nhóm IA'),(r'^gửi số tới','gửi sổ tới'),(r'\bI?C(?!ITES\b)[LITFE]{2,4}:?E?:?S\b','CITES'),(r'\bquản ly\b','quản lý'),(r'\btiến Công ước','tiền Công ước'),(r'(?<=sao chụp )tử\b','từ'),(r'\bsô theo dõi','sổ theo dõi'),(r'\bphân bô\b','phân bố'),(r'(?<=Phụ lục I, )1[1I](?= CITES)','II'),(r'\bcho ấp nợ\b','cho ấp nở'),(r'\bNhóm HA\b','Nhóm IIA'),(r'\bNhóm HB\b','Nhóm IIB'),(r'(?<=, )1[1I]B\b','IIB'),(r'\bbản sao chup','bản sao chụp'),(r'(?<=Điều )(\d+)\.000\b\.?',r'\1.'),(r'(?<=Điều )(\d)[Ss]\b',r'\g<1>5'),(r'(?<=công )quốc 814','quốc gia'),(r'\bđưa vào Sử dụng','đưa vào sử dụng'),(r'(?<=[.;:]) ?\?( ?\?)*$','”'),(r'(?<=[a-zà-ỹ]) ?\? ?\?$','”.'),(r'(?<=/QH)([3-6])(?=[,. ])',r'1\1'),(r'\bT[ÓỎÔ] CHỨC','TỔ CHỨC'),(r'\bXƯ (?=LÝ|PHẠT)','XỬ '),(r'\bTHÂM QUYỀN|\bTHẢM QUYỀN|\bTHÁM QUYỀN','THẨM QUYỀN'),(r'\bHỎ SƠ|\bHÔ SƠ','HỒ SƠ')]
CUM=[(re.compile(a),b) for a,b in CUM]
def chuan(t,log=None):
    # mất dấu “ mở đầu cụm được giải thích
    m=re.match(r'^(\d{1,2}\. |[a-zđ]\) )?([^“"”]{2,80})”',t)
    if m: t=(m[1] or '')+'“'+t[len(m[1] or ''):]
    for a,b in CUM: t=a.sub(b,t)
    return _chuan(t,log)
def _chuan(t,log=None):
    P=[(m[0],m.start(),m.end()) for m in W.finditer(t)]; O=[p[0] for p in P]
    for i,w in enumerate(O):
        if not w[0].isalpha(): continue
        a=O[i-1] if i else '^'; b=O[i+1] if i+1<len(O) else '$'; n=None
        up=w.isupper() and 2<=len(w)<=4 and any(c in VN for c in w.lower()) and not (a.isupper() and len(a)>1 and a!='^') and not (b.isupper() and len(b)>1)
        if up and U[w]<2000: 
            l=w.lower(); n=l.capitalize() if (a in '^).;”"“' or (i and re.search(r'(^|\s)\S{1,2}[.)]$',t[:P[i][1]].rstrip()[-4:]))) else l
            if B[(a,l.capitalize())]>B[(a,l)]: n=l.capitalize()
        elif w[0].isupper() and w[1:].islower() and a[0].isalpha() and a.islower() and B[(a,w)]+B[(w,b)]<=2:
            l=w.lower()
            if B[(a,l)]>=5 and (B[(l,b)]>=5 or (b[0].isupper() and B[(l,b.lower())]>=5 and B[(w,b)]<=2)): n=l
        elif w[0].islower() and a.isalpha() is False and a in ')' and U[w.capitalize()]>50 and re.fullmatch(r'\w\)',''.join(O[:2])) and i==2: n=w[0].upper()+w[1:]
        if n is None and U[w]<=1 and len(w)>1 and not w.isupper():
            C=[c for c in gan(w.lower())]
            S=sorted(((min(B[(a,c)],B[(a,c.capitalize())] if w[0].isupper() else 9e9) if False else (B[(a,c)]+B[(a,c.capitalize())]+.1)*(B[(c,b)]+B[(c.capitalize(),b)]+.1)*(30 if goc(c)==goc(w) else 1),c) for c in C),reverse=True)
            if S and S[0][0]>30 and (len(S)<2 or S[0][0]>4*S[1][0]): n=S[0][1].capitalize() if w[0].isupper() and (i==0 or not a.isalpha()) else S[0][1]
        if n is None and w[0].isalpha() and len(w)>1 and not w.isupper() and (a[0].isalpha() or b[0].isalpha()):
            l=w.lower(); P2=lambda x:(B[(a,x)]+.3)*(B[(x,b)]+.3); g=P2(w) if w==l else max(P2(w),P2(l))
            if B[(a,w)]+B[(w,b)]<=8 or B[(a,w)]==0 or B[(w,b)]==0:
                S=sorted(((P2(c),c) for c in DAU[goc(w)] if c!=l and B[(a,c)]>=6 and B[(c,b)]>=6),reverse=True)
                if S and S[0][0]>250*g and (len(S)<2 or S[0][0]>5*S[1][0]): n=S[0][1].capitalize() if w[0].isupper() and w[0]!=w[0].lower() and (i==0 or not a[0].isalpha()) else S[0][1]
        if n and n!=w:
            if log is not None: log.append((a,w,b,n))
            O[i]=n
    o='';e=0
    for (w,s,f),n in zip(P,O): o+=t[e:s]+n; e=f
    return o+t[e:]
def la(t): 
    """chữ không có trong kho"""
    T=W.findall(t); return [(T[i-1] if i else '',w,T[i+1] if i+1<len(T) else '') for i,w in enumerate(T) if w[0].isalpha() and len(w)>1 and U[w]==0 and U[w.lower()]==0 and U[w.capitalize()]==0]
def cau(vb):
    """dấu câu cuối đoạn"""
    for j,t in enumerate(vb):
        x=vb[j+1] if j+1<len(vb) else ''
        l=lambda s:re.match(r'[a-zđ]\) ',s)
        t=re.sub(r'^((?:\d{1,2}\.|[a-zđ]\)) )(?:[^\w"“(+–-]+\w?[^\w\s"“(]* *|[^\w"“(]+)(?=[\w"“(])',r'\1',t)
        if t[-1:]==',' : t=t[:-1]+(';' if l(t) and l(x) else '.')
        elif t[-1:]==':' and (not x or (not l(x) and not l(t) and re.match(r'\d+\. ',x) and re.match(r'\d+\. ',t) and int(x.split('.')[0])==int(t.split('.')[0])+1) or (l(t) and not l(x) and not re.match('[-–+]',x))): t=t[:-1]+'.'
        vb[j]=t
    return vb

DM='abcdđeghiklmnopqrstuvxy'
def tach(V):
    """Tách khoản/điểm bị dính vào cuối đoạn trước: chỉ khi số đó đang thiếu trong dãy hoặc là bắt đầu dãy mới"""
    O=[]; k=0; d=-1; Q=list(V)
    while Q:
        t=Q.pop(0); m=re.match(r'^(\d{1,2})\. ',t); p=re.match(r'^([a-zđ])\) ',t)
        if m: k=int(m[1]); d=-1
        elif p and p[1] in DM: d=DM.index(p[1])
        nk=nd=None
        for u in Q:
            mm=re.match(r'^(\d{1,2})\. ',u); pp=re.match(r'^([a-zđ])\) ',u)
            if mm and nk is None: nk=int(mm[1]); break
            if pp and nd is None: nd=DM.find(pp[1])
        cat=None
        for x in re.finditer(r'(?<=[.;:,]) ?(?:[^\w\s]|[A-ZÖĐ])?\s?(?:(\d{1,2})[.\-]|([a-zđ])[)©]|—?©\)) (?=[A-ZĐÀ-Ỹ])',t):
            if x.start()<8: continue
            if x[1] and int(x[1])==k+1 and nk!=k+1: cat=x; break
            if x[2] and x[2] in DM:
                e=DM.index(x[2])
                if (e==d+1 and nd!=d+1) : cat=x; break
        if cat: Q.insert(0,(cat[1]+'. ' if cat[1] else cat[2]+') ')+t[cat.end():]); t=t[:cat.start()].rstrip(' —-'); TACH.append((t[-30:],Q[0][:40]))
        O.append(t)
    return O
TACH=[]

LM=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX']
def mucduoi(D):
    """Tiêu đề Chương/Mục in hoa còn sót ở cuối điều trước → chuyển cho điều sau"""
    hoa=lambda t:(lambda L:len(L)>5 and sum(c.isupper() for c in L)>.75*len(L))(re.findall(r'[A-Za-zÀ-ỹĐđ]',t))
    mk=lambda t:re.match(r'^\W*(Mục|Chương|MỤC|CHƯƠNG)\b\s*([\dIVXL]*).{0,4}$',t)
    F=('ch','chT','mu','muT'); st=[tuple(a[f] for f in F) for a in D]; R={}
    dungmuc=any(a['mu'] for a in D)
    for i,a in enumerate(D[:-1]):
        V=a['vb']; k=len(V)
        while k and (hoa(V[k-1]) or mk(V[k-1])): k-=1
        if k==len(V) or k==0: continue
        T=V[k:]; a['vb']=V[:k]; seg=[]
        for t in T:
            m=mk(t)
            if m: seg.append([m[1].capitalize(),m[2],[]])
            elif seg: seg[-1][2].append(t.strip(' .'))
            else: seg.append(['?','',[t.strip(' .')]])
        R[i+1]=seg
    cur=None
    for i,a in enumerate(D):
        if i==0: cur=dict(zip(F,st[0])); continue
        if st[i]!=st[i-1]: cur=dict(zip(F,st[i]))
        for loai,so,ten in R.get(i,[]):
            ten=' '.join(ten)
            if loai=='?': loai='Chương' if re.search('THI HÀNH$|^HÀNH VI VI PHẠM HÀNH CHÍNH, HÌNH THỨC|^QUY ĐỊNH CHUNG',ten) or not dungmuc else 'Mục'
            if loai=='Mục':
                n=int(re.sub(r'\D','',cur['mu']) or 0); cur['mu']='Mục %s'%(so if so.isdigit() else n+1); cur['muT']=ten
            else:
                x=cur['ch'].split()[-1] if cur['ch'] else ''; n=LM.index(x)+1 if x in LM else 0
                cur['ch']='Chương '+(so if so in LM and LM.index(so)>=n else LM[n]); cur['chT']=ten; cur['mu']=cur['muT']=''
            print('  mục',a['so'],cur['ch'],cur['mu'],ten[:70])
        a.update(cur); a['chT']=re.sub(r'(?<=[A-ZÀ-Ỹ])[”"’].*$','',a['chT']).strip()
        for f in ('chT','muT'):
            for x,y in CUM: a[f]=x.sub(y,a[f])
    # chương La Mã phải tăng dần
    p=0; last=None
    for a in D:
        if not a['ch']: continue
        key=(a['ch'],a['chT'])
        if key!=last:
            x=a['ch'].split()[-1]; n=LM.index(x)+1 if x in LM else p+1
            if n<=p: n=p+1
            last=key; p=n
        if p<=len(LM) and a['ch'].split()[-1]!=LM[p-1]: a['ch']='Chương '+LM[p-1]

DAN=re.compile(r'(?:Sửa đổi, bổ sung|Sửa đổi|Bổ sung)(?: tên)?(?: các)? ?(một số|điểm|khoản|Điều|mục|Mục|Chương|đoạn)? ?([\da-zđ]{1,4})?\b.* như sau[:.,]?$')
def suadoi(V,log=None):
    """Luật sửa đổi: đoạn sau "… như sau:" là đoạn trích, mở bằng “ và mang đúng số được nêu; số khoản ngoài chạy liên tục"""
    O=[]; trong=False; cho=None; ng=0; cap2=False; d2=-1
    LA=r'(Sửa đổi|Bổ sung|Bãi bỏ|Thay thế|Bỏ|Thay cụm|Thay)\b'
    for t in V:
        t=re.sub(r'(?<=điểm )¡','i',t)
        mk=re.match(r'^[“"°\'’`´]?(?:(\d{1,2}[a-zđ]?|§|[SIlL])[.,]|([a-zđ¡])[)])\s*',t)
        if cho is not None and mk and re.match(LA,t[mk.end():]) and mk[2]: cho=None
        if cho is not None:
            loai,so=cho; body=t[mk.end():] if mk else t.lstrip('“"\'’ ')
            if loai=='khoản' and so and (mk or not re.match(r'^\W*Điều',t)): n='“%s. '%so+body.lstrip('“"')
            elif loai=='điểm' and so: n='“%s) '%so+body.lstrip('“"')
            else: n='“'+t.lstrip('“"\'’ ')
            if log is not None and n!=t: log.append((t[:24],n[:24]))
            t=n; trong=True; cho=None
        elif not trong and mk:
            body=t[mk.end():].lstrip('“"')
            if mk[1] and not re.match(LA,body) and mk[1].isdigit(): ng=int(mk[1]); d2=-1
            if re.match(LA,body):
                if mk[1]: ng+=1; n='%d. '%ng+body; d2=-1
                elif mk[2] and mk[2] in DM+'¡': d2+=1; n=DM[d2]+') '+body
                else: n=t
                if log is not None and n!=t: log.append((t[:24],n[:24]))
                t=n
        elif trong:
            t=re.sub(r'^((?:\d{1,2}[a-zđ]?\.|[a-zđ]\)) )“(?=[^”]*”\W*$)',r'\1',t)
        if trong or t.startswith('“'):
            if re.search(r'”\s?[.;]?$',t) and (t.count('”')>t.count('“') or t.startswith('“') and t.count('”')>=t.count('“')): trong=False; t=re.sub(r'(?<=[a-zà-ỹđ])”\.$','.”.',t)
        if not trong:
            m=DAN.search(t)
            if m and m[1]!='một số':
                so=m[2] if m[2] and (re.match(r'\d',m[2]) or len(m[2])==1) else ('i' if ' ¡' in t[:40] else None); cho=(m[1],so)
            t=re.sub(r' như sau[.,]?$',' như sau:',t)
        O.append(t)
    return O
