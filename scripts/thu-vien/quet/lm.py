import json,re,math,unicodedata,pickle,sys,collections
TONE={'\u0300':'f','\u0301':'s','\u0309':'r','\u0303':'x','\u0323':'j'}
def skel(w):
    w=unicodedata.normalize('NFD',w.lower().replace('đ','d')); return ''.join(c for c in w if not unicodedata.combining(c))
def feat(w):
    # từng chữ cái: (gốc, mũ/móc), và dấu thanh
    b=[];t=''
    for c in unicodedata.normalize('NFD',w.lower().replace('đ','d\u0335')):
        if c in TONE: t=TONE[c]
        elif unicodedata.combining(c) and b: b[-1]+=c
        else: b.append(c)
    return b,t
def dcost(a,c):
    fa,ta=feat(a); fc,tc=feat(c)
    if len(fa)!=len(fc): return 9
    return sum((x!=y)*1.0 for x,y in zip(fa,fc))+(ta!=tc)*(0.7 if {ta,tc} in ({'r','s'},{'x','r'},{'f','r'},{'r',''},{'s',''},{'f',''},{'j',''}) else 1.0)
TOK=re.compile(r'\d+(?:[.,/-]\d+)*|[^\W\d_]+|[^\w\s]')
def build(skip=()):
    R=json.load(open('w1.json')); U=collections.Counter();B=collections.Counter();T=collections.Counter()
    def add(t):
        p=['<s>','<s>']+[('<n>' if x[0].isdigit() else x.lower()) for x in TOK.findall(t) if x[0].isalnum()]+['</s>']
        U.update(p); B.update(zip(p,p[1:])); T.update(zip(p,p[1:],p[2:]))
    for i,r in R.items():
        if i in skip: continue
        for a in r['dieu']+r['pl']:
            add(a['ten']); 
            for v in a['vb']: 
                for s in re.split(r'[;.:]\s',v): add(s) if False else None
                add(v)
        for t in r['dau']: add(t)
    if 'x' in U: pass
    return U,B,T
class LM:
    def __init__(s,c):
        s.U,s.B,s.T=c; s.N=sum(s.U.values()); s.sk=collections.defaultdict(list)
        s.C1=collections.Counter(); s.V=collections.Counter()
        for (a,b),n in s.B.items(): s.V[a]+=1
        s.T2=collections.Counter()
        for (a,b,c_),n in s.T.items(): s.T2[(a,b)]+=1
        for w,n in s.U.items():
            if w[0]!='<' and n>=2: s.sk[skel(w)].append(w)
        s.del1=collections.defaultdict(set)
        for k in s.sk:
            for i in range(len(k)): s.del1[k[:i]+'*'+k[i+1:]].add(k)
    def p(s,a,b,c):
        u=(s.U[c]+.05)/(s.N+5000)
        n=s.U[b]; v=s.V[b]; pb=(s.B[(b,c)]+v*u)/(n+v) if n else u
        n=s.B[(a,b)]; v=s.T2[(a,b)]
        return math.log((s.T[(a,b,c)]+v*pb)/(n+v)) if n else math.log(pb*.6)
    def cands(s,w,extra=()):
        l=w.lower(); k=skel(l); C={}
        for x in s.sk.get(k,()): C[x]=min(C.get(x,99),dcost(l,x))
        if len(k)>=2 and (l not in s.U or s.U[l]<40):
            for i in range(len(k)):
                for k2 in s.del1.get(k[:i]+'*'+k[i+1:],()):
                    if k2!=k:
                        for x in s.sk[k2]: C[x]=min(C.get(x,99),1.6+dcost(re.sub('','',l),x) if len(l)==len(x) else 9)
        C[l]=0
        for x in extra: C.setdefault(x.lower(),1.5)
        return {x:c for x,c in C.items() if c<5}
    def fix(s,ws,vs=None,a=2.6,vb=3.0):
        """ws: từ Tesseract; vs: từ VietOCR đã gióng (None nếu không có). Trả về danh sách từ (thường)."""
        st={('<s>','<s>'):(0,None)}; hist=[]
        for i,w in enumerate(ws):
            if not w[0].isalpha(): 
                C={'<n>' if w[0].isdigit() else w.lower():0}
            else:
                v=vs[i] if vs else None
                C=s.cands(w,[v] if v else [])
                if v: C={x:c*a+(0 if x==v.lower() else vb*min(2,dcost(v.lower(),x) if skel(v)==skel(x) else 1.5)) for x,c in C.items()}
                else: C={x:c*a for x,c in C.items()}
            nw={}
            for x,c in C.items():
                b=None
                for (p1,p2),(sc,_) in st.items():
                    q=sc+s.p(p1,p2,x)-c
                    k=(p2,x)
                    if k not in nw or q>nw[k][0]: nw[k]=(q,(p1,p2))
            top=sorted(nw.items(),key=lambda z:-z[1][0])[:40]; st=dict(top); hist.append(st)
        k=max(st,key=lambda z:st[z][0]); out=[]
        for h in reversed(hist): out.append(k[1]); k=h[k][1]
        return out[::-1]
def recase(o,n):
    if o.isupper() and len(o)>1: return n.upper()
    if o[:1].isupper(): return n[:1].upper()+n[1:]
    return n
