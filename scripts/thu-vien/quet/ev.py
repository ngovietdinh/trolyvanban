import json,re,glob,difflib,unicodedata
R=json.load(open('w1.json'))
def words(i): return re.findall(r'\w+',' '.join(' '.join([ 'Điều',a['so'],a['ten']]+a['vb']) for a in R[i]['dieu']))
def tsv(f):
    L={}
    for l in open(f,encoding='utf8').read().split('\n')[1:]:
        c=l.split('\t')
        if len(c)>11 and c[0]=='5' and c[11].strip(): L.setdefault((int(c[2]),int(c[3]),int(c[4])),[]).append((int(c[6]),int(c[7]),int(c[8]),int(c[9]),float(c[10]),unicodedata.normalize('NFC',c[11])))
    return [L[k] for k in sorted(L)]
def acc(i,pages,k):
    G=words(i); H=[]
    for p in pages:
        try: H+=re.findall(r'\w+',' '.join(w[5] for l in tsv('ocr/%s-%03d.%s.tsv'%(i,p,k)) for w in l))
        except FileNotFoundError: pass
    # tìm cửa sổ của trang trong bản gốc
    key=' '.join(H[60:63]); s=difflib.SequenceMatcher(None,G,H,autojunk=False); mb=[b for b in s.get_matching_blocks() if b.size>=2]
    a0,a1=mb[0].a,mb[-1].a+mb[-1].size; ok=sum(b.size for b in s.get_matching_blocks()); return ok/(a1-a0),len(H),a1-a0
if __name__=='__main__':
    for i,pg in (('thahs',range(20,28)),('xp-giao-thong',range(20,26))):
        for k in 'fb': print(i,k,acc(i,pg,k))
