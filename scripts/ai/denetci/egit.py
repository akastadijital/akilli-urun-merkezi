"""Cevap denetçisini eğitir (bölüm + cümle -> destekleniyor mu). python egit.py <temel model> <çıktı adı> [--uz 1024] [--devir 2] [--lr 3e-5] [--bs 32]"""
import argparse, collections, json, math, os, random, time, torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_cosine_schedule_with_warmup

p = argparse.ArgumentParser(); p.add_argument("temel"); p.add_argument("ad"); p.add_argument("--kok", default="/content/d"); p.add_argument("--uz", type=int, default=1024)
p.add_argument("--devir", type=int, default=2); p.add_argument("--lr", type=float, default=3e-5); p.add_argument("--bs", type=int, default=32); p.add_argument("--en_cok", type=int, default=0); p.add_argument("--yumusak", action="store_true")
a = p.parse_args(); random.seed(1); torch.manual_seed(1)
oku = lambda n: [json.loads(l) for l in open(f"{a.kok}/{n}.jsonl", encoding="utf8")]
b, c = oku("bolum"), oku("hakemli")
if os.path.exists(f"{a.kok}/hakemli2.jsonl"): c += oku("hakemli2")
if os.path.exists(f"{a.kok}/hakemli3.jsonl"):  # üçüncü tur: eski verinin yarısı + küçük değişiklik çiftlerinin hepsi
    c = random.sample(c, len(c) // 2) + oku("hakemli3")
# Ara sınav, eğitimde hiç geçmeyen makinelerle yapılır.
mk = sorted({x["makine"] for x in b}); random.shuffle(mk); ara_mk = set(mk[: max(6, len(mk) // 12)])
# Eşikler hakemin etiketli sınavındaki dağılımından: doğru cümlelerin %96'sı 0.2 üstünde, bozukların %97'si 0.05 altında.
kal = [x for x in c if (x["hakem"] >= 0.2 if x["etiket"] else x["hakem"] <= 0.05)]
kal += [{**x, "etiket": 0, "tur": "dogal"} for x in c if x["etiket"] and x["hakem"] <= 0.01]  # üretenin kendiliğinden yaptığı hata
hedef = lambda x: 0.98 if x["etiket"] else 0.02
ara = [x for x in kal if b[x["b"]]["makine"] in ara_mk]
if a.yumusak:  # doğru cümlede hakemin kararsızlığı da öğretilir (0.5 ve üstü tam doğru sayılır)
    kal += [x for x in c if x["etiket"] and 0.01 < x["hakem"] < 0.2]
    hedef = lambda x: min(0.98, max(0.02, 2 * x["hakem"])) if x["etiket"] else 0.02
egt = [x for x in kal if b[x["b"]]["makine"] not in ara_mk]
dogru = [x for x in egt if x["etiket"]]; dil = collections.defaultdict(list)
for i, x in enumerate(b):
    if x["makine"] not in ara_mk: dil[x["dil"]].append(i)
for x in random.sample(dogru, len(dogru) // 14):  # yanlış bölüme bağlanmış doğru cümle
    j = random.choice(dil[b[x["b"]]["dil"]])
    if b[j]["makine"] != b[x["b"]]["makine"]: egt.append({"b": j, "metin": x["metin"], "etiket": 0, "tur": "baska_bolum"})
if a.en_cok: egt = random.sample(egt, min(a.en_cok, len(egt)))
print("toplam", len(c), "uyuşan", len(kal), "eğitim", len(egt), "ara", len(ara), collections.Counter(x["etiket"] for x in egt), flush=True)
tok = AutoTokenizer.from_pretrained(a.temel)
m = AutoModelForSequenceClassification.from_pretrained(a.temel, num_labels=1, ignore_mismatched_sizes=True, dtype=torch.float32).cuda()
on = lambda x: b[x["b"]]["baslik"] + "\n" + b[x["b"]]["icerik"]
def kod(k): return tok([on(x) for x in k], [x["metin"] for x in k], truncation="only_first", max_length=a.uz, padding=True, return_tensors="pt").to("cuda")
nw = [q for n, q in m.named_parameters() if q.ndim < 2]; w = [q for n, q in m.named_parameters() if q.ndim >= 2]
opt = torch.optim.AdamW([{"params": w, "weight_decay": 0.01}, {"params": nw, "weight_decay": 0}], lr=a.lr, fused=True)
top = a.devir * (len(egt) // a.bs); sch = get_cosine_schedule_with_warmup(opt, top // 15, top)
def puanla(k):
    m.eval(); s = sorted(range(len(k)), key=lambda i: len(on(k[i]))); o = [0.0] * len(k)
    with torch.no_grad(), torch.autocast("cuda", torch.bfloat16):
        for i in range(0, len(s), 64):
            for j, v in zip(s[i:i + 64], m(**kod([k[z] for z in s[i:i + 64]])).logits[:, 0].float().sigmoid().tolist()): o[j] = v
    m.train(); return o
def auc(x, y):
    s = sorted([(v, 1) for v in x] + [(v, 0) for v in y]); r = sum(i + 1 for i, (_, e) in enumerate(s) if e); return (r - len(x) * (len(x) + 1) / 2) / len(x) / len(y)
def sina(ad):
    o = puanla(ara); D = [v for v, x in zip(o, ara) if x["etiket"]]; Y = [v for v, x in zip(o, ara) if not x["etiket"]]
    e = sorted(Y)[int(len(Y) * 0.98)]; 
    for n, f in (("küçük değişiklik", lambda x: "cift" in x), ("öbür", lambda x: "cift" not in x)):
        d2, y2 = [[v for v, x in zip(o, ara) if f(x) and x["etiket"] == t] for t in (1, 0)]
        if d2 and y2: print(" ", n, "AUC %.4f | 0.5'te silinen doğru %.3f, kaçan yanlış %.3f" % (auc(d2, y2), sum(v < .5 for v in d2) / len(d2), sum(v >= .5 for v in y2) / len(y2)))
    print(ad, "ara AUC %.4f | yanlışın %%2'si geçerken kabul edilen doğru %.3f (eşik %.3f)" % (auc(D, Y), sum(v > e for v in D) / len(D), e), flush=True); return auc(D, Y)
m.train(); t0 = time.time(); adim = 0; bce = torch.nn.functional.binary_cross_entropy_with_logits
for d in range(a.devir):
    random.shuffle(egt); blok = [z for i in range(0, len(egt), a.bs * 50) for z in sorted(egt[i:i + a.bs * 50], key=lambda x: len(on(x)))]
    y = [blok[i:i + a.bs] for i in range(0, len(blok) - a.bs + 1, a.bs)]; random.shuffle(y)
    for k in y:
        with torch.autocast("cuda", torch.bfloat16): l = m(**kod(k)).logits[:, 0]
        h = torch.tensor([hedef(x) for x in k], device="cuda"); kayip = bce(l.float(), h)
        if not math.isfinite(kayip.item()): raise SystemExit(f"kayıp bozuldu, adım {adim}")
        kayip.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step(); sch.step(); opt.zero_grad(set_to_none=True); adim += 1
        if adim % 200 == 0: print(f"{adim}/{top} kayıp {kayip.item():.3f} {time.time() - t0:.0f} sn", flush=True)
    sina(f"devir {d + 1}")
    if d + 1 < a.devir: m.save_pretrained(f"{a.kok}/{a.ad}_ara"); tok.save_pretrained(f"{a.kok}/{a.ad}_ara"); print("ARA KAYIT", flush=True)  # oturum kapanırsa eldeki kalsın
m.half().save_pretrained(f"{a.kok}/{a.ad}"); tok.save_pretrained(f"{a.kok}/{a.ad}")
s = json.load(open(f"{a.kok}/sinav.json", encoding="utf8")); m.float()
b2 = len(b); b += [{"baslik": x["baslik"], "icerik": x["icerik"]} for x in s]
o = puanla([{"b": b2 + i, "metin": x["metin"]} for i, x in enumerate(s)]); json.dump({str(x["no"]): v for x, v in zip(s, o)}, open(f"{a.kok}/puan_{a.ad}.json", "w"))
g = lambda f: [v for v, x in zip(o, s) if f(x)]; bz = lambda x: str(x["no"])[0] == "b"
D, B = g(lambda x: x["etiket"] == "D"), g(bz); print(a.ad, "SINAV AUC doğru-bozuk %.4f" % auc(D, B)); print("BITTI", flush=True)
