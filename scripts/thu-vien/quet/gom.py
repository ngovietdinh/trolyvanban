import json,glob,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import suadau
os.makedirs('tach',exist_ok=True)
R=json.load(open('w1.json'))
for f in glob.glob('w2/*.json')+glob.glob('w4/*.json'): R[os.path.basename(f)[:-5]]=json.load(open(f))
T=json.load(open('them.json')); 
for t in T:
    if t['id'] in('nd-64-2026','nd-65-2026'): t['linhVuc']='tai-chinh'
json.dump(T,open('them.json','w'),ensure_ascii=False,indent=0)
M=json.load(open('meta.json'))
R.update({k:v for k,v in json.load(open('w3.json')).items() if v['dieu']})
SC={f[:-4] for f,p in json.load(open('ocrjobs.json'))}|{'nd-08-2015','nq-205-2025'}
for i,r in R.items():
    if i in SC: r['dau']=suadau.sua(i,r['dau'])
for i,r in R.items(): json.dump(r,open('tach/%s.json'%i,'w'),ensure_ascii=False)
scan={f[:-4] for f,p in json.load(open('ocrjobs.json'))}|{'nd-08-2015','nq-205-2025'}
q=sorted(i for i in scan if os.path.exists('w4/%s.json'%i)); json.dump(q,open('quet.json','w')); print(len(R),len(q))
