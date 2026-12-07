import { describe, expect, it } from "vitest";
import {
  aktarimEki,
  aktarimSonrasi,
  formDamgasi,
  kilavuzDegisir,
  urunSahipligi,
  kontrolMaddeleri,
  kontrolSonrasi,
  onizlemeSonrasi,
  yayinKarari,
  yayinKaydet,
  yayinOncesi,
  yayinSonrasi,
} from "./akis";
import type { KurulumTaslagi, UrunTaslagi } from "./taslak";

const urun = (o: Partial<UrunTaslagi> = {}): UrunTaslagi => ({
  slug: "pk-200",
  ad: "Paketleme",
  model: "PK-200",
  adim: 4,
  kilitli: false,
  kilavuz: { dil: "tr", revizyon: "Rev. 3", tarih: "2026-11-01", pdf: "https://y/k.pdf" },
  ...o,
});
const taslak = (urunler: UrunTaslagi[] = [urun(), urun({ slug: "pk-300", adim: 3, kilavuz: undefined })]): KurulumTaslagi => ({
  firmaSlug: "ornek-makine",
  adim: 4,
  guncelleme: "2026-12-08T10:00:00.000Z",
  veri: {
    firma: { slug: "ornek-makine", ad: "Örnek", logo: "https://y/logo.png", whatsapp: "905321234567", eposta: "s@f.com" },
    firmaKilitli: false,
    urunEkleme: false,
    urunler,
  },
});

describe("formDamgasi", () => {
  it("boş damga eski formdan gelmiş sayılır", () => {
    expect(formDamgasi("")).toEqual({ tamam: false, neden: "Bu kurulum başka bilgisayarda değişti; sayfayı yenileyin." });
    expect(formDamgasi("2026-12-08T10:00:00.000Z")).toEqual({ tamam: true, damga: "2026-12-08T10:00:00.000Z" });
  });
});

describe("formDamgasi: kayıtlı damgayla", () => {
  it("formdaki damga kayıtlıdan farklıysa (eski sayfa) yazmadan önce reddedilir", () => {
    expect(formDamgasi("2026-12-08T10:00:00.000Z", "2026-12-08T11:00:00.000Z")).toEqual({
      tamam: false,
      neden: "Bu kurulum başka bilgisayarda değişti; sayfayı yenileyin.",
    });
    expect(formDamgasi("2026-12-08T10:00:00.000Z", "2026-12-08T10:00:00.000Z")).toEqual({
      tamam: true,
      damga: "2026-12-08T10:00:00.000Z",
    });
  });
});

describe("urunSahipligi", () => {
  it("çekirdekte yoksa ya da aynı firmanınsa null; başka firmanınsa hata", () => {
    expect(urunSahipligi(null, "ornek-makine")).toBeNull();
    expect(urunSahipligi("ornek-makine", "ornek-makine")).toBeNull();
    expect(urunSahipligi("baska-firma", "ornek-makine")).toBe("Bu ürün adresi başka bir firmaya ait.");
  });
});

describe("kilavuzDegisir", () => {
  it("kilitli üründe kılavuz değiştirilemez", () => {
    expect(kilavuzDegisir(urun())).toBeNull();
    expect(kilavuzDegisir(urun({ kilitli: true }))).toBe(
      "Bu ürünün kılavuzu aktarıldı; dil, revizyon ve PDF artık değiştirilemez.",
    );
  });
});

describe("aktarimEki", () => {
  it("firma logosu, ilk fotoğraf, 3. adım PDF'i ve servis kanalları; boşlar gönderilmez", () => {
    const t = taslak();
    expect(aktarimEki(t, urun({ foto: "https://y/foto.jpg" }))).toEqual({
      logo_url: "https://y/logo.png",
      image_url: "https://y/foto.jpg",
      pdf_url: "https://y/k.pdf",
      service_whatsapp: "905321234567",
      service_email: "s@f.com",
    });
    const t2 = { ...t, veri: { ...t.veri, firma: { slug: "ornek-makine", ad: "Örnek" } } };
    expect(aktarimEki(t2, urun())).toEqual({ pdf_url: "https://y/k.pdf" });
  });
});

describe("aktarimSonrasi", () => {
  it("firma ve ürün kilitlenir, ürün 5. adıma geçer, diğer ürün değişmez", () => {
    const t = taslak();
    const s = aktarimSonrasi(t, "pk-200", ["uyarı 1"]);
    expect(s.veri.firmaKilitli).toBe(true);
    expect(s.adim).toBe(5);
    const u = s.veri.urunler.find((x) => x.slug === "pk-200")!;
    expect(u).toMatchObject({ kilitli: true, adim: 5, paketUyarilari: ["uyarı 1"] });
    expect(s.veri.urunler.find((x) => x.slug === "pk-300")).toEqual(t.veri.urunler[1]);
    expect(t.veri.firmaKilitli).toBe(false);
  });
  it("yeniden aktarımda kontrol işaretleri sıfırlanır, ileri adım 5'e döner", () => {
    const t = taslak([urun({ kilitli: true, adim: 6, kontrol: { "kod:E-14": true } })]);
    const u = aktarimSonrasi(t, "pk-200", []).veri.urunler[0];
    expect(u.adim).toBe(5);
    expect(u.kontrol).toBeUndefined();
  });
});

const icerik = {
  parcalar: [
    { baslik: "Güvenlik", sayfa: "3–4", risk: true, metin: "Yüksek voltaj." },
    { baslik: "Temizlik", sayfa: "9", risk: false, metin: "Bez ile silin." },
  ],
  hataKodlari: [{ kod: "E-14", anlam: "Basınç düşük", sayfa: 22 }],
};

describe("kontrolMaddeleri", () => {
  it("risk parçaları, paket uyarıları ve hata kodları; risksiz parça yok", () => {
    expect(kontrolMaddeleri(icerik, ["parcalar[1]: EKSİK"]).map((m) => [m.anahtar, m.tur])).toEqual([
      ["risk:3–4:Güvenlik", "risk"],
      ["uyari:0", "uyari"],
      ["kod:E-14", "kod"],
    ]);
  });
});

describe("kontrolSonrasi", () => {
  const maddeler = kontrolMaddeleri(icerik, []).map((m) => m.anahtar);
  const t = taslak([urun({ kilitli: true, adim: 5 })]);
  it("kaydet: işaretler yazılır, adım değişmez; bilinmeyen anahtar atılır", () => {
    const r = kontrolSonrasi(t, "pk-200", ["kod:E-14", "uydurma"], maddeler, false);
    expect("t" in r && r.t.veri.urunler[0]).toMatchObject({ adim: 5, kontrol: { "kod:E-14": true } });
    expect("t" in r && Object.keys(r.t.veri.urunler[0].kontrol ?? {})).toEqual(["kod:E-14"]);
  });
  it("devam: hepsi işaretli değilse hata", () => {
    expect(kontrolSonrasi(t, "pk-200", ["kod:E-14"], maddeler, true)).toEqual({
      neden: "Devam etmek için her maddeyi gözden geçirin.",
    });
  });
  it("devam: hepsi işaretliyse ürün 6. adıma geçer", () => {
    const r = kontrolSonrasi(t, "pk-200", maddeler, maddeler, true);
    expect("t" in r && r.t.veri.urunler[0].adim).toBe(6);
    expect("t" in r && r.t.adim).toBe(6);
  });
  it("kilitli olmayan (aktarılmamış) üründe hata", () => {
    expect(kontrolSonrasi(taslak(), "pk-200", [], [], true)).toEqual({ neden: "Önce paketi aktarın (4. adım)." });
  });
});

describe("onizlemeSonrasi (6 → 7)", () => {
  it("kontrolü bitmiş ürün 7. adıma geçer", () => {
    const r = onizlemeSonrasi(taslak([urun({ kilitli: true, adim: 6 })]), "pk-200");
    expect("t" in r && r.t.veri.urunler[0].adim).toBe(7);
    expect("t" in r && r.t.adim).toBe(7);
  });
  it("kontrolü bitmemiş ürün geçemez", () => {
    expect(onizlemeSonrasi(taslak([urun({ kilitli: true, adim: 5 })]), "pk-200")).toEqual({
      neden: "Önce 5. adımda her maddeyi gözden geçirin.",
    });
  });
  it("ileri adımdaki ürün geri düşmez", () => {
    const r = onizlemeSonrasi(taslak([urun({ kilitli: true, adim: 8, yayinda: true })]), "pk-200");
    expect("t" in r && r.t.veri.urunler[0].adim).toBe(8);
  });
});

describe("yayinOncesi", () => {
  it("ürün yoksa hata", () =>
    expect(yayinOncesi(taslak(), "yok")).toEqual({ neden: "Ürün bu kurulumda yok; Ürünler adımından seçin." }));
  it("aktarılmamış (kilitsiz) ürün yayınlanamaz", () =>
    expect(yayinOncesi(taslak([urun({ adim: 6 })]), "pk-200")).toEqual({ neden: "Önce paketi aktarın (4. adım)." }));
  it("kontrol bitmeden (adım < 6) yayınlanamaz", () =>
    expect(yayinOncesi(taslak([urun({ kilitli: true, adim: 5 })]), "pk-200")).toEqual({
      neden: "Önce 5. adımda her maddeyi gözden geçirin.",
    }));
  it("zaten yayındaysa yeniden yayınlanmaz", () =>
    expect(yayinOncesi(taslak([urun({ kilitli: true, adim: 8, yayinda: true })]), "pk-200")).toEqual({
      neden: "Bu ürün zaten yayında.",
    }));
  it("kilitli, kontrolü bitmiş ürün: ürün ve kılavuz döner", () => {
    const r = yayinOncesi(taslak([urun({ kilitli: true, adim: 7 })]), "pk-200");
    expect("u" in r && r.u.slug).toBe("pk-200");
    expect("u" in r && r.kilavuz.revizyon).toBe("Rev. 3");
  });
});

describe("yayinSonrasi", () => {
  it("ürün yayında, 8. adımda; diğer ürün değişmez", () => {
    const t = taslak([urun({ kilitli: true, adim: 7 }), urun({ slug: "pk-300", adim: 3, kilavuz: undefined })]);
    const r = yayinSonrasi(t, "pk-200");
    expect(r.veri.urunler[0]).toMatchObject({ yayinda: true, adim: 8 });
    expect(r.veri.urunler[1]).toEqual(t.veri.urunler[1]);
    expect(r.adim).toBe(8);
  });
});

describe("yayinKarari", () => {
  it("taslak kılavuz: yayınla", () => expect(yayinKarari("draft")).toBe("yayinla"));
  it("zaten yayında (önceki deneme yayınladı): yalnızca taslağı kaydet", () =>
    expect(yayinKarari("published")).toBe("sadece-taslak"));
  it("eskimiş revizyon: hata", () =>
    expect(yayinKarari("superseded")).toEqual({ neden: "Bu revizyon eskimiş; yeni revizyon aktarın." }));
  it("kılavuz yok: hata", () =>
    expect(yayinKarari(null)).toEqual({ neden: "Kılavuz veritabanında bulunamadı; 4. adımda paketi aktarın." }));
});

describe("yayinKaydet", () => {
  const t = taslak([urun({ kilitli: true, adim: 7 })]);
  it("ilk kayıt başarılıysa yeniden okumaz", async () => {
    const kayitlar: [KurulumTaslagi, string][] = [];
    const r = await yayinKaydet(
      t,
      "pk-200",
      async (x, d) => (kayitlar.push([x, d]), { tamam: true }),
      async () => {
        throw new Error("okunmamalı");
      },
    );
    expect(r).toEqual({ tamam: true });
    expect(kayitlar).toHaveLength(1);
    expect(kayitlar[0][1]).toBe(t.guncelleme);
    expect(kayitlar[0][0].veri.urunler[0]).toMatchObject({ yayinda: true, adim: 8 });
  });
  it("ilk kayıt çakışırsa taslağı bir kez yeniden okur ve taze damgayla yeniden dener", async () => {
    const taze = { ...t, guncelleme: "2026-12-08T12:00:00.000Z", veri: { ...t.veri, firma: { ...t.veri.firma, ad: "Yeni ad" } } };
    const kayitlar: [KurulumTaslagi, string][] = [];
    let n = 0;
    const r = await yayinKaydet(
      t,
      "pk-200",
      async (x, d) => (kayitlar.push([x, d]), ++n === 1 ? { tamam: false, neden: "çakışma" } : { tamam: true }),
      async () => ({ durum: "tamam", veri: taze }),
    );
    expect(r).toEqual({ tamam: true });
    expect(kayitlar.map((k) => k[1])).toEqual([t.guncelleme, taze.guncelleme]);
    expect(kayitlar[1][0].veri.firma.ad).toBe("Yeni ad");
    expect(kayitlar[1][0].veri.urunler[0]).toMatchObject({ yayinda: true, adim: 8 });
  });
  it("yeniden deneme de başarısızsa nedeni döner", async () => {
    const r = await yayinKaydet(
      t,
      "pk-200",
      async () => ({ tamam: false, neden: "çakışma" }),
      async () => ({ durum: "yok", neden: "Veritabanına ulaşılamadı" }),
    );
    expect(r).toEqual({ tamam: false, neden: "Veritabanına ulaşılamadı" });
  });
});
