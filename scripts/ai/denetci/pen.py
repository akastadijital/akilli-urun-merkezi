import re,difflib
D=lambda s:re.sub(r'\s+',' ',s or '').strip()
def yer(c,a):
    # alıntının bölümdeki yeri: önce birebir, sonra baştan/ortadan/sondan parça, en son en uzun ortak parça
    for n in(60,30):
        for b in(0,max(0,len(a)//2-n//2),max(0,len(a)-n)):
            p=a[b:b+n]
            if len(p)<12:continue
            i=c.lower().find(p.lower())
            if i>=0:return i-b+len(a)//2
    if len(a)<12:return None
    m=difflib.SequenceMatcher(None,c.lower(),a.lower(),autojunk=False).find_longest_match(0,len(c),0,len(a))
    return m.a-m.b+len(a)//2 if m.size>=12 else None
def pen(x,n=1200):
    c=D(x['icerik'])
    if len(c)<=n:return c
    o=yer(c,D(x['alinti']));i=0 if o is None else max(0,min(o-n//2,len(c)-n));return c[i:i+n]
