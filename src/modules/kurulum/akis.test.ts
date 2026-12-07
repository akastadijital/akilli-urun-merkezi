import { describe, expect, it } from "vitest";
import {
  aktarimEki,
  aktarimSonrasi,
  formDamgasi,
  kilavuzDegisir,
  urunSahipligi,
  kontrolMaddeleri,
  kontrolSonrasi,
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
