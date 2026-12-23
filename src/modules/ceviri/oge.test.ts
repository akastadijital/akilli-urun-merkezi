import { describe, expect, it } from "vitest";
import { ceviriPaketi, ceviriRevizyonu, dagit, insanKusurlari, kalanKusurlar, metinListesi, nedenTr, siradakiler, type Metinler, type Oge } from "./oge";

const m = (metin: string, ek: Partial<Metinler> = {}): Metinler => ({ baslik: null, metin, neden: null, cozum: null, ...ek });
const oge = (id: string, ek: Partial<Oge> = {}): Oge => ({
  id, tur: "bolum", kod: null, sayfa: 3, sayfaBitis: 4, etiket: null, risk: false, kaynak: m("Clean the belt.", { baslik: "Cleaning" }), ceviri: null, durum: "bekliyor", kusurlar: [], ...ek,
});

describe("çeviri sırası", () => {
  it("bekleyenler sırayla, sınıra kadar; tek uzun bölüm de gider; bitenler atlanır", () => {
    const uzun = (id: string) => oge(id, { kaynak: m("x".repeat(5000)) });
    expect(siradakiler([oge("a", { durum: "auto" }), uzun("b"), uzun("c")]).map((o) => o.id)).toEqual(["b"]);
    expect(siradakiler([oge("a", { kaynak: m("x".repeat(9000)) })])).toHaveLength(1);
    expect(siradakiler(Array.from({ length: 30 }, (_, i) => oge(String(i))))).toHaveLength(12);
    expect(siradakiler([oge("a", { durum: "review" }), oge("b", { durum: "human" })])).toEqual([]);
  });
  it("boş alan gitmez, çeviriler doğru öğenin doğru alanına döner", () => {
    const kod = oge("k", { tur: "kod", kod: "E-12", kaynak: m("Jam", { cozum: "Clear it" }) });
    const ogeler = [oge("a"), kod];
    expect(metinListesi(ogeler)).toEqual(["Cleaning", "Clean the belt.", "Jam", "Clear it"]);
    const r = dagit(ogeler, metinListesi(ogeler).map((x) => ({ metin: `F ${x}`, kusurlar: x === "Jam" ? [{ kaynak: x, ceviri: "", neden: "empty" }] : [] })));
    expect(r[0].ceviri).toEqual(m("F Clean the belt.", { baslik: "F Cleaning" }));
    expect(r[1].ceviri).toEqual(m("F Jam", { cozum: "F Clear it" }));
    expect(r.map((x) => x.kusurlar.length)).toEqual([0, 1]);
  });
});

describe("insan düzeltmesi", () => {
  const k = m("WARNING: Do not exceed 6 bar.\nClean the belt.");
  it("eksiksiz çeviri geçer; sayı, yasak, uyarı düzeyi ve boş alan yakalanır", () => {
    const dene = (metin: string) => insanKusurlari(k, m(metin), "en", "fr").map(nedenTr);
    expect(dene("AVERTISSEMENT : Ne dépassez pas 6 bar.\nNettoyez la courroie.")).toEqual([]);
    expect(dene("AVERTISSEMENT : Ne dépassez pas 8 bar.\nNettoyez la courroie.")[0]).toMatch(/sayı/);
    expect(dene("AVERTISSEMENT : Dépassez 6 bar.\nNettoyez la courroie.")[0]).toMatch(/Yasak/);
    expect(dene("ATTENTION : Ne dépassez pas 6 bar.\nNettoyez la courroie.")[0]).toMatch(/AVERTISSEMENT/);
    expect(dene(" ")[0]).toMatch(/boş/);
  });
  it("iki yasaktan biri düşerse ya da tersine yazılırsa öbürü onu örtmez", () => {
    const iki = m("Do not open the cover. Do not touch the blade.\nSmoking is prohibited here.");
    const dene = (metin: string) => insanKusurlari(iki, m(metin), "en", "fr").map(nedenTr);
    expect(dene("N’ouvrez pas le capot. Ne touchez pas la lame.\nIl est interdit de fumer ici.")).toEqual([]);
    expect(dene("N’ouvrez pas le capot. Touchez la lame ici.\nIl est interdit de fumer ici.")).toEqual([expect.stringMatching(/Yasak/)]);
    expect(dene("N’ouvrez pas le capot de la machine ici.\nIl est interdit de fumer ici.")).toEqual([expect.stringMatching(/cümle sayısı/)]);
    expect(dene("N’ouvrez pas le capot. Ne touchez pas la lame.")).toEqual([expect.stringMatching(/Satır sayısı/)]);
    expect(dene("N’ouvrez pas le capot. Ne touchez pas la lame.\nVous pouvez fumer ici.")).toEqual([expect.stringMatching(/Yasak/)]);
  });
  it("denetimin reddettiği cümle metinde aynen duruyorsa düzeltilmemiştir", () => {
    const kusur = { kaynak: "Close the valve.", ceviri: "Ouvrez la vanne.", neden: "meaning changed: open" };
    const bos = { kaynak: "Clean it.", ceviri: "", neden: "empty" };
    expect(kalanKusurlar([kusur, bos], m("Ouvrez  la\nvanne. Nettoyez."))).toEqual([kusur]);
    expect(kalanKusurlar([kusur, bos], m("Fermez la vanne. Clean it."))).toEqual([bos]);
    expect(kalanKusurlar([kusur, bos], m("Fermez la vanne. Nettoyez-le."))).toEqual([]);
  });
});

describe("çeviri revizyonu", () => {
  it("kaynağınkiyle aynı; yayınlandıysa -T2, -T3; taslak yenilenir", () => {
    expect(ceviriRevizyonu("Rev. 1", [])).toBe("Rev. 1");
    expect(ceviriRevizyonu("Rev. 1", [{ revizyon: "Rev. 1", durum: "draft" }])).toBe("Rev. 1");
    expect(ceviriRevizyonu("Rev. 1", [{ revizyon: "Rev. 1", durum: "published" }])).toBe("Rev. 1-T2");
    expect(ceviriRevizyonu("Rev. 1", [{ revizyon: "Rev. 1", durum: "superseded" }, { revizyon: "Rev. 1-T2", durum: "published" }])).toBe("Rev. 1-T3");
    expect(ceviriRevizyonu("x".repeat(40), [{ revizyon: "x".repeat(40), durum: "published" }])).toHaveLength(40);
    // Aynı adı başka kaynağın çevirisi kullanıyorsa üstüne yazılmaz.
    expect(ceviriRevizyonu("R1", [], ["R1"])).toBe("R1-T2");
    expect(ceviriRevizyonu("R1", [{ revizyon: "R1-T2", durum: "draft" }], ["R1"])).toBe("R1-T2");
  });
});

describe("çeviri paketi", () => {
  const bilgi = {
    firma: { slug: "f", ad: "F" }, urun: { slug: "u", ad: "U", model: "M", seri: null }, kaynak: { dil: "en" as const, revizyon: "R1" },
    dil: "fr" as const, revizyon: "R1", tarih: "2026-12-22", pdfUrl: "https://x/y.pdf",
  };
  const hazir = oge("a", { risk: true, etiket: "kayis", ceviri: m("Nettoyez", { baslik: "Nettoyage" }), durum: "auto" });
  it("sayfa, risk ve etiket kaynaktan gelir; kontrol bekleyen ya da eksik öğeyle paket kurulmaz", () => {
    const p = ceviriPaketi(bilgi, [hazir, oge("k", { tur: "kod", kod: "E-1", sayfa: 9, ceviri: m("Bourrage"), durum: "human" })]);
    expect(p.parcalar).toEqual([{ baslik: "Nettoyage", sayfaBaslangic: 3, sayfaBitis: 4, metin: "Nettoyez", parcaEtiketi: "kayis", risk: true }]);
    expect(p.hataKodlari).toEqual([{ kod: "E-1", anlam: "Bourrage", sayfa: 9 }]);
    expect(p.kilavuz).toMatchObject({ dil: "fr", kaynakDil: "en", kaynakRevizyon: "R1" });
    expect(() => ceviriPaketi(bilgi, [hazir, oge("b")])).toThrow(/1 öğe/);
    expect(() => ceviriPaketi(bilgi, [{ ...hazir, durum: "review" }])).toThrow();
  });
});

describe("denetim nedenleri Türkçe", () => {
  it.each(["empty", "missing numbers: 5", "a code or model name was changed", "the unit of 6 was changed or dropped", "wrong elision before a consonant: qu’commerciales", "missing elision before a vowel: que à", "meaning changed: open", "meaning changed: not confirmed by the reviewer", 'the signal word must stay at the start as "X"'])("%s", (n) =>
    expect(nedenTr(n)).not.toBe(n));
});
