# python tum.py <model> : kayıtlı bütün cümleleri puanlar -> tum_<ad>.json
import json,sys,torch,os
from pen import pen
from transformers import AutoTokenizer,AutoModelForSequenceClassification
M=sys.argv[1];ad=os.path.basename(M);t=AutoTokenizer.from_pretrained(M);K=int(sys.argv[2]) if len(sys.argv)>2 else 1200;m=AutoModelForSequenceClassification.from_pretrained(M,dtype=torch.float16).cuda().eval()
g=[json.loads(l) for l in open('v0102b.jsonl',encoding='utf8')]
c=[(x['baslik']+'\n'+pen(x,K),x['metin']) for x in g];o=[0]*len(c);s=sorted(range(len(c)),key=lambda i:len(c[i][0]))
for i in range(0,len(c),8):
    k=s[i:i+8];e=t([c[j][0] for j in k],[c[j][1] for j in k],truncation='only_first',max_length=1024,padding=True,return_tensors='pt').to('cuda')
    with torch.no_grad():p=m(**e).logits[:,0].float().sigmoid().tolist()
    for j,v in zip(k,p):o[j]=v
json.dump(o,open(f'tum_{ad}_{K}.json','w'))
print(len(g),'cümle; bugün silen',sum(not x['tutuldu'] for x in g))
for e in(.02,.1,.2,.35,.5,.65,.8):
    print(e,'model siler',sum(v<e for v in o),'| ikisi de',sum(v<e and not x['tutuldu'] for v,x in zip(o,g)),'| yalnız model',sum(v<e and x['tutuldu'] for v,x in zip(o,g)))
