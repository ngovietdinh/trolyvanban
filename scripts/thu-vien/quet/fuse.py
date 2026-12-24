# Ghép Tesseract + VietOCR + mô hình từ → dòng chữ của từng trang.
import json,os,re,difflib
from lm import LM,build,TOK,skel,recase,dcost
from ev import tsv
def page(lm,b,use=True):
    L=tsv('ocr/%s.f.tsv'%b); V={}
    f='ocr/%s.v.json'%b
    if use and os.path.exists(f):
        for k,ws,t,c in json.load(open(f)): V.setdefault(k,[]).append((ws,t,c))
    out=[]
    # toàn trang thành một chuỗi từ để giữ ngữ cảnh liền dòng
    toks=[];sug=[]
    for k,l in enumerate(L):
        for q,w in enumerate(l):
            for x in TOK.findall(w[5]): toks.append([k,q,x,None,0,w[4],None,None])
    idx={}
    for n,t in enumerate(toks): idx.setdefault((t[0],t[1]),[]).append(n)
    for k,S in V.items():
        if k>=len(L): continue
        pos={tuple(w[:4]):q for q,w in enumerate(L[k])}
        for ws,t,c in S:
            ii=[n for w in ws if tuple(w) in pos for n in idx.get((k,pos[tuple(w)]),[])]
            vt=TOK.findall(t); a=[skel(toks[n][2]) for n in ii]; v=[skel(x) for x in vt]
            for o,i1,i2,j1,j2 in difflib.SequenceMatcher(None,a,v,autojunk=False).get_opcodes():
                if o=='equal' or (o=='replace' and i2-i1==j2-j1):
                    for d in range(i2-i1):
                        n=ii[i1+d]
                        if c>toks[n][4]: toks[n][3]=vt[j1+d]; toks[n][4]=c
                elif o=='replace' and c>=.8 and max(i2-i1,j2-j1)<=5 and not re.search(r'(.)\1\1',' '.join(vt[j1:j2])):
                    # hai bên tách từ khác nhau: lấy nguyên cụm của VietOCR khi Tesseract kém chắc
                    if min(toks[n][5] for n in ii[i1:i2])<85:
                        w=' '.join(vt[j1:j2]); w=re.sub(r' (?=[.,;:)\]])','',re.sub(r'(?<=[(]) ','',w))
                        toks[ii[i1]][7]=w
                        for n in ii[i1+1:i2]: toks[n][7]=''
    fl=[t for t in toks if t[2][0].isalnum()]
    # số: lấy VietOCR khi hai bên lệch và VietOCR chắc hơn thì chỉ đánh dấu, không tự đổi
    ws=[t[2] for t in fl]; vs=[(t[3] if t[3] and t[4]>=.6 and t[3][0].isalpha()==t[2][0].isalpha() else None) for t in fl]
    # từ không có gợi ý VietOCR: dùng chính nó
    r=fix2(lm,ws,vs,[t[4] for t in fl],[t[5] for t in fl])
    for t,x in zip(fl,r): t[6]=x
    for k,l in enumerate(L):
        l2=[]
        for q,w in enumerate(l):
            s='';last=0
            T=[toks[n] for n in idx.get((k,q),[])]
            for t in T:
                x=t[2]
                if t[7] is not None: x=t[7]
                elif t[6] and t[6]!='<n>': x=recase(t[2],t[6])
                s+=x
            l2.append(list(w)+[s if T and any(t[7] is not None for t in T) else (s or w[5])])
        out.append(l2)
    return out
WC={}
def wide(lm,l):
    if l in WC: return WC[l]
    k=skel(l); C={}
    if len(k)>=2:
        for i in range(len(k)):
            for k2 in lm.del1.get(k[:i]+'*'+k[i+1:],()):
                if k2!=k:
                    for x in lm.sk[k2]:
                        if lm.U[x]>=30 and len(x)==len(l): C[x]=min(C.get(x,9),dcost(l,x))
    WC[l]={x:c for x,c in C.items() if c<3.1}; return WC[l]
def fix2(lm,ws,vs,cf,tc,a=2.6,vb=3.0):
    import math
    st={('<s>','<s>'):0};hist=[]
    for w,v,c,q0 in zip(ws,vs,cf,tc):
        if not w[0].isalpha(): C={'<n>':0}
        else:
            C=lm.cands(w,[v] if v else [])
            for x,y in wide(lm,w.lower()).items(): C[x]=min(C.get(x,99),y+.9+max(0,q0)/75)
            if v and c>.8:
                for x,y in wide(lm,v.lower()).items():
                    if x not in C: C[x]=y+2.2
            if v:
                g=vb*max(0,c-.4)/.5; lv=v.lower()
                C={x:y*a*(.55 if x==lv else 1)+(0 if x==lv else g*min(2,dcost(lv,x) if skel(v)==skel(x) else 1.5)) for x,y in C.items()}
            else: C={x:y*a for x,y in C.items()}
        nw={}
        for x,y in C.items():
            for (p1,p2),sc in st.items():
                q=sc+lm.p(p1,p2,x)-y; k=(p2,x)
                if k not in nw or q>nw[k][0]: nw[k]=(q,(p1,p2))
        top=sorted(nw.items(),key=lambda z:-z[1][0])[:12]; hist.append(dict(top)); st={k:v2[0] for k,v2 in top}
    k=max(st,key=st.get); out=[]
    for h in reversed(hist): out.append(k[1]); k=h[k][1]
    return out[::-1]
