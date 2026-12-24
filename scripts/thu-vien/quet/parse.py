import re,unicodedata
SUP=str.maketrans('0123456789','⁰¹²³⁴⁵⁶⁷⁸⁹')
LAW=r'(?:Luật|Bộ luật|Pháp lệnh|Nghị định|Nghị quyết|Thông tư liên tịch|Thông tư)'
def clean(t):
    t=unicodedata.normalize('NFC',t).replace('\u00ad','').replace('\u200b','').replace('\ufeff','').replace('\uf0b7','-')
    t=t.replace('\x03','').replace('\x04','')
    return re.sub(r'[ \t\u00a0\u2002\u2003\u2009]+',' ',t).strip()
def sup(t):
    # số mũ gõ tay: m2, m3 giữ thành ², ³; số trong ngoặc vuông là chú thích gõ tay
    def f(m):
        x=m[1].strip()
        if re.fullmatch(r'\d+',x) and len(x)==1: return x.translate(SUP)
        if re.fullmatch(r'-\d',x): return '⁻'+x[1].translate(SUP)
        if re.fullmatch(r'[_\s–-]*',x): return ''
        return m[1]
    return re.sub('\x03([^\x03\x04]*)\x04',f,re.sub('\x04(\\s*)\x03',r'\1',t))
RD=re.compile(r'^[“"]?\s*Điều\s+(\d+[a-zđ]?)\s*([.:])\s*(.*)$',re.S)
RD2=re.compile(r'^Điều\s+(\d+[a-zđ]?)\s+(\S.*)$',re.S)
RC=re.compile(r'^(Chương)\s+([IVXLC]+[a-z]?|\d+[a-z]?)\b[.:]?\s*(.*)$',re.S|re.I)
RM=re.compile(r'^(Mục|Tiểu mục)\s+(\d+[a-z]?|[IVX]+)\b[.:]?\s*(.*)$',re.S|re.I)
RP=re.compile(r'^(Phần)\s+(thứ\s+\S+(?:\s+\S+)?|[IVX]+)\b[.:]?\s*(.*)$',re.S|re.I)
RPL=re.compile(r'^(PHỤ LỤC|Phụ lục|DANH MỤC|Danh mục)\b')
RMAU=re.compile(r'^(Mẫu(?: số)?|Biểu mẫu(?: số)?)\s*[:.]?\s*[\dA-Z]',re.I)
VAN='aăâbcdđeêghiklmnoôơpqrstuưvxy'
def sau(s,t): return VAN.find(s)>(VAN.find(t) if t else -1)
def split(items,notes,amend=False,log=None):
    """items → {'dau':[dòng đầu], 'dieu':[…], 'cuoi':[…], 'phuLuc':[…]}"""
    A=[];head=[];pl=[];tail=[];cur=None;ph=ch=chT=mu=muT='';mode=None;last=0;lastS='';ended=False;q=0;used=set();gap=False
    warn=[]
    def note(a,t):
        def f(m):
            k=m[1]; n=[clean(sup(x)) for x in notes.get(k,[])]; n=[x for x in n if x]
            used.add(k)
            if not n: return ''
            a.setdefault('ct',[]).append('\n'.join(n)); return '⁽'+str(len(a['ct'])).translate(SUP)+'⁾'
        return re.sub('\x01(\\w+)\x02',f,t)
    pend=None
    # mọi dòng trông như tên điều (không nằm trong ngoặc kép), để nhìn trước khi số điều nhảy cách
    cand=[]
    for ix,x in enumerate(items):
        if 'tbl' in x: continue
        for t0 in x['t'].split('\n'):
            t=clean(sup(re.sub('\x01\\w+\x02','',t0))); m=RD.match(t)
            if m and t[0] not in '“"' and (x['b'] or re.match(r'[A-ZĐÀ-Ỹ]',m[3] or '')): cand.append((ix,int(re.match(r'\d+',m[1])[0]),bool(x['b'])))
    def tin(ix,n,last):
        sau=[c for i,c,b in cand if i>ix]
        if n<=last or n>last+45 or last+1 in [c for i,c,b in cand if i>ix and b]: return False
        return (sau[:1]==[n+1] or sau[:1]==[n]) or not sau
    for ix,x in enumerate(items):
        if 'tbl' in x:
            rows=x['tbl']; flat=' '.join(' '.join(r) for r in rows)
            f2=clean(flat)
            if cur is None and not A and not ended:
                head.append(f2); continue
            sig=bool(re.search(r'Nơi nhận|XÁC THỰC|CHỦ TỊCH QUỐC HỘI|(^|\s)(TM|KT|Q)\. |BỘ TRƯỞNG|CHỦ NHIỆM|TỔNG THANH TRA|THỐNG ĐỐC',f2)) and len(rows)<=6 and len(f2)<2500
            if sig and last and not ended and (last>=3 or len(A)>=1):
                ended=True; tail.append(f2); cur=None; mode=None; continue
            tgt=(pl[-1] if pl else None) if ended else cur
            if tgt is None: tail.append(f2); continue
            if len(rows)==1 and len(rows[0])==1 or all(len(r)==1 for r in rows):
                for r in rows:
                    for c in r:
                        for l in c.split('\n'):
                            l=clean(note(tgt,sup(l)))
                            if l: tgt['vb'].append(l)
                continue
            for r in rows:
                cs=[clean(note(tgt,sup(c)).replace('\n','\r')).replace('\r','\n') for c in r]
                cs=[re.sub(r' *\n *','\n',c).replace('|','/') for c in cs]
                if any(cs): tgt['vb'].append('| '+' | '.join(cs))
            continue
        for t0 in x['t'].split('\n'):
            t=clean(sup(re.sub('\x01\\w+\x02','',t0)))
            raw=sup(t0)
            if not t:
                if '\x01' in t0 and cur is not None and not ended: 
                    r=note(cur,raw); 
                    if cur['vb'] and r.strip(): cur['vb'][-1]+=clean(r)
                continue
            if re.fullmatch(r'[_\-–—=*.\s]{3,}',t): continue
            if ended and not pl and not RPL.match(t) and not RMAU.match(t):
                # hết phần ký → chờ phụ lục
                tail.append(t)
                if not (x['c'] and x['b']): continue
                tail.pop(); pl.append({'ten':t,'vb':[]}); continue
            if ended:
                if (RPL.match(t) and len(t)<200 and (x['c'] or x['b'] or t.isupper()) and not (pl and not pl[-1]['vb'])) or (RMAU.match(t) and len(t)<120 and (x['b'] or x['c'])):
                    pl.append({'ten':clean(t),'vb':[]}); continue
                p=pl[-1]
                if not p['vb'] and (x['c'] or t.isupper()) and len(p['ten'])<260 and not RD.match(t): p['ten']+='\n'+clean(note(p,raw)); continue
                p['vb'].append(clean(note(p,raw))); continue
            m=RC.match(t) or RP.match(t) or RM.match(t)
            if m and (len(t)>220 or (cur is not None and not (x['b'] or x['c'] or t.isupper()) ) or (amend and q>0)): m=None
            if m and cur is not None and re.match(r'^(mục|phần|chương)',t): m=None
            if m:
                if 'bãi bỏ' in t: gap=True
                k=m[1].lower(); nm=clean(m[3]); lab=re.sub(r'\s+',' ',m[1].capitalize()+' '+m[2])
                if k=='chương': ch,chT,mu,muT=lab,nm,'','' ; mode='ch'
                elif k=='phần': ph=lab+(('. '+nm) if nm else ''); ch=chT=mu=muT=''; mode='ph'
                else: 
                    if k=='mục': mu,muT=lab,nm
                    else: muT=(muT+'; '+lab+'. '+nm).strip('; ')
                    mode='mu'
                pend={'ct':[]}; note(pend,raw); cur=None; continue
            m=RD.match(t)
            if not m and x['b']: 
                m2=RD2.match(t)
                if m2 and len(t)<300: m=m2
            if m:
                n=int(re.match(r'\d+',m[1])[0]); s=m[1][len(str(n)):]
                quoted=t[0] in '“"'
                ok=(not quoted) and ((n==last+1 and not s) or (n==last and s and sau(s,lastS)) or (n==last+1 and s=='') or (n==last+1 and s and x['b'] and [c for i,c,b in cand if i>ix][:1]==[n]) or (n==last and not s and lastS and x['b'] and all(q2['so']!=m[1] for q2 in A[-9:])) or (last and n in(last+2,last+3) and x['b'] and not s) or (gap and n>last and n<last+60) or (last and not s and tin(ix,n,last)))
                if ok and amend and q>0 and not (n==last+1 and x['b'] and re.match(r'(Sửa đổi|Bổ sung|Bãi bỏ|Thay thế|Điều khoản|Hiệu lực|Quy định chuyển|Tổ chức thực hiện|Trách nhiệm)',m[3])): ok=False
                # bản hợp nhất in một số điều hai lần: lần đầu chỉ ghi "(được bãi bỏ)", lần sau có nội dung → lấy lần có nội dung
                lap=not ok and not quoted and x['b'] and A and m[1]==A[-1]['so'] and 'bãi bỏ' in (A[-1]['ten']+' '.join(A[-1]['vb'])) and len(A[-1]['ten']+' '.join(A[-1]['vb']))<60
                if lap: ok=True; pend={'ct':A[-1].get('ct',[])}; A.pop()
                if ok and A and len(m.groups())==2 and not x['b']: ok=False
                if ok:
                    if n>last+1: warn.append('nhảy %d→%d'%(last,n))
                    if A and not A[-1]['vb'] : warn.append('trống %s'%A[-1]['so'])
                    cur={'so':m[1],'ten':'','ph':ph,'ch':ch,'chT':chT,'mu':mu,'muT':muT,'vb':[]}
                    if pend and pend['ct']: cur['ct']=pend['ct']
                    pend=None
                    tn=clean(re.sub(r'^\s*Điều\s+\d+[a-zđ]?\s*[.:]?\s*','',clean(note(cur,raw)))); 
                    # điều không có tên: nội dung nằm ngay sau số
                    if len(tn)>260 or (tn and not x['b'] and re.search(r'[.;:]$',tn) and len(tn)>90): cur['vb'].append(tn)
                    else: cur['ten']=tn
                    A.append(cur); gap=False; last=n; lastS=s; mode='d'; q=0; continue
                if not quoted and x['b']: warn.append('bỏ %s: %s'%(m[1],t[:50]))
            if mode in('ch','ph','mu') and cur is None:
                if 'bãi bỏ' in t: gap=True
                if mode=='ch': chT=(chT+' '+t).strip()
                elif mode=='ph': ph=ph+(' ' if '. ' in ph else '. ')+t
                else: muT=(muT+' '+t).strip()
                if pend is not None: note(pend,raw)
                continue
            if cur is None:
                head.append(clean(note({},raw)) if False else t); continue
            # khối ký không nằm trong bảng
            if last and re.match(r'^(Nơi nhận\s*:|XÁC THỰC VĂN BẢN HỢP NHẤT|TM\. |KT\. |CHỦ TỊCH QUỐC HỘI|CHỦ NHIỆM$)',t) :
                ended=True; tail.append(t); cur=None; continue
            if last and x['c'] and RPL.match(t) and (t.isupper() or x['b']) and not (amend and q>0):
                ended=True; pl.append({'ten':t,'vb':[]}); cur=None; continue
            q+=t.count('“')-t.count('”')
            if q<0: q=0
            cur['vb'].append(clean(note(cur,raw)))
    miss=[k for k in notes if k not in used]
    return {'dau':head,'dieu':A,'cuoi':tail,'pl':pl,'warn':warn,'miss':miss}
