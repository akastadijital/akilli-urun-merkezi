import { describe, expect, it } from "vitest";
import { parcaUyarilari } from "@/lib/ai/kilavuz-uyarisi";
import {
  denetimCevabiUygula,
  denetimIstemi,
  eksikUyariAdaylari,
  ekUyarilar,
  talimatMi,
  uyariSatiriEkle,
  uyarilariEkle,
} from "./eksik-uyari";
import { denetle, type Paket } from "./paket";

const paket = (): Paket => ({
  surum: 1,
  firma: { slug: "ornek", ad: "Örnek" },
  urun: { slug: "pk-1", ad: "Paketleme", model: "PK-1" },
  kilavuz: { dil: "tr", revizyon: "1.0", yayinTarihi: "2026-12-10", pdfUrl: "https://ornek.test/k.pdf" },
  parcalar: [
    { baslik: "Elektronik kutusu", sayfaBaslangic: 34, sayfaBitis: 34, metin: "Elektronik kutusunun kapağını açın. Sigortayı yenisiyle değiştirin.", parcaEtiketi: null, risk: false, riskGozdenGecirildi: true },
    { baslik: "Nozul", sayfaBaslangic: 22, sayfaBitis: 22, metin: "UYARI: Nozul sıcakken dokunmayın. Nozulu ısıtın ve filamenti çekin.", parcaEtiketi: null, risk: true },
    { baslik: "Temizlik", sayfaBaslangic: 30, sayfaBitis: 30, metin: "Yüzeyi nemli bezle silin.", parcaEtiketi: null, risk: false },
  ],
  hataKodlari: [],
});

describe("eksik uyarı denetimi (yayın öncesi)", () => {
  it("uyarısız bölümdeki tehlikeli talimatı bulur; uyarılı bölüme ve zararsız talimata dokunmaz", () => {
    const a = eksikUyariAdaylari(paket());
    expect(a.map((x) => [x.sayfa, x.cumle])).toEqual([
      [34, "Elektronik kutusunun kapağını açın."],
      [34, "Sigortayı yenisiyle değiştirin."],
    ]);
    expect(a.every((x) => x.kabul === null && x.uyari === "")).toBe(true);
  });

  it("parçadaki ilgisiz uyarı (eldiven) elektrikle işi örtmez; aynı türden uyarı örter", () => {
    const p = paket();
    p.parcalar[0].metin = "Eldiven takmanız önerilir. Elektronik kutusunun kapağını açın.";
    expect(eksikUyariAdaylari(p).map((x) => x.cumle)).toEqual(["Elektronik kutusunun kapağını açın."]);
    p.parcalar[0].metin = "UYARI: Fişi çekmeden elektronik kutusunu açmayın. Elektronik kutusunun kapağını açın.";
    expect(eksikUyariAdaylari(p)).toEqual([]);
  });

  it("emir kipi dile göre: İngilizce 'again' Türkçe emir sanılmaz", () => {
    expect(talimatMi("Then the compressor starts again.", "en")).toBe(false);
    expect(talimatMi("Open the electronics box cover.", "en")).toBe(true);
    expect(talimatMi("Öffnen Sie die Abdeckung.", "de")).toBe(true);
    expect(talimatMi("Kapağı açın.", "tr")).toBe(true);
  });

  it("LLM eler ve uyarı önerir; kabul kararı yine insanda (null kalır); bozuk cevap listeyi değiştirmez", () => {
    const p = paket();
    const a = eksikUyariAdaylari(p);
    expect(denetimIstemi(p, a).user).toContain("STEP 1 (page 34");
    const s = denetimCevabiUygula(
      '{"items":[{"no":1,"needed":true,"warning":"Kapağı açmadan önce fişi çekin.","reason":"elektrik"},{"no":2,"needed":false},{"no":9,"needed":true,"warning":"x"}]}',
      a,
    );
    expect(s[0]).toMatchObject({ uyari: "Kapağı açmadan önce fişi çekin.", kabul: null, gerekce: "elektrik" });
    expect(s[1].kabul).toBe(false);
    expect(denetimCevabiUygula("çöp", a)).toEqual(a);
  });

  it("kabul edilen uyarı talimatın önüne işaretli satırla girer; sohbet ayıklayıcısı ve onay sayfası onu görür", () => {
    const p = paket();
    const a = eksikUyariAdaylari(p).map((x, i) => (i === 0 ? { ...x, kabul: true, uyari: "Kapağı açmadan önce fişi çekin." } : { ...x, kabul: false }));
    const s = uyarilariEkle(p, a);
    expect(s.eklenen).toBe(1);
    expect(s.hatalar).toEqual([]);
    const c = s.paket.parcalar[0];
    expect(c.metin).toBe("⚠ EK UYARI: Kapağı açmadan önce fişi çekin.\nElektronik kutusunun kapağını açın. Sigortayı yenisiyle değiştirin.");
    expect(c.risk).toBe(true);
    expect(ekUyarilar(c.metin)).toEqual(["Kapağı açmadan önce fişi çekin."]);
    const kayit = { id: "c0", pageStart: 34, sectionTitle: c.baslik, partTag: null, isRisk: true, content: c.metin };
    expect(parcaUyarilari(kayit, [kayit]).map((u) => u.metin)).toEqual(["⚠ EK UYARI: Kapağı açmadan önce fişi çekin."]);
    expect(denetle(s.paket).hatalar).toEqual([]);
    // Özgün paket değişmez; ikinci kez eklemek yinelemez
    expect(p.parcalar[0].metin).not.toContain("EK UYARI");
    expect(uyarilariEkle(s.paket, a).paket.parcalar[0].metin).toBe(c.metin);
  });

  it("kabul edilip metni boş bırakılan aday hata verir", () => {
    const p = paket();
    const a = eksikUyariAdaylari(p).map((x) => ({ ...x, kabul: true }));
    expect(uyarilariEkle(p, a).hatalar.length).toBe(2);
  });
});

describe("uyariSatiriEkle (sihirbaz 5. adım)", () => {
  it("numaralı adımın numarasıyla metninin arasına girmez", () => {
    expect(uyariSatiriEkle("RAISE THE KNIFE:\n1. Remove the guard.\n2. Lift.", "Remove the guard.", "Unplug first.", "en")).toMatch(/KNIFE:\n+⚠ ADDED WARNING: Unplug first\.\n1\. Remove the guard\.\n2\. Lift\./);
  });

  const metin = "Elektronik kutusunun kapağını açın. Sigortayı yenisiyle değiştirin.";
  it("uyarıyı talimatın hemen önüne, kendi satırına yazar; ikinci kez yazmaz", () => {
    const y = uyariSatiriEkle(metin, "Elektronik kutusunun kapağını açın.", "Fişi prizden çekin.", "tr");
    expect(y).toBe(`⚠ EK UYARI: Fişi prizden çekin.\n${metin}`);
    expect(uyariSatiriEkle(y, "Elektronik kutusunun kapağını açın.", "Fişi prizden çekin.", "tr")).toBe(y);
  });
  it("uyarısı eklenmiş talimat yeniden aday olmaz; uyarı kılavuzun uyarı cümlesi sayılır", () => {
    const p = paket();
    const ilk = eksikUyariAdaylari(p).filter((a) => a.parca === 0);
    expect(ilk.length).toBeGreaterThan(0);
    let m = p.parcalar[0].metin;
    for (const a of ilk) m = uyariSatiriEkle(m, a.cumle, "Makineyi kapatın, fişini çekin ve enerjiyi kesin.", "tr");
    p.parcalar[0].metin = m;
    expect(eksikUyariAdaylari(p).filter((a) => a.parca === 0)).toEqual([]);
    expect(parcaUyarilari({ id: "x", pageStart: 34, sectionTitle: "Elektronik kutusu", partTag: null, isRisk: true, content: m }, []).length).toBe(1);
  });
  it("veritabanı taslağı biçimiyle de çalışır (yalnızca dil, başlık, sayfa, metin)", () => {
    const g = { kilavuz: { dil: "en" as const }, parcalar: [{ baslik: "Fuse", sayfaBaslangic: 53, metin: "Open the electronics box cover and replace the fuse." }] };
    expect(eksikUyariAdaylari(g).map((a) => a.sayfa)).toEqual([53]);
  });
});

describe("eksik uyarı adayları: yanlış alarm süzgeci", () => {
  const g = (metin: string) => ({ kilavuz: { dil: "en" as const }, parcalar: [{ baslik: "Bölüm", sayfaBaslangic: 5, metin }] });
  it("kendisi uyarı ya da önlem olan talimat, menü adımı ve başlık kırıntısı aday değildir", () => {
    for (const m of [
      "KEEP FINGERS CLEAR of the Auger and Cutting Blades AT ALL TIMES.",
      "Keep children and bystanders away while operating a power tool.",
      "Use saw blade guard, anti-kickback pawls, and riving knife assembly for every possible operation.",
      "In the case the machine is not used for a long time, remove the power plug from the plug receptacle.",
      "Turn air and electrical supplies off when machine is not in use.",
      "Press Enter and the pressure setting flashes and can be changed by using the Up & Down Arrows.",
      "SAW BLADE GUARD, ANTI-KICKBACK PAWLS AND RIVING KNIFE",
      "• Push stick – A wooden or plastic stick that is used to push a small workpiece through the saw blade.",
    ])
      expect(eksikUyariAdaylari(g(m)), m).toEqual([]);
  });
  it("koruyucu sökme, sigorta değiştirme ve kablo kontrolü aday kalır", () => {
    for (const m of [
      "Remove blade guard and anti-kickback pawls.",
      "Replace fuse or reset breaker in the control box.",
      "Please check the wiring of the heaters and thermistors.",
    ])
      expect(eksikUyariAdaylari(g(m)).length, m).toBe(1);
  });
});
