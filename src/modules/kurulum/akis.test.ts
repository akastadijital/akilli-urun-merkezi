import { describe, expect, it } from "vitest";
import {
  adresDegisimi,
  kimlikDegisimi,
  aktarimEki,
  firmaCekirdekGuncellemesi,
  firmaKilitliMi,
  urunKilitliMi,
  yeniFirmaAktarimi,
  aktarimSonrasi,
  formDamgasi,
  kilavuzDegisir,
  kilavuzSonrasi,
  urunSahipligi,
  eksikAnahtari,
  kontrolMaddeleri,
  kontrolSonrasi,
  oneriSonrasi,
  onizlemeSonrasi,
  uyariMetniDenetle,
  yayinKarari,
  yayinKaydet,
  yayinOncesi,
  yayinSonrasi,
  yeniRevizyonBaslat,
  yeniRevizyondanVazgec,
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
  const kilavuz = { dil: "tr" as const, revizyon: "r1", tarih: "2026-01-01", pdf: "https://y/eski.pdf" };
  it("aktarılmış kılavuzda dil ve revizyon kilitli, PDF ve tarih açık; yayındaki kılavuz hiç değişmez", () => {
    expect(kilavuzDegisir(urun(), { dil: "de", revizyon: "r9" })).toBeNull();
    const k = urun({ kilitli: true, kilavuz });
    expect(kilavuzDegisir(k, { dil: "tr", revizyon: "r1" })).toBeNull();
    expect(kilavuzDegisir(k, { dil: "tr", revizyon: "r2" })).toMatch(/değiştirilemez/);
    expect(kilavuzDegisir(k, { dil: "en", revizyon: "r1" })).toMatch(/değiştirilemez/);
    expect(kilavuzDegisir(urun({ kilitli: true, yayinda: true, kilavuz }), { dil: "tr", revizyon: "r1" })).toMatch(/yayında/);
  });
  it("PDF değişince ürün 4. adıma döner; eski içerik işlenmeden kontrole, onaya, yayına gidemez", () => {
    const t = { ...taslak(), veri: { ...taslak().veri, urunler: [urun({ slug: "u", kilitli: true, adim: 7, kilavuz, kontrol: { a: true }, uyariOnerileri: {}, paketUyarilari: ["x"] })] } };
    const s = kilavuzSonrasi(t, "u", { ...kilavuz, pdf: "https://y/yeni.pdf" });
    expect(s.veri.urunler[0]).toMatchObject({ adim: 4, kilitli: true, kilavuz: { pdf: "https://y/yeni.pdf" } });
    expect(s.veri.urunler[0].kontrol).toBeUndefined();
    expect(kontrolSonrasi(s, "u", [], [], true)).toHaveProperty("neden");
    expect(onizlemeSonrasi(s, "u")).toHaveProperty("neden");
    expect(yayinOncesi(s, "u")).toHaveProperty("neden");
    expect(aktarimSonrasi(s, "u", []).veri.urunler[0].adim).toBe(5);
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

describe("kontrolMaddeleri: uyarısız tehlikeli adımlar", () => {
  const ic = {
    parcalar: [
      { id: "c1", baslik: "Sigorta", sayfa: "34", risk: false, metin: "Elektronik kutusunun kapağını açın. Sigortayı değiştirin." },
      { id: "c2", baslik: "Temizlik", sayfa: "9", risk: false, metin: "Bez ile silin." },
    ],
    hataKodlari: [],
  };
  it("kılavuz dili verilince 'eksik' maddesi çıkar: parça kimliği, talimat, öneri", () => {
    const cumle = "Elektronik kutusunun kapağını açın.";
    const oneri = { uyari: "Fişi çekin.", gerekli: true };
    const m = kontrolMaddeleri(ic, [], { dil: "tr", oneriler: { [eksikAnahtari(34, cumle)]: oneri } }).filter((x) => x.tur === "eksik");
    expect(m.length).toBeGreaterThan(0);
    expect(m[0]).toMatchObject({ anahtar: eksikAnahtari(34, cumle), sayfa: "34", ayrinti: cumle, eksik: { parcaId: "c1", cumle, oneri } });
  });
  it("dil verilmezse denetim yok (eski çağrılar değişmez)", () => {
    expect(kontrolMaddeleri(ic, []).some((x) => x.tur === "eksik")).toBe(false);
  });
  it("kimliği olmayan parça madde üretmez (uyarı yazılamaz)", () => {
    const k = { ...ic, parcalar: ic.parcalar.map((p) => ({ ...p, id: undefined })) };
    expect(kontrolMaddeleri(k, [], { dil: "tr" }).some((x) => x.tur === "eksik")).toBe(false);
  });
  it("eksik maddesi de işaretlenmeden devam edilmez", () => {
    const t = taslak([urun({ kilitli: true, adim: 5 })]);
    const maddeler = kontrolMaddeleri(ic, [], { dil: "tr" }).map((x) => x.anahtar);
    expect(kontrolSonrasi(t, "pk-200", [], maddeler, true)).toEqual({ neden: "Devam etmek için her maddeyi gözden geçirin." });
  });
});

describe("uyariMetniDenetle / oneriSonrasi", () => {
  it("boş ve 300 karakterden uzun uyarı reddedilir", () => {
    expect(uyariMetniDenetle("  ")).toMatch(/yazın/);
    expect(uyariMetniDenetle("a".repeat(301))).toMatch(/300/);
    expect(uyariMetniDenetle("Fişi çekin.")).toBeNull();
  });
  it("öneriler yalnızca o ürüne yazılır; aktarılmamış üründe red", () => {
    const t = taslak([urun({ kilitli: true, adim: 5 }), urun({ slug: "pk-300", adim: 3, kilavuz: undefined })]);
    const o = { k: { uyari: "Fişi çekin.", gerekli: true } };
    const s = oneriSonrasi(t, "pk-200", o);
    if ("neden" in s) throw new Error(s.neden);
    expect(s.t.veri.urunler.find((u) => u.slug === "pk-200")?.uyariOnerileri).toEqual(o);
    expect(s.t.veri.urunler.find((u) => u.slug === "pk-300")?.uyariOnerileri).toBeUndefined();
    const kilitsiz = { ...t, veri: { ...t.veri, urunler: t.veri.urunler.map((u) => ({ ...u, kilitli: false })) } };
    expect(oneriSonrasi(kilitsiz, "pk-200", o)).toEqual({ neden: "Önce paketi aktarın (4. adım)." });
  });
});

describe("kontrolMaddeleri: tekil anahtar", () => {
  it("aynı hata kodu iki kez geçse de anahtarlar tekil", () => {
    const ic = { parcalar: [], hataKodlari: [
      { kod: "E-14", anlam: "a", sayfa: 2 },
      { kod: "E-14", anlam: "b", sayfa: 5 },
    ] };
    const anahtarlar = kontrolMaddeleri(ic, []).map((m) => m.anahtar);
    expect(anahtarlar).toEqual(["kod:E-14", "kod:E-14#2"]);
  });
});

describe("firmaKilitliMi", () => {
  const v = (o: Partial<KurulumTaslagi["veri"]> = {}) => ({ ...taslak().veri, ...o });
  it("taslakta kilitliyse kilitli", () => {
    expect(firmaKilitliMi(v({ firmaKilitli: true }), false, false)).toBe(true);
  });
  it("yeni firma kipinde çekirdekte var ve ürünü bu firmanın (önceki aktarım başarılı): kilitli", () => {
    expect(firmaKilitliMi(v(), true, true)).toBe(true);
  });
  it("çekirdekte yok ya da çekirdekteki firma başka kayıt (ürünü yok): kilitli değil", () => {
    expect(firmaKilitliMi(v(), false, false)).toBe(false);
    expect(firmaKilitliMi(v(), true, false)).toBe(false);
  });
});

describe("urunKilitliMi", () => {
  it("taslakta kilitli ya da çekirdekte bu firmanın ürünü", () => {
    expect(urunKilitliMi(urun({ kilitli: true }), null, "ornek-makine")).toBe(true);
    expect(urunKilitliMi(urun(), "ornek-makine", "ornek-makine")).toBe(true);
    expect(urunKilitliMi(urun(), "baska", "ornek-makine")).toBe(false);
    expect(urunKilitliMi(urun(), null, "ornek-makine")).toBe(false);
  });
});

describe("adresDegisimi", () => {
  it("kilitli adres değişemez; aynı kalırsa ya da kilitsizse sorun yok", () => {
    expect(adresDegisimi("a", "b", true)).toMatch(/değişmez/);
    expect(adresDegisimi("a", "a", true)).toBeNull();
    expect(adresDegisimi("a", "b", false)).toBeNull();
  });
});

describe("kimlikDegisimi", () => {
  const e = { ad: "Paketleme", model: "PK-200", seri: "A-1" };
  it("kilitli üründe değişen ad, model ve seri reddedilir", () => {
    expect(kimlikDegisimi(e, { ad: "Dolum", model: "PK-300", seri: "" }, true)).toEqual({
      ad: expect.stringMatching(/değişmez/),
      model: expect.stringMatching(/değişmez/),
      seri: expect.stringMatching(/değişmez/),
    });
  });
  it("aynı kalırsa ya da kilitsizse sorun yok; boş seri ile tanımsız seri aynı", () => {
    expect(kimlikDegisimi(e, { ...e }, true)).toEqual({});
    expect(kimlikDegisimi(e, { ad: "Dolum", model: "X" }, false)).toEqual({});
    expect(kimlikDegisimi({ ad: "a", model: "b" }, { ad: "a", model: "b", seri: "" }, true)).toEqual({});
  });
});

describe("firmaCekirdekGuncellemesi", () => {
  const f = { slug: "ornek-makine", ad: "Örnek", logo: "https://y/l.png", whatsapp: "905321234567", eposta: "s@f.com" };
  it("kilitsiz firmada çekirdek güncellenmez", () => {
    expect(firmaCekirdekGuncellemesi(f, { ...f, eposta: "x@f.com" }, false)).toBeNull();
  });
  it("kilitli firmada yalnızca değişen alanlar; değişiklik yoksa null", () => {
    expect(firmaCekirdekGuncellemesi(f, { ...f }, true)).toBeNull();
    expect(firmaCekirdekGuncellemesi(f, { ...f, logo: "https://y/l2.png", eposta: "x@f.com" }, true)).toEqual({
      logo_url: "https://y/l2.png",
      service_email: "x@f.com",
    });
  });
  it("boşaltılan servis kanalı çekirdekte de boşaltılır", () => {
    expect(firmaCekirdekGuncellemesi(f, { ...f, whatsapp: undefined }, true)).toEqual({ service_whatsapp: null });
  });
});

describe("yeniFirmaAktarimi", () => {
  const v = (o: Partial<KurulumTaslagi["veri"]> = {}) => ({ ...taslak().veri, ...o });
  const DOLU = "Bu firma adresi başka bir kayıtta kullanılıyor; sayfayı yenileyin.";
  it("çekirdekte firma yoksa izin", () => {
    expect(yeniFirmaAktarimi(v(), false, false)).toBeNull();
  });
  it("yeni firma kipinde çekirdekte başka kayıt varsa red", () => {
    expect(yeniFirmaAktarimi(v(), true, false)).toBe(DOLU);
  });
  it("taslağın ürünü çekirdekte bu firmanınsa önceki aktarım başarılı: izin", () => {
    expect(yeniFirmaAktarimi(v(), true, true)).toBeNull();
  });
  it("kilitli ya da ürün ekleme kipinde denetim yok", () => {
    expect(yeniFirmaAktarimi(v({ firmaKilitli: true }), true, false)).toBeNull();
    expect(yeniFirmaAktarimi(v({ urunEkleme: true, firmaKilitli: true }), true, false)).toBeNull();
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

describe("kaliteGirdisi", () => {
  it("sayfa metnini sayıya çevirir; sayısal alan varsa onu kullanır; çözüm adımı yoksa null", async () => {
    const { kaliteGirdisi } = await import("./akis");
    const g = kaliteGirdisi({
      parcalar: [
        { baslik: "A", sayfa: "3–4", risk: true, metin: "x" },
        { baslik: "B", sayfa: "9", risk: false, metin: "y", sayfaBaslangic: 9, sayfaBitis: 11, parcaEtiketi: "motor" },
      ],
      hataKodlari: [{ kod: "E-1", anlam: "a", sayfa: 3 }],
    });
    expect(g.parcalar.map((p) => [p.sayfaBaslangic, p.sayfaBitis])).toEqual([[3, 4], [9, 11]]);
    expect(g.parcalar[1].parcaEtiketi).toBe("motor");
    expect(g.hataKodlari[0].cozumAdimlari).toBeNull();
  });
});

describe("yeni kılavuz sürümü", () => {
  const kurulu = (urunler: UrunTaslagi[]): KurulumTaslagi => ({ firmaSlug: "f", adim: 8, guncelleme: "d", veri: { firma: { slug: "f", ad: "F" }, firmaKilitli: true, urunEkleme: true, urunler } });
  const kimlik = { slug: "pk-200", ad: "Paketleme", model: "PK-200" };

  it("yayındaki ürün 3. adımdan temiz başlar; kılavuz bilgisi girilebilir; yayınlanınca işaret kalkar", () => {
    const t = yeniRevizyonBaslat(kurulu([urun({ adim: 8, kilitli: true, yayinda: true, foto: "x.png", kontrol: { a: true }, kilavuz: { dil: "tr", revizyon: "r1", tarih: "2026-01-01" } })]), kimlik)!;
    expect(t.veri.urunler).toEqual([{ ...kimlik, foto: "x.png", adim: 3, kilitli: false, yeniRevizyon: true }]);
    expect(kilavuzDegisir(t.veri.urunler[0], { dil: "tr", revizyon: "r2" })).toBeNull();
    const s = yayinSonrasi(aktarimSonrasi(t, "pk-200", []), "pk-200").veri.urunler[0];
    expect(s).toMatchObject({ yayinda: true, kilitli: true, adim: 8 });
    expect(s.yeniRevizyon).toBeUndefined();
  });
  it("süren sürüm silinmez; sihirbazda hiç olmayan ürün eklenir", () => {
    expect(yeniRevizyonBaslat(kurulu([urun({ adim: 5, kilitli: true })]), kimlik)).toBeNull();
    expect(yeniRevizyonBaslat(kurulu([]), kimlik)!.veri.urunler).toHaveLength(1);
  });
  it("yeni sürüm firma iletişimini ve ürün görselini ezmez, yalnız PDF gider", () => {
    const t = yeniRevizyonBaslat(kurulu([urun({ yayinda: true, foto: "x.png" })]), kimlik)!;
    const dolu = { ...t, veri: { ...t.veri, firma: { ...t.veri.firma, whatsapp: "900", eposta: "eski@f.com", logo: "l.png" } } };
    expect(aktarimEki(dolu, { ...t.veri.urunler[0], kilavuz: { dil: "tr", revizyon: "r2", tarih: "2026-12-30", pdf: "k.pdf" } })).toEqual({ pdf_url: "k.pdf" });
  });
  it("vazgeçme ürünü yeniden yayında gösterir; ilk kurulumdaki ya da yayındaki ürüne dokunmaz", () => {
    expect(yeniRevizyondanVazgec(yeniRevizyonBaslat(kurulu([]), kimlik)!, "pk-200")!.veri.urunler).toEqual([{ ...kimlik, adim: 8, kilitli: true, yayinda: true }]);
    expect(yeniRevizyondanVazgec(kurulu([urun()]), "pk-200")).toBeNull();
    expect(yeniRevizyondanVazgec(kurulu([urun({ yayinda: true, yeniRevizyon: true })]), "pk-200")).toBeNull();
  });
});
