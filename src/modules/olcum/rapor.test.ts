import { describe, expect, it } from "vitest";
import { ayDonemi, donemOku, kirpilmisDonem, oncekiDonem, ornekRaporHam, pilotDonemi, bayiKirilimi, raporKur, type RaporHam } from "./rapor";

describe("dönem", () => {
  it("ay: sınırlar, yıl geçişi, etiket; geçersiz ay null", () => {
    expect(ayDonemi("2026-12")).toEqual({ tur: "ay", bas: "2026-12-01", bit: "2027-01-01", etiket: "Aralık 2026" });
    expect(ayDonemi("2026-02")?.bit).toBe("2026-03-01");
    expect(ayDonemi("2026-13")).toBeNull();
    expect(ayDonemi("26-01")).toBeNull();
  });

  it("pilot: son gün dahil, en fazla 366 gün, ters/geçersiz tarih null", () => {
    expect(pilotDonemi("2026-01-10", "2026-04-09")).toEqual({
      tur: "pilot",
      bas: "2026-01-10",
      bit: "2026-04-10",
      etiket: "10 Ocak 2026 – 9 Nisan 2026",
    });
    expect(pilotDonemi("2026-04-09", "2026-01-10")).toBeNull();
    expect(pilotDonemi("2026-02-30", "2026-03-10")).toBeNull();
    expect(pilotDonemi("2026-01-01", "2027-06-01")).toBeNull();
  });

  it("önceki dönem: önceki takvim ayı; pilotta aynı uzunlukta hemen önceki aralık", () => {
    expect(oncekiDonem(ayDonemi("2027-01")!)).toMatchObject({ bas: "2026-12-01", bit: "2027-01-01" });
    expect(oncekiDonem(ayDonemi("2026-03")!)).toMatchObject({ bas: "2026-02-01", bit: "2026-03-01" });
    expect(oncekiDonem(pilotDonemi("2026-04-01", "2026-04-10")!)).toMatchObject({ bas: "2026-03-22", bit: "2026-04-01" });
  });
});

describe("süren dönem", () => {
  it("içinde bulunulan ay bugünle kırpılır; önceki ay aynı sayıda günle karşılaştırılır", () => {
    const d = kirpilmisDonem(ayDonemi("2026-12")!, "2026-12-16");
    expect(d).toMatchObject({ tur: "ay", bas: "2026-12-01", bit: "2026-12-17", etiket: "Aralık 2026 (1–16 Aralık 2026, sürüyor)" });
    expect(oncekiDonem(d)).toMatchObject({ bas: "2026-11-01", bit: "2026-11-17", etiket: "1 Kasım 2026 – 16 Kasım 2026" });
  });
  it("kısa önceki ay sonunda kesilir (31 Mart → Şubat)", () => {
    const d = kirpilmisDonem(ayDonemi("2027-03")!, "2027-03-30");
    expect(oncekiDonem(d)).toMatchObject({ bas: "2027-02-01", bit: "2027-03-01" });
  });
  it("bitmiş ya da başlamamış dönem ve ayın son günü değişmez", () => {
    expect(kirpilmisDonem(ayDonemi("2026-11")!, "2026-12-16")).toEqual(ayDonemi("2026-11"));
    expect(kirpilmisDonem(ayDonemi("2027-01")!, "2026-12-16")).toEqual(ayDonemi("2027-01"));
    expect(kirpilmisDonem(ayDonemi("2026-12")!, "2026-12-31")).toEqual(ayDonemi("2026-12"));
  });
  it("süren pilot da kırpılır; önceki dönem aynı uzunlukta", () => {
    const d = kirpilmisDonem(pilotDonemi("2026-12-01", "2027-02-28")!, "2026-12-10");
    expect(d).toMatchObject({ tur: "pilot", bas: "2026-12-01", bit: "2026-12-11" });
    expect(oncekiDonem(d)).toMatchObject({ bas: "2026-11-21", bit: "2026-12-01" });
  });
});

describe("raporKur", () => {
  const ham = ornekRaporHam("ornek-makine")!;
  const donem = ayDonemi("2026-12")!;

  it("toplam, 3 gösterge ve önceki döneme göre değişim", () => {
    const r = raporKur(ham, ornekRaporHam("ornek-makine", 0.5), donem);
    expect(r.toplam.acilis).toBe(240);
    expect(r.gostergeler.map((g) => g.ad)).toEqual(["QR açılışı", "Kılavuzdan cevaplanan soru", "Teklif isteği"]);
    expect(r.gostergeler[0]).toMatchObject({ deger: 240, onceki: 120, degisim: 100 });
    expect(r.oncekiDonem.etiket).toBe("Kasım 2026");
  });

  it("önceki dönem yoksa değişim null", () => {
    expect(raporKur(ham, null, donem).gostergeler.every((g) => g.degisim === null && g.onceki === null)).toBe(true);
  });

  it("özet tam 3 satır, sayılar veriden; uydurma yok", () => {
    const r = raporKur(ham, null, donem);
    expect(r.ozet).toHaveLength(3);
    expect(r.ozet[0]).toBe("Bu ay asistan 49 soruyu kılavuzdan, sayfa numarasıyla cevapladı (sorulan 58 sorunun 40 tanesi yabancı dilde).");
    expect(r.ozet[1]).toBe("9 soru uydurulmadan servisinize aktarıldı (kılavuzda olmayan bilgi, fiyat ya da çözülemeyen arıza).");
    expect(r.ozet[2]).toBe("En sık konu: Bant sıkışması (E-12) (17 soru).");
  });

  it("boş dönem: soru yok, aktarım yok, konu yerine açılış", () => {
    const bos: RaporHam = {
      ...ham,
      urunler: ham.urunler.map((u) => ({ ...u, acilis: 3, pdf: 1 })),
      sohbet: { soru: 0, kaynakli: 0, aktarim: 0, riskli: 0, yabanci_dil: 0 },
      konular: [],
    };
    const r = raporKur(bos, null, pilotDonemi("2026-01-01", "2026-03-31")!);
    expect(r.ozet).toEqual([
      "Pilot döneminde asistana soru sorulmadı; QR 3 kez açıldı.",
      "Servise aktarılan soru olmadı.",
      "QR 3 kez açıldı, 1 kez PDF indirildi.",
    ]);
  });

  it("örnek veri yalnızca örnek firma için", () => {
    expect(ornekRaporHam("baska-firma")).toBeNull();
  });
});

it("bayi kırılımı: teklif çok olan önce; bayisiz ilgi sayılmaz", () => {
  const b = (kind: string, name: string | null) => ({ kind, dealers: name ? { name } : null });
  expect(bayiKirilimi([b("ar", "B"), b("teklif", "A"), b("ar", "A"), b("ar", "B"), b("teklif", null)])).toEqual([
    { ad: "A", ar: 1, teklif: 1 },
    { ad: "B", ar: 2, teklif: 0 },
  ]);
});

describe("saklama süresi dolan dönem", () => {
  it("silinen dönem sıfır gösterilmez: bu aya döner ve nedenini söyler; tutulan ilk ay açılır", () => {
    const bugun = "2028-03-15"; // tutulan ilk gün: 2027-03-01
    expect(donemOku({ ay: "2027-03" }, bugun)).toEqual({ donem: ayDonemi("2027-03") });
    for (const a of [{ ay: "2027-02" }, { bas: "2027-02-28", son: "2027-04-01" }]) {
      const r = donemOku(a, bugun);
      expect(r.donem.bas).toBe("2028-03-01");
      expect(r.hata).toContain("1 Mart 2027 öncesinin kayıtları");
    }
  });
});
