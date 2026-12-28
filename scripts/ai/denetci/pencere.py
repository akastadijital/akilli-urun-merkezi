# python pencere.py <model> <klasör> : farklı bağlam pencereleriyle puan -> puan_<ad>_<kip>.json
import json,sys,torch,os,time
from pen import pen
from transformers import AutoTokenizer,AutoModelForSequenceClassification
M,K=sys.argv[1:3];ad=os.path.basename(M);t=AutoTokenizer.from_pretrained(M);m=AutoModelForSequenceClassification.from_pretrained(M,dtype=torch.float16).cuda().eval()
g=[x for x in json.load(open(K+'/altin.json',encoding='utf8')) if x['etiket'] in 'DYE']+json.load(open(K+'/bozuk.json',encoding='utf8'))
def puan(c,u):
    o=[0]*len(c);s=sorted(range(len(c)),key=lambda i:len(c[i][0]))
    for i in range(0,len(c),8):
        k=s[i:i+8];e=t([c[j][0] for j in k],[c[j][1] for j in k],truncation='only_first',max_length=u,padding=True,return_tensors='pt').to('cuda')
        with torch.no_grad():p=m(**e).logits[:,0].float().sigmoid().tolist()
        for j,v in zip(k,p):o[j]=v
    return o
r={}
for kip,n in(("p250",250),("p600",600),('p1200',1200),('p2500',2500)):
    s=time.time();r[kip]=puan([(x['baslik']+'\n'+pen(x,n),x['metin']) for x in g],1024);print(kip,round(time.time()-s),'sn')
r['karma']=[max(a,b) for a,b in zip(r['p600'],r['p2500'])];r['ort']=[(a+b+c)/3 for a,b,c in zip(r['p600'],r['p1200'],r['p2500'])]
for kip,o in r.items():
    json.dump({str(x['no']):v for x,v in zip(g,o)},open(f'{K}/puan_{ad}_{kip}.json','w'))
    D=[v for x,v in zip(g,o) if x['etiket']=='D'];B=[v for x,v in zip(g,o) if str(x['no'])[0]=='b'];Y=[v for x,v in zip(g,o) if str(x['no'])[0]!='b' and x['etiket']!='D']
    auc=sum((p>q)+.5*(p==q) for p in D for q in B)/len(D)/len(B)
    print(f'{kip:6} AUC {auc:.4f} |',' '.join(f'{e}: sil {sum(v<e for v in D)} kaç {sum(v>=e for v in B)} YE {sum(v>=e for v in Y)};' for e in(.2,.5,.8,.9)))
