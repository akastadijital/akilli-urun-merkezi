"""Asistandaki gerçek kural: kurallar tutar YA DA (geriAlinir ve model puanı >= ESIK). Önce bugun-yeniden.ts koşulur.
python kod-karari.py <model adı> [türkçe klasörü]"""
import json, sys
ad = sys.argv[1]; ESIK = 0.8; oku = lambda p: json.load(open(p, encoding="utf8"))
for k in ["."] + sys.argv[2:3]:
    p = oku(f"{k}/puan_{ad}_p1200.json"); x = [y for y in oku(f"{k}/altin.json") + oku(f"{k}/bozuk.json") if str(y["no"]) in p]
    tur = lambda y: "bozuk" if str(y["no"])[0] == "b" else y["etiket"]
    for et, kr in (("kurallar", lambda y: y["tutuldu"]), ("model ile", lambda y: y["tutuldu"] or (y["geriAlinir"] and p[str(y["no"])] >= ESIK))):
        say = lambda t, v: f"{sum(kr(y) == v for y in x if tur(y) in t)}/{sum(tur(y) in t for y in x)}"
        print(k, et, "| doğru silinen", say("D", False), "| bozuk kaçan", say(["bozuk"], True), "| gerçek hata kaçan", say(["Y", "E"], True))
    print("  modelin geri aldığı yanlışlar:"); [print("   ", tur(y), p[str(y["no"])].__round__(2), y["metin"][:150], "<<", y["alinti"][:110]) for y in x if tur(y) != "D" and tur(y) != "B" and not y["tutuldu"] and y["geriAlinir"] and p[str(y["no"])] >= ESIK]
