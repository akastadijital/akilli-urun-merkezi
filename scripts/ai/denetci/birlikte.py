"""Bugünkü denetimle modelin birlikte kararı. python birlikte.py <model adı> [pencere=p1200] [türkçe klasörü]
Bugünkünün kabul ettiği cümle ancak puan < alt ise silinir; reddettiği cümle puan >= üst ise geri alınır.
puan_<ad>_<pencere>.json: etiketli sınav; tum_<ad>_<n>.json: kayıtlı bütün cümleler (gerçek dağılım)."""
import json, re, sys

ad = sys.argv[1]; pen = sys.argv[2] if len(sys.argv) > 2 else "p1200"; trk = sys.argv[3] if len(sys.argv) > 3 else None
KATI = {"basılı tutma", "model istisnası", "karşıt sözcük", "sayı"}
SAYI = lambda t: {re.sub(r"[.,]", ".", n).strip(".") for n in re.findall(r"\d+(?:[.,]\d+)*", re.sub(r"^\s*\d{1,2}[.)]\s", "", t or ""))}


def kati_mi(x):
    """Modelin geri alamayacağı cümle: kesin kural ihlali ya da alıntıda ve soruda geçmeyen sayı (tablonun başka satırı)."""
    return x.get("kati") in KATI or bool(SAYI(x["metin"]) - SAYI(x["alinti"]) - SAYI(x["soru"]))


oku = lambda p: json.load(open(p, encoding="utf8"))


def yukle(k):
    p = oku(f"{k}/puan_{ad}_{pen}.json"); r = []
    for x in oku(f"{k}/altin.json") + oku(f"{k}/bozuk.json"):
        if x["etiket"] == "B" or str(x["no"]) not in p: continue
        r.append(("bozuk" if str(x["no"])[0] == "b" else x["etiket"], x["tutuldu"], p[str(x["no"])], kati_mi(x)))
    return r


v = yukle("."); tr = yukle(trk) if trk else []
g = [json.loads(l) for l in open("v0102b.jsonl", encoding="utf8")]; o = oku(f"tum_{ad}_{pen[1:]}.json")
karar = lambda b, p, alt, ust, kati=False: p >= (alt if b else 2 if kati else ust)  # kesin kural ihlalini model geri alamaz
print("alt/üst        en/de: doğru silinen, bozuk kaçan, gerçek hata kaçan |  tr: doğru silinen, bozuk kaçan | kayıtlı 1424 cümleden silinen")
for alt, ust in [(-1, 2), (.5, .5), (0, .5), (0, .65), (0, .8), (.02, .5), (.05, .5), (.1, .5), (.2, .5), (.02, .8), (.05, .8), (.1, .8), (.2, .8), (.35, .8), (.2, .9), (.5, .9)]:
    say = lambda s, t, kac: sum(1 for e, b, p, kt in s if e in t and karar(b, p, alt, ust, kt if alt != ust else False) == kac)
    top = lambda s, t: sum(1 for e, *_ in s if e in t)
    n = sum(not karar(x["tutuldu"], q, alt, ust, kati_mi(x) if alt != ust else False) for x, q in zip(g, o))
    et = "bugün" if alt < 0 else "model" if alt == ust else f"{alt}/{ust}"
    s = f"{et:10} {say(v, ['D'], False):4}/{top(v, ['D'])} {say(v, ['bozuk'], True):4}/{top(v, ['bozuk'])} {say(v, ['Y', 'E'], True):3}/{top(v, ['Y', 'E'])}"
    if tr: s += f"  | {say(tr, ['D'], False):3}/{top(tr, ['D'])} {say(tr, ['bozuk'], True):3}/{top(tr, ['bozuk'])}"
    print(s, "|", n)
