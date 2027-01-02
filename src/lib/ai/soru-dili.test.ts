import { readFileSync, globSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cevapDili, soruDili } from "./soru-dili";

describe("soruDili", () => {
  it.each([
    ["makine çalışmıyor ne yapmalıyım", "tr"],
    ["makine calismiyor ne yapmaliyim", "tr"],
    ["bıçağı nasıl değiştiririm", "tr"],
    ["merhaba", "tr"],
    ["E-12 hatası", "tr"],
    ["how do I change the blade", "en"],
    ["belt is loose", "en"],
    ["what does E-12 mean", "en"],
    ["hello", "en"],
    ["Die Maschine läuft nicht an", "de"],
    ["Was bedeutet Fehler E-12?", "de"],
    ["Düse ist verstopft", "de"],
    ["Hallo", "de"],
  ] as const)("%s → %s", (metin, dil) => {
    expect(soruDili(metin)).toBe(dil);
  });

  it.each(["E-12", "ok", "pedal", "PTO", "", "12 mm"])("emin olunmayan metin (%s) → null", (metin) => {
    expect(soruDili(metin)).toBeNull();
  });

  it("depodaki bütün test sorularında yanlış dil yok (tanınmayan sayfa dilinde kalır)", () => {
    const yanlis: string[] = [];
    let toplam = 0;
    for (const f of globSync("musteriler/*/*/islenmis/test-sorulari*.json")) {
      // Son sınav seti (test-sorulari-son.*) yalnızca son kapı ölçümünde açılır: geliştirme testleri ona göre ayarlanmaz.
      if (/test-sorulari-(?:son|kapali)\./.test(f)) continue;
      const m = f.match(/\.(tr|en|de)\.json$/);
      if (!m) continue;
      const j = JSON.parse(readFileSync(f, "utf8"));
      for (const q of (Array.isArray(j) ? j : j.sorular ?? []) as { soru: string; dil?: string }[]) {
        toplam++;
        const d = soruDili(q.soru);
        if (d !== null && d !== (q.dil ?? m[1])) yanlis.push(`${q.dil ?? m[1]}→${d}: ${q.soru}`);
      }
    }
    expect(toplam).toBeGreaterThan(500);
    expect(yanlis).toEqual([]);
  });
});

describe("cevapDili", () => {
  it("soru dili belliyse o", () => {
    expect(cevapDili({ locale: "en", question: "kayış gevşek" })).toBe("tr");
  });
  it("soru belirsizse önceki kullanıcı turu; asistan turu sayılmaz", () => {
    expect(cevapDili({ locale: "en", question: "E-12", history: [{ role: "user", text: "Der Fehler ist auf dem Display" }] })).toBe("de");
    expect(cevapDili({ locale: "en", question: "E-12", history: [{ role: "assistant", text: "makine çalışmıyor" }] })).toBe("en");
  });
  it("hiçbiri belli değilse sayfa dili", () => {
    expect(cevapDili({ locale: "de", question: "E-12" })).toBe("de");
  });
});

describe("answerQuestion: kılavuz sayfanın dilinden yüklenir", () => {
  it("sayfaDili verilirse store.load o dille çağrılır, verilmezse req.locale ile", async () => {
    const { answerQuestion } = await import("./answer");
    const yuklenen: string[] = [];
    const store = { load: async (_slug: string, dil: string) => (yuklenen.push(dil), null) };
    const req = { productSlug: "pk-200", locale: "tr" as const, sessionId: "dil-testi", question: "kayış gevşek" };
    await answerQuestion(req, { store, sayfaDili: "en" });
    await answerQuestion(req, { store });
    expect(yuklenen).toEqual(["en", "tr"]);
  });
});
