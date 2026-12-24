# Đọc .docx thành danh sách đoạn: {'t': chữ, 'b': đậm hết, 'c': căn giữa, 'cell': bảng, 'fn': [số chú thích]}
import zipfile,re
from xml.etree import ElementTree as E
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
def rd(z,name):
    for n in z.namelist():
        if n.replace('\\','/')==name: return z.read(n)
class Doc:
    def __init__(s,p):
        z=zipfile.ZipFile(p); s.x=E.fromstring(rd(z,'word/document.xml'))
        s.notes={}
        for part in ('footnotes','endnotes'):
            b=rd(z,'word/%s.xml'%part)
            if b:
                for f in E.fromstring(b):
                    if f.get(W+'type') in ('separator','continuationSeparator','continuationNotice'): continue
                    s.notes[part[0]+f.get(W+'id')]=[s.para(p)['t'] for p in f.iter(W+'p')]
        s.sty={}; s.stn={}; base={}
        b=rd(z,'word/styles.xml')
        if b:
            for st in E.fromstring(b).iter(W+'style'):
                jc=st.find(W+'pPr/'+W+'jc'); bo=st.find(W+'rPr/'+W+'b')
                base[st.get(W+'styleId')]=st.find(W+'basedOn').get(W+'val') if st.find(W+'basedOn') is not None else None
                np=st.find(W+'pPr/'+W+'numPr')
                if np is not None and np.find(W+'numId') is not None: s.stn[st.get(W+'styleId')]=(np.find(W+'numId').get(W+'val'),np.find(W+'ilvl').get(W+'val') if np.find(W+'ilvl') is not None else '0')
                s.sty[st.get(W+'styleId')]=(jc is not None and jc.get(W+'val')=='center', bo is not None and bo.get(W+'val') not in('0','false'))
        for k in list(base):
            q=k;h=0
            while q and q not in s.stn and h<12: q=base.get(q);h+=1
            if q in s.stn: s.stn[k]=s.stn[q]
        s.num={}; b=rd(z,'word/numbering.xml')
        if b:
            r=E.fromstring(b); ab={a.get(W+'abstractNumId'):{l.get(W+'ilvl'):(l.find(W+'numFmt').get(W+'val') if l.find(W+'numFmt') is not None else '',l.find(W+'lvlText').get(W+'val') if l.find(W+'lvlText') is not None else '',int((l.find(W+'start').get(W+'val') if l.find(W+'start') is not None else 1) or 1)) for l in a.iter(W+'lvl')} for a in r.iter(W+'abstractNum')}
            for n in r.iter(W+'num'):
                s.num[n.get(W+'numId')]=(n.find(W+'abstractNumId').get(W+'val'),ab.get(n.find(W+'abstractNumId').get(W+'val'),{}))
        s.cnt={}
    def para(s,p,top=True):
        t='';bold=[];fn=[]
        for r in p.iter(W+'r'):
            pr=r.find(W+'rPr'); 
            if pr is not None and pr.find(W+'vanish') is not None and pr.find(W+'vanish').get(W+'val') not in('0','false'): continue
            va=pr.find(W+'vertAlign') if pr is not None else None; sup=va is not None and va.get(W+'val')=='superscript'
            sub=va is not None and va.get(W+'val')=='subscript'
            bo=pr is not None and pr.find(W+'b') is not None and pr.find(W+'b').get(W+'val') not in('0','false')
            if pr is not None and pr.find(W+'strike') is not None and pr.find(W+'strike').get(W+'val') not in ('0','false'): pass
            u=''
            for c in r:
                if c.tag==W+'t': u+=c.text or ''
                elif c.tag in(W+'tab',): u+=' '
                elif c.tag in (W+'br',W+'cr'): u+='\n' if c.get(W+'type')!='page' else ''
                elif c.tag==W+'noBreakHyphen': u+='-'
                elif c.tag==W+'footnoteReference': u+='\x01f%s\x02'%c.get(W+'id'); fn.append('f'+c.get(W+'id'))
                elif c.tag==W+'endnoteReference': u+='\x01e%s\x02'%c.get(W+'id'); fn.append('e'+c.get(W+'id'))
                elif c.tag==W+'sym': u+={'F0B2':'²','F0B0':'°','F0B3':'≥','F0A3':'≤','F0B4':'×'}.get((c.get(W+'char') or '').upper(),'')
            if sup and u.strip() and '\x01' not in u: u='\x03'+u+'\x04'
            elif sub and re.fullmatch(r'\d+',u): u=u.translate(str.maketrans('0123456789','₀₁₂₃₄₅₆₇₈₉'))
            t+=u
            if u.strip(): bold.append(bo)
        return {'t':t,'b':bool(bold) and all(bold),'fn':fn}
    def item(s,p):
        d=s.para(p); pp=p.find(W+'pPr'); c=False
        if pp is not None:
            jc=pp.find(W+'jc'); st=pp.find(W+'pStyle')
            if st is not None: c,b=s.sty.get(st.get(W+'val'),(False,False)); d['b']=d['b'] or b
            if jc is not None: c=jc.get(W+'val')=='center'
            n=pp.find(W+'numPr')
            i=None
            if n is not None and n.find(W+'numId') is not None: i=n.find(W+'numId').get(W+'val'); l=n.find(W+'ilvl').get(W+'val') if n.find(W+'ilvl') is not None else '0'
            elif st is not None and st.get(W+'val') in s.stn: i,l=s.stn[st.get(W+'val')]
            if i and d['t'].strip():
                if i in s.num and l in s.num[i][1]:
                    a,lv=s.num[i]; f,tx,st0=lv[l]; k=(a,int(l)); s.cnt[k]=s.cnt.get(k,st0-1)+1
                    for kk in list(s.cnt):
                        if kk[0]==a and kk[1]>int(l): del s.cnt[kk]
                    if f=='bullet': lab='-'
                    else:
                        def one(m):
                            L=int(m[1])-1; ff=lv.get(str(L),('decimal','',1))[0]; v=s.cnt.get((a,L),1)
                            return chr(96+v) if ff=='lowerLetter' else ['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV'][v] if ff=='upperRoman' and v<16 else str(v)
                        lab=re.sub(r'%(\d)',one,tx)
                    d['t']=lab+' '+d['t']; d['auto']=1
        d['c']=c; return d
    def items(s):
        out=[]
        def walk(el):
            for c in el:
                if c.tag==W+'p': 
                    out.append(s.item(c))
                elif c.tag==W+'tbl':
                    rows=[]
                    for tr in c.findall(W+'tr'):
                        cells=[]
                        for tc in tr.findall(W+'tc'):
                            ts=[s.item(p) for p in tc.iter(W+'p')]; cells.append('\n'.join(x['t'].strip() for x in ts if x['t'].strip()))
                        rows.append(cells)
                    out.append({'t':'','tbl':rows,'b':False,'c':False,'fn':[]})
                elif c.tag in (W+'sdt',W+'sdtContent',W+'ins',W+'smartTag',W+'customXml'): walk(c)
        walk(s.x.find(W+'body')); return out
