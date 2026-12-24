"""kh08.py: lấy ký hiệu khoản/điểm/tiểu mục của NĐ 08/2015 (hợp nhất) theo bản Word NĐ 08/2015, 59/2018, 167/2025; chỉ thay ký hiệu, không thay chữ"""
import json,re,sys,glob,difflib
from ref import doan,kd,gram,nfc
from dx import Doc
MK=re.compile(r'^[“"]?\s*(\d+[a-z]?\s*\.|[a-zđ]\s*\.\s*\d+(?:\.\d+)?\s*[).]|[a-zđ]\)|[a-zđ]\d\)|[a-zđ]\.(?= )|[IlO]\)|-(?= ))\s*')
def tach(t):
    m=MK.match(t); return (re.sub(r'\s','',m[1]) if m else '', t[m.end():] if m else t.lstrip('“"'))
ID='nd-08-2015'
def src():
    S=[]
    for f in sorted(glob.glob('gocx/%s~*.docx'%ID)):
        P=[]
        for x in Doc(f).items():
            t=re.sub(r'\x01.*?\x02|\x03.*?\x04','',x['t']) if isinstance(x,dict) else ''
            for u in t.split('\n'):
                u=re.sub(r'\s+',' ',nfc(u)).strip()
                if u: P.append(tach(u))
        S.append((f,P))
    return S
def chay(r,noi=True):
    S=src(); G=[[gram(b) for m,b in P] for f,P in S]; doi=[]; la=[]
    for a in r['dieu']:
        V=[tach(t) for t in a['vb']]; 
        if not V: continue
        gv=[gram(b) for m,b in V]; best=[(0,None,None)]*len(V)
        for s,(f,P) in enumerate(S):
            n=len(P); M=[[0]*(n+1) for _ in range(len(V)+1)]; T=[]
            for i in range(1,len(V)+1):
                row=[]; bi=(0,-1); T.append([None]*(n+1)); pre=M[i-1]
                # điểm nối: gần thì được thưởng
                run=-9; 
                for j in range(1,n+1):
                    g=len(gv[i-1]&G[s][j-1]); 
                    j_=g/max(1,len(gv[i-1]|G[s][j-1])) if g else 0
                    run=max(run-.02,pre[j-1]); m=run+ (j_ if j_>.5 else -9)
                    sk=pre[j]-.05
                    if m>=sk and m>0: M[i][j]=m; T[i-1][j]='m'
                    else: M[i][j]=max(0,sk); T[i-1][j]='s'
            # truy vết
            i=len(V); j=max(range(n+1),key=lambda q:M[i][q])
            tot=M[i][j]
            while i>0 and j>0:
                if T[i-1][j]=='m':
                    g=gv[i-1]&G[s][j-1]; q=len(g)/max(1,len(gv[i-1]|G[s][j-1]))
                    k=(round(q,2),tot)
                    if k>(best[i-1][0],best[i-1][3] if len(best[i-1])>3 else 0): best[i-1]=(k[0],s,j-1,tot)
                    # lùi: tìm j' <j có M[i-1][j'] tốt nhất trừ khoảng cách
                    i-=1; j=max(range(max(0,j-60),j),key=lambda q:M[i][q]-.02*(j-1-q)) if i>0 else 0
                else: i-=1
        for k,(m,b) in enumerate(V):
            if best[k][1] is None: la.append((a['so'],k,a['vb'][k][:60])); continue
            if len(b)>12: a.setdefault('goc',{})[k]=(best[k][1],best[k][2],best[k][0])
            mk=S[best[k][1]][1][best[k][2]][0]
            if mk!=m: doi.append((a['so'],k,m,mk,b[:40])); a['vb'][k]=(mk+' ' if mk else '')+b
    return doi,la
if __name__=='__main__':
    r=json.load(open('w4/nd-08-2015.json')); d,l=chay(r); print(len(d),len(l))
    json.dump([d,l],open('kh08.log.json','w'),ensure_ascii=False)
    json.dump(r,open('kh08.json','w'),ensure_ascii=False)
    for x in l: print('?',*x)
