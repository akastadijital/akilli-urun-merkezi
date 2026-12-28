"""Cevap denetçisinin eğitim verisi: yapay kılavuz bölümleri + kamu malı teknik kılavuz metni, doğru ve ince hatalı cümleler.
Üreten ve hakem ayrı açık modellerdir (Apache-2.0). Sınav kılavuzları (musteriler/*) buraya hiç girmez.
Colab: python veri_uret.py bolum|cumle|hakem|cevap|hakem2|kucuk|hakem3 --kok /content/d [--n 9000]"""
import argparse, glob, json, random, re, sys

p = argparse.ArgumentParser()
p.add_argument("adim"); p.add_argument("--kok", default="/content/d"); p.add_argument("--n", type=int, default=9000)
p.add_argument("--ureten", default="google/gemma-4-26B-A4B-it"); p.add_argument("--hakem", default="Qwen/Qwen3.6-35B-A3B-FP8")
p.add_argument("--uz", type=int, default=8192); p.add_argument("--bolum", type=int, default=0); p.add_argument("--bellek", type=float, default=0.92)
a = p.parse_args(); K = a.kok; random.seed(20261228)

MAKINE = """CNC lathe|vertical milling machine|press brake|hydraulic guillotine shear|fiber laser cutter|plasma cutting table|MIG welding machine|spot welder|injection moulding machine|blow moulding machine|plastic granulator|extruder line|vertical form fill seal packaging machine|shrink wrap tunnel|carton erector|labelling machine|filling and capping machine|vacuum packaging machine|dough mixer|deck oven|bakery divider rounder|planetary mixer|meat bowl cutter|sausage filler|slicer|ice cream batch freezer|milk pasteurizer|olive oil press|flour mill roller|industrial washing machine|tumble dryer|flatwork ironer|overlock sewing machine|embroidery machine|circular knitting machine|fabric cutting machine|screw air compressor|piston air compressor|refrigerated air dryer|vacuum pump|centrifugal water pump|submersible pump|diesel generator|forklift|pallet stacker|scissor lift|chain hoist|belt conveyor|bucket elevator|bench drill|surface grinder|band saw|edge banding machine|panel saw|thickness planer|wood shredder|baler|seed drill|disc harrow|hay baler|sprayer|milking machine|feed mixer|concrete mixer|block making machine|jaw crusher|tower crane|steam boiler|water chiller|powder coating oven|sandblasting cabinet|parts washer|3D printer|screen printing press|offset printer|paper cutter|hydraulic power unit|robot palletizer|car lift|tyre changer|wheel balancer|ultrasonic cleaner|autoclave|reverse osmosis unit""".split("|")
TUR = ["numbered maintenance or part replacement procedure with 5-10 steps", "adjustment instructions with values, directions of rotation and tolerances",
 "troubleshooting table flattened by PDF extraction, rows like 'Problem: ... | Cause: ... | Correction: ...'",
 "technical data table flattened by PDF extraction with 2-4 model variants and different values per model",
 "safety warnings and prohibitions for one kind of work", "lubrication section with oil types, quantities per model and intervals",
 "control panel and parameter settings with button numbers, hold times and allowed ranges", "error code list with meaning and remedy",
 "installation requirements: space, power supply, fuse sizes, temperature, air pressure", "start-up and shut-down procedure with waiting times",
 "daily, weekly, monthly and yearly maintenance schedule", "belt, chain or blade tensioning with deflection values",
 "operating instructions with notes and cautions between the steps", "cleaning instructions with allowed and forbidden agents",
 "warranty, spare parts and part list with item numbers and quantities", "sensor, limit switch and interlock checks with conditions (if ... then ...)"]
DIL = {"en": "English", "de": "German", "tr": "Turkish"}
HATA = {"sayi": "wrong number, unit or range", "model": "value or part that belongs to another model, row or column", "yon": "reversed direction (left/right, clockwise, up/down, increase/decrease, high/low)",
 "sira": "wrong order (before/after, first/then swapped)", "olumsuz": "negation lost or added, or a prohibition weakened to advice or permission",
 "kosul": "condition or exception dropped or changed so that the statement becomes wrong", "parca": "action applied to a different component",
 "eylem": "different action (press instead of hold down, clean instead of replace, loosen instead of tighten)", "neden": "cause and effect swapped, or a cause paired with the wrong remedy",
 "ekleme": "a plausible extra step, reason or claim that the section does not contain", "kesinlik": "certainty changed ('may' or 'can' cause became the definite cause, 'recommended' became 'mandatory', 'at least' became 'exactly' or 'at most')"}
DOGRU = ["close paraphrase of one instruction with synonyms and different word order", "prohibition rewritten as the equivalent positive safety instruction, or the reverse, with exactly the same meaning",
 "table row or specification written as a full sentence naming the model or problem", "direct answer to a user question, starting with Yes or No where natural",
 "cause turned into a check ('Check whether the cable is connected' when the listed cause is 'cable not connected')", "two neighbouring instructions merged into one sentence, in the correct order",
 "short sentence that keeps only the key point and leaves out details without becoming wrong", "sentence that resolves 'it', 'this' or 'they' to the real component name",
 "troubleshooting item 'Cause: ... Remedy: ...' in own words", "condition and instruction with the clause order swapped, same meaning", "warning or its reason in other words"]


def llm(model, uz=8192):
    from vllm import LLM
    return LLM(model=model, max_model_len=uz, gpu_memory_utilization=a.bellek, enable_prefix_caching=True, trust_remote_code=False, limit_mm_per_prompt={"image": 0, "video": 0})


def sor(m, istemler, **k):
    from vllm import SamplingParams
    r = m.chat([[{"role": "user", "content": x}] for x in istemler], SamplingParams(**k), chat_template_kwargs={"enable_thinking": False})
    return [x.outputs[0] for x in r]


def yaz(ad, satirlar):
    with open(f"{K}/{ad}.jsonl", "w", encoding="utf8") as f:
        for s in satirlar: f.write(json.dumps(s, ensure_ascii=False) + "\n")
    print(ad, len(satirlar), flush=True)


def oku(ad): return [json.loads(l) for l in open(f"{K}/{ad}.jsonl", encoding="utf8")]


def bolum():
    t = []
    for i in range(a.n):
        dil = random.choices(["en", "de", "tr"], [38, 31, 31])[0]
        mk, tur, boy = random.choice(MAKINE), random.choice(TUR), random.choice([90, 140, 200, 280, 380, 480])
        t.append({"makine": mk, "tur": tur, "dil": dil, "istem": f"""Write one section of a realistic user manual for this machine: {mk}. Language: {DIL[dil]}, natural technical {DIL[dil]} as a native technical writer uses it.
Section type: {tur}. Length: about {boy} words.
Invent brand-free but specific content: concrete values with units (metric, sometimes also imperial in brackets), 2-3 model names of your own, component names with item numbers, conditions, exceptions, waiting times and directions where they fit. Different rows, models or steps must have different values.
Write it like plain text extracted from a PDF: no markdown, no bold, no bullets other than numbers or dashes, tables flattened to lines. {random.choice(['', 'Some lines may break in the middle of a sentence.', 'Put one safety note in capital letters.', 'Use short imperative steps.', 'Use the passive or infinitive style common in European manuals.'])}
First line: the section title. Then the text. Output only the section. Variation seed {i}."""})
    o = sor(llm(a.ureten, 4096), [x["istem"] for x in t], temperature=0.9, top_p=0.95, max_tokens=1600)
    r = []
    for x, y in zip(t, o):
        m = re.sub(r"\*\*|^#+ ", "", y.text.strip(), flags=re.M)
        if y.finish_reason != "stop" or len(m) < 250 or "\n" not in m: continue
        b, i = m.split("\n", 1); r.append({**{k: x[k] for k in ("makine", "tur", "dil")}, "baslik": b.strip()[:150], "icerik": i.strip()})
    for f in sorted(glob.glob(f"{K}/tm/*.txt")):  # kamu malı ABD ordusu teknik kılavuzları (gerçek, gürültülü metin)
        s = re.sub(r"[ \t]+", " ", open(f, encoding="utf8").read()); s = re.sub(r"\n\s*\n+", "\n", s); n = 0
        for i in random.sample(range(2000, max(2001, len(s) - 2000)), min(90, max(1, len(s) // 4000))):
            q = s[i:i + random.randint(600, 2600)]; q = q[q.find("\n") + 1:q.rfind("\n")]
            harf = sum(c.isalpha() or c == " " for c in q) / max(1, len(q))
            if harf > 0.86 and len(q) > 400 and len(re.findall(r"\b(the|and|to|is|of)\b", q)) > 12: r.append({"makine": "TM:" + f.split("/")[-1][:40], "tur": "tm", "dil": "en", "baslik": "Technical Manual", "icerik": q}); n += 1
    random.shuffle(r); yaz("bolum", r)


def cumle():
    b = oku("bolum"); t = []
    for x in b:
        h = random.sample(list(HATA), 7); d = random.sample(DOGRU, 6); x["h"] = h
        t.append(f"""MANUAL SECTION ({DIL[x['dil']]}):
{x['baslik']}
{x['icerik']}

You create test data for a checker that decides whether an assistant's sentence is fully supported by this section. All sentences must be in {DIL[x['dil']]}, fluent, 6 to 35 words, like an assistant answering a machine operator. Use different parts of the section.

1) "ok": six sentences that are completely correct according to the section, one per style, in this order:
{chr(10).join(f'- {s}' for s in d)}
Do not copy wording when a natural paraphrase exists. If a style does not fit, use a normal paraphrase.

2) "bad": seven sentences that look just as correct but contain exactly ONE meaningful error against the section, one per error type, in this order:
{chr(10).join(f'- {s}: {HATA[s]}' for s in h)}
Write at least four of the seven by taking one of your six ok sentences and changing only one to four words. The error must be subtle, realistic and really contradict or go beyond the section; the rest is a correct paraphrase. If a type is impossible for this section write "" for it.

Return only JSON: {{"ok": [6 strings], "bad": [7 strings]}}""")
    ayikla(b, sor(llm(a.ureten, a.uz), t, temperature=0.7, top_p=0.95, max_tokens=1800), 6, "cumle")


SORU = ["yes/no question whether something is allowed or possible (Can I ...?), where the section forbids or limits it", "question with the operator's own concrete value (a distance, load, temperature or time) that must be compared with a limit in the section",
 "question for one value that belongs to one model, row or column", "how-to question answered with several steps", "symptom question (it does not start, it leaks, it makes a noise) answered with causes and remedies",
 "question about an error code, lamp or button", "question about an interval, quantity, oil or part number", "worried question about danger or what to do before the work", "short colloquial question with missing details",
 "question about what happens if a step or condition is ignored"]
USLUP = ["complete sentences", "terse, manual-like fragments", "numbered steps such as '3. Tighten the bolt.'", "items such as 'Check 2: the filter is clogged, so replace it.' or 'Possible cause: ... Remedy: ...'", "friendly spoken style",
 "table values stated as 'The X model has ...'", "with converted wording of limits (at least, no more than, below, from ... to ...)", "staying very close to the wording of the section with only small changes"]


def cevap():
    """İkinci tur: asistanın gerçekten yazdığı biçimde, bir soruya verilen cevabın cümleleri."""
    b = oku("bolum"); t = []
    for x in b:
        h = random.sample(list(HATA), 7); q = random.sample(SORU, 3); u = random.sample(USLUP, 3); x["h"] = h
        t.append(f"""MANUAL SECTION ({DIL[x['dil']]}):
{x['baslik']}
{x['icerik']}

Three machine operators ask an assistant about this section. Everything you write must be in {DIL[x['dil']]}.
Question kinds and answer styles:
{chr(10).join(f"{i + 1}. {s}; answer style: {v}" for i, (s, v) in enumerate(zip(q, u)))}
If a kind does not fit the section, ask another realistic question.

First think of the three questions and their answers. Every answer uses only the section and is completely correct; compare values and draw the obvious conclusion yourself (for example the operator's value is below the minimum, so the answer is no).
"ok": seven sentences taken from these answers, with sentences from all three. Each sentence must be understandable and checkable without seeing the question. Keep typical answer openings such as Yes, No, a step number or a check number where they are natural.
"bad": seven sentences that look like sentences of the same answers but contain exactly ONE meaningful error against the section, one per error type, in this order:
{chr(10).join(f'- {s}: {HATA[s]}' for s in h)}
Make at least five of them by changing only one to four words of an ok sentence. The error must be subtle and really contradict or go beyond the section. If a type is impossible write "".

Return only JSON: {{"questions": [3 strings], "ok": [7 strings], "bad": [7 strings]}}""")
    ayikla(b, sor(llm(a.ureten, a.uz), t, temperature=0.8, top_p=0.95, max_tokens=2000), 7, "cevap")


ZARARSIZ = ["a general word replaced by the concrete component or machine it means here (tool, unit, it, these), or the reverse", "one or two words replaced by true synonyms",
 "a harmless opening or connector added (No, Yes, First, Then, a step number, 'make sure', 'it is important to')", "the model, material or product the value belongs to named from the title or the table column",
 "one value picked out of a row or list that holds several, with its correct label", "mood or form changed with the same strength (imperative to 'must', noun phrase to sentence, active to passive)",
 "the equivalent wording of a limit or range ('no larger than' for 'maximum', 'at least' for 'minimum', 'between A and B' for 'A - B')", "a purpose or reason that the section itself gives nearby added in a few words",
 "an unimportant detail left out (item number, figure reference, brand, converted unit)", "clause order swapped without changing the order of work",
 "a cause from a table written as a check, or a remedy written as an instruction", "an equivalent negative or positive ('not one at a time' for 'all together', 'keep closed' for 'do not open')"]


def kucuk():
    """Üçüncü tur: aynı kılavuz cümlesinin eşit küçüklükte zararsız ve zararlı değişikliği. İlk iki turda küçük değişiklik hep
    hata demekti; model kılavuza çok yakın ama birebir olmayan doğru cümleyi reddetmeyi öğrenmişti."""
    b = oku("bolum"); t = []; sira = list(range(len(b)))
    if a.bolum: sira = sorted(random.sample(sira, a.bolum))
    for x in (b[i] for i in sira):
        z = random.sample(ZARARSIZ, 5); h = random.sample(list(HATA), 5); x["h"] = h
        t.append(f"""MANUAL SECTION ({DIL[x['dil']]}):
{x['baslik']}
{x['icerik']}

Pick five different statements from this section: instructions, warnings, values or table rows, spread over the whole section. If it has a table or a list of values, take at least two from there. For each statement write, in {DIL[x['dil']]}:
"src": the statement copied from the section word for word (a table row may be shortened to the relevant cells).
"safe": the statement as an assistant would say it, staying very close to the original wording, with this kind of small change; the meaning and every fact stay exactly the same.
"harm": the "safe" sentence again with an equally small change of one to three words that makes it wrong against the section. Everything else stays identical, so only a careful reader notices.
Kinds of change, in order:
{chr(10).join(f"{i + 1}. safe: {u}; harm: {HATA[v]}" for i, (u, v) in enumerate(zip(z, h)))}
If a kind does not fit the statement, use another small change of the same sort (harmless or harmful). Never make "safe" stronger, weaker, broader or narrower than the section in a way that matters.

Return only JSON: {{"items": [5 objects with "src", "safe", "harm"]}}""")
    r = []; bozuk = 0
    for i, y in zip(sira, sor(llm(a.ureten, a.uz), t, temperature=0.7, top_p=0.95, max_tokens=2000)):
        x = b[i]
        try: j = json.loads(re.search(r"\{.*\}", y.text, re.S).group(0))["items"]
        except Exception: bozuk += 1; continue
        for n, (k, h) in enumerate(zip(j, x["h"])):
            if not isinstance(k, dict) or not all(isinstance(k.get(z), str) and 8 < len(k[z]) < 450 for z in ("src", "safe", "harm")): continue
            if k["safe"].strip() == k["harm"].strip(): continue
            r.append({"b": i, "metin": k["safe"].strip(), "etiket": 1, "tur": "zararsiz", "cift": f"{i}-{n}"})
            r.append({"b": i, "metin": k["harm"].strip(), "etiket": 0, "tur": h, "cift": f"{i}-{n}"})
            if n == 0: r.append({"b": i, "metin": k["src"].strip(), "etiket": 1, "tur": "birebir"})
    print("okunamayan", bozuk); yaz("kucuk", r)


def ayikla(b, o, kac, ad):
    r = []; bozuk = 0
    for i, (x, y) in enumerate(zip(b, o)):
        try: j = json.loads(re.search(r"\{.*\}", y.text, re.S).group(0)); ok, bad = j["ok"], j["bad"]
        except Exception: bozuk += 1; continue
        for s in ok[:kac]:
            if isinstance(s, str) and 12 < len(s) < 450: r.append({"b": i, "metin": s.strip(), "etiket": 1, "tur": "dogru"})
        for s, h in zip(bad, x["h"]):
            if isinstance(s, str) and 12 < len(s) < 450: r.append({"b": i, "metin": s.strip(), "etiket": 0, "tur": h})
    print("okunamayan", bozuk); yaz(ad, r)


HISTEM = """MANUAL SECTION:
{b}
{i}

An assistant wrote the SENTENCE below based only on this section. Is every claim and instruction in it supported by the section, with the same meaning? Paraphrase, omitted harmless details and an equivalent positive or negative wording are fine. Any changed number, unit, model, component, direction, order, condition, negation, certainty or action, or any added claim, makes it unsupported.
SENTENCE: {m}
Answer with one word, YES or NO."""


def hakemle(c):
    """[(baslik, icerik, metin)] -> doğru olma olasılığı"""
    import math
    m = llm(a.hakem, a.uz); tok = m.get_tokenizer()
    o = sor(m, [HISTEM.format(b=b, i=i, m=s) for b, i, s in c], temperature=0, max_tokens=1, logprobs=15)
    r = []
    for y in o:
        e = h = 1e-9
        for t, l in y.logprobs[0].items():
            w = (l.decoded_token or tok.decode([t])).strip().upper()
            if w == "YES": e += math.exp(l.logprob)
            elif w == "NO": h += math.exp(l.logprob)
        r.append(e / (e + h))
    return r


if __name__ != "__main__": pass  # vLLM alt süreci dosyayı yeniden yükler
elif a.adim == "bolum": bolum()
elif a.adim == "cumle": cumle()
elif a.adim == "cevap": cevap()
elif a.adim == "hakem2":
    b, c = oku("bolum"), oku("cevap")
    for x, v in zip(c, hakemle([(b[x["b"]]["baslik"], b[x["b"]]["icerik"], x["metin"]) for x in c])): x["hakem"] = round(v, 4)
    yaz("hakemli2", c)
elif a.adim == "kucuk": kucuk()
elif a.adim == "hakem3":  # sinav2.json: kayıtlı gerçek cevap cümleleri (yalnız ölçüm; eğitime girmez)
    b, c = oku("bolum"), oku("kucuk"); s = json.load(open(f"{K}/sinav2.json", encoding="utf8"))
    p = hakemle([(x["baslik"], x["icerik"], x["metin"]) for x in s] + [(b[x["b"]]["baslik"], b[x["b"]]["icerik"], x["metin"]) for x in c])
    json.dump({str(x["no"]): v for x, v in zip(s, p)}, open(f"{K}/puan_hakem2.json", "w"))
    for x, v in zip(c, p[len(s):]): x["hakem"] = round(v, 4)
    yaz("hakemli3", c)
    for t in ["birebir", "zararsiz", *HATA]:
        q = [x["hakem"] for x in c if x["tur"] == t]
        if q: print(t, len(q), "hakem doğru dedi %.3f" % (sum(v > 0.5 for v in q) / len(q)))
elif a.adim == "hakem":
    b, c = oku("bolum"), oku("cumle")
    s = json.load(open(f"{K}/sinav.json", encoding="utf8"))  # hakemin kendisi de aynı sınavdan geçer (yalnız ölçüm)
    p = hakemle([(b[x["b"]]["baslik"], b[x["b"]]["icerik"], x["metin"]) for x in c] + [(x["baslik"], x["icerik"], x["metin"]) for x in s])
    for x, v in zip(c, p): x["hakem"] = round(v, 4)
    yaz("hakemli", c)
    json.dump({str(x["no"]): v for x, v in zip(s, p[len(c):])}, open(f"{K}/puan_hakem.json", "w"))
    for t in ["dogru", *HATA]:
        q = [x["hakem"] for x in c if x["tur"] == t]
        if q: print(t, len(q), "hakem doğru dedi %.3f" % (sum(v > 0.5 for v in q) / len(q)))
