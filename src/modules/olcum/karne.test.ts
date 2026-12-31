// Yönetim karnesi: yalnızca ölçülen sayı, doğru durum, doğru öncelik. Bu sayfa müşterinin patronuna gider.
import { describe, expect, it } from "vitest";
import type { UyumGirdisi } from "@/lib/uyum/denetim";
import { karneKur } from "./karne";
import { ayDonemi, ornekBolumler, ornekRaporHam, raporKur, type RaporHam } from "./rapor";

const ham = ornekRaporHam("ornek-makine")!;
const donem = ayDonemi("2026-11")!;
const rapor = (ek: Partial<RaporHam> = {}, once: RaporHam | null = ornekRaporHam("ornek-makine", 0.5)) => raporKur({ ...ham, ...ek }, once, donem, ornekBolumler);

const urun = (model: string, ek: Partial<UyumGirdisi> = {}, eposta: string | null = "servis@example.com"): UyumGirdisi => ({
  urun: { slug: model.toLowerCase(), ad: "Makine", model, seriAraligi: "1-100", durum: "published" },
  firma: { ad: "Firma", servisEposta: eposta, servisWhatsapp: null },
  kilavuzlar: [{ dil: "de", revizyon: "A", durum: "published", pdfUrl: "https://example.com/a.pdf", onaylayan: "Ayşe Yılmaz (onay bağlantısıyla)", onayBaglantisi: true, parcaSayisi: 10, riskliParca: 3 }],
  hedefDiller: ["de"],
  beyanUrl: "https://example.com/beyan.pdf",
  ...ek,
});
const alan = (k: ReturnType<typeof karneKur>, kod: string) => k.alanlar.find((a) => a.kod === kod)!;

describe("karneKur", () => {
  it("dört alan; sayılar rapordan, önceki dönem yanında", () => {
    const k = karneKur(rapor(), [urun("A-1")]);
    expect(k.alanlar.map((a) => a.kod)).toEqual(["kullanim", "destek", "satis", "uyum"]);
    expect(alan(k, "kullanim")).toMatchObject({ durum: "iyi", sayi: "240", onceki: "120", aciklama: "4 ülkeden; en çok Almanya (%41). En çok okunan bölüm: Arıza kodları (PK-200)." });
    expect(alan(k, "destek")).toMatchObject({ durum: "iyi", sayi: "%84" });
    expect(alan(k, "satis")).toMatchObject({ durum: "iyi", sayi: "21", onceki: "11" });
    expect(alan(k, "uyum")).toMatchObject({ durum: "iyi", sayi: "1 / 1", onceki: null });
    expect(k.ozet).toBe("Ürün sayfalarınız 240 kez ziyaret edildi, asistan 49 soruyu kılavuzdan cevapladı, 21 ziyarette teklif ya da yedek parça istendi.");
  });

  it("cevap oranı %80'in altındaysa dikkat; soru yoksa başarı gösterilmez", () => {
    const s = { ...ham.sohbet, soru: 100, kaynakli: 79 };
    expect(alan(karneKur(rapor({ sohbet: s }), null), "destek")).toMatchObject({ durum: "dikkat", sayi: "%79" });
    const bos = karneKur(rapor({ sohbet: { soru: 0, kaynakli: 0, aktarim: 0, riskli: 0, yabanci_dil: 0 } }), null);
    expect(alan(bos, "destek")).toMatchObject({ durum: "veri-yok", sayi: "—", aciklama: "Bu dönemde asistana soru sorulmadı." });
  });

  it("hiç açılmayan dönem iyi görünmez", () => {
    const k = karneKur(rapor({ urunler: ham.urunler.map((u) => ({ ...u, acilis: 0, teklif: 0 })), ulkeler: [] }), null);
    expect(alan(k, "kullanim").durum).toBe("dikkat");
    expect(alan(k, "satis").durum).toBe("veri-yok");
    expect(k.ozet).toBe("Bu dönemde ürün sayfalarınız açılmadı.");
  });

  it("uyum: en kötü ürün belirler; taslak ürün sayılmaz; okunamazsa 'tamam' denmez", () => {
    const taslak = urun("T-1");
    taslak.urun.durum = "draft";
    const k = karneKur(rapor(), [urun("A-1"), urun("B-1", {}, null), taslak]);
    expect(alan(k, "uyum")).toMatchObject({ durum: "eksik", sayi: "1 / 2", aciklama: "1 üründe eksik madde var." });
    expect(alan(karneKur(rapor(), null), "uyum")).toMatchObject({ durum: "veri-yok", sayi: "—" });
    expect(alan(karneKur(rapor(), []), "uyum")).toMatchObject({ durum: "eksik", aciklama: "Yayında ürün yok." });
  });
  it("uyum: kılavuzu bizde olmayan ürün uygun sayılmaz, denetlenmediği yazar", () => {
    const yalniz3d = urun("U-1", { kilavuzlar: [], kilavuzsuz: true });
    const k = alan(karneKur(rapor(), [urun("A-1"), yalniz3d]), "uyum");
    expect(k).toMatchObject({ durum: "dikkat", sayi: "1 / 1" });
    expect(k.aciklama).toMatch(/1 ürünün kılavuzu bizde değil, denetlenmedi/);
    expect(alan(karneKur(rapor(), [yalniz3d]), "uyum")).toMatchObject({ durum: "veri-yok", sayi: "—", aciklama: "1 ürünün kılavuzu bizde değil, denetlenmedi." });
  });

  it("işler: emniyet isteği en başta, aynı uyum eksiği modelleriyle tek satır, sığmayan iş sayısı yazılır", () => {
    const k = karneKur(
      rapor({
        aktarim_konulari: [
          { konu: "kılavuzda olmayan kod: E-99", soru: 6 },
          { konu: "emniyet donanımını devre dışı bırakma isteği", soru: 2 },
          { konu: "fiyat / yedek parça talebi", soru: 4 },
        ],
      }),
      [urun("A-1", {}, null), urun("B-1", {}, null)],
    );
    expect(k.isler[0]).toMatch(/^Sahadan 2 kez emniyet donanımını devre dışı bırakma isteği geldi; asistan reddetti\./);
    expect(k.isler[1]).toMatch(/^A-1, B-1 · Basılı kopya için servis e-postası ya da WhatsApp eklenmeli\. Firmanın servis e-postası ve WhatsApp/);
    expect(k.isler[2]).toBe("Polonya: 37 ziyaret var, Lehçe kılavuz yok. Makine bu ülkeye satılıyorsa kılavuzun Lehçe olması gerekir.");
    expect(k.isler).toHaveLength(4);
    // Sığmayanlar: fiyat sorusu ve servis iletişimi uyarısı.
    expect(k.kalanIs).toBe(2);
  });

  it("dil önerisi yalnızca tek resmî dilli AB ülkesi, yeterli ziyaret ve eksik dil varsa", () => {
    const isler = (ulkeler: RaporHam["ulkeler"]) => karneKur(rapor({ ulkeler }), [urun("A-1")]).isler.join("\n");
    expect(isler([{ ulke: "BE", oturum: 50 }, { ulke: "US", oturum: 50 }, { ulke: "??", oturum: 50 }])).toBe("");
    expect(isler([{ ulke: "PL", oturum: 4 }])).toBe("");
    expect(isler([{ ulke: "DE", oturum: 50 }])).toBe("");
    expect(isler([{ ulke: "IT", oturum: 9 }])).toContain("İtalya: 9 ziyaret var, İtalyanca kılavuz yok.");
  });

  it("yayında olup hiç açılmayan ürün bildirilir; kısa dönemde bildirilmez", () => {
    const urunler = [...ham.urunler, { ...ham.urunler[0], slug: "x-9", model: "X-9", acilis: 0 }];
    const kilavuzlar = [...ham.kilavuzlar, { ...ham.kilavuzlar[0], urun: "x-9" }];
    const ek = { urunler, kilavuzlar, ulkeler: [] };
    expect(karneKur(rapor(ek), [urun("A-1")]).isler).toEqual(["Bu dönemde hiç açılmayan ürün sayfası: X-9. QR etiketinin makineye takıldığını denetleyin."]);
    const kisa = raporKur({ ...ham, ...ek }, null, { ...donem, bit: "2026-11-05" });
    expect(karneKur(kisa, [urun("A-1")]).isler).toEqual([]);
  });

  it("iş listesi yapılacak işi söyler: konu özeti ve uyum maddesi ham yazılmaz", () => {
    const isler = (aktarim_konulari: RaporHam["aktarim_konulari"], g = urun("A-1")) => karneKur(rapor({ ulkeler: [], aktarim_konulari }), [g]).isler;
    expect(isler([{ konu: "kılavuzda olmayan kod: E-99", soru: 6 }, { konu: "kod: e-12", soru: 3 }, { konu: "parça: basinc_sensoru", soru: 2 }, { konu: "yakın bölüm: Bant sıkışması (E-12)", soru: 1 }])).toEqual([
      "Kılavuzda olmayan E-99 kodu 6 kez soruldu. Kılavuza eklenmesi önerilir.",
      "E-12 koduyla ilgili 3 soru servise aktarıldı. Kılavuza açıklama eklenmesi önerilir.",
      '"basinc sensoru" parçasıyla ilgili 2 soru servise aktarıldı. Kılavuza açıklama eklenmesi önerilir.',
      '"Bant sıkışması (E-12)" bölümüyle ilgili 1 soru servise aktarıldı. Kılavuza açıklama eklenmesi önerilir.',
    ]);
    const test = urun("A-1");
    test.kilavuzlar[0].onaylayan = "TEST — üretici onayı değildir";
    expect(isler([], test)).toEqual(["A-1 · Kılavuzun üretici onayı ya da onayın kanıtı tamamlanmalı. Test onayı (üretici onayı değil): Almanca."]);
  });

  it("tanınmayan aktarım konusu iş üretmez", () => {
    expect(karneKur(rapor({ ulkeler: [], aktarim_konulari: [{ konu: "bilinmeyen", soru: 9 }] }), [urun("A-1")]).isler).toEqual([]);
  });
});
