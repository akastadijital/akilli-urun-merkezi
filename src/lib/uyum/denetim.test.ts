import { describe, expect, it } from "vitest";
import { uyumDenetle, type UyumGirdisi, type UyumKilavuzu } from "./denetim";
import { ornekUyumGirdileri } from "./store";

const kilavuz = (o: Partial<UyumKilavuzu> = {}): UyumKilavuzu => ({
  dil: "tr",
  revizyon: "Rev. 1",
  durum: "published",
  pdfUrl: "https://cdn.ornek.test/k.pdf",
  onaylayan: "Ayşe Yılmaz, Teknik Müdür (onay bağlantısıyla)",
  onayBaglantisi: true,
  parcaSayisi: 40,
  riskliParca: 6,
  ...o,
});

const tam: UyumGirdisi = {
  urun: { slug: "pk-200", ad: "Paketleme", model: "PK-200", seriAraligi: "2026-0001 – 9999", durum: "published" },
  firma: { ad: "Örnek", servisEposta: "servis@ornek.test", servisWhatsapp: "905551112233" },
  kilavuzlar: [kilavuz(), kilavuz({ dil: "de" }), kilavuz({ revizyon: "Rev. 0", durum: "superseded" })],
  hedefDiller: ["tr", "de"],
  beyanUrl: "https://cdn.ornek.test/doc.pdf",
};

const madde = (g: UyumGirdisi, kod: string) => {
  const m = uyumDenetle(g).maddeler.find((x) => x.kod === kod);
  if (!m) throw new Error(`madde yok: ${kod}`);
  return m;
};

describe("uyumDenetle (2023/1230)", () => {
  it("her şart karşılanınca genel sonuç tamam; 9 madde, hepsinin dayanağı var", () => {
    const s = uyumDenetle(tam);
    expect(s.genel).toBe("tamam");
    expect(s.maddeler).toHaveLength(9);
    expect(s.sayim).toEqual({ tamam: 9, uyari: 0, eksik: 0 });
    for (const m of s.maddeler) expect(m.dayanak.length).toBeGreaterThan(5);
    expect(madde(tam, "erisim").aciklama).toContain("1 eski revizyon");
  });

  it("yayında kılavuz yoksa: onay, indirme, dil, erişim, föy eksik", () => {
    const g = { ...tam, kilavuzlar: [kilavuz({ durum: "draft" })] };
    const s = uyumDenetle(g);
    expect(s.genel).toBe("eksik");
    for (const k of ["onay", "indirme", "dil", "erisim", "guvenlik"]) expect(madde(g, k).durum, k).toBe("eksik");
  });

  it("onay kaydı yoksa eksik; TEST onayı üretici onayı sayılmaz (uyarı)", () => {
    expect(madde({ ...tam, kilavuzlar: [kilavuz({ onaylayan: null })] }, "onay").durum).toBe("eksik");
    expect(madde({ ...tam, kilavuzlar: [kilavuz({ onaylayan: "  " })] }, "onay").durum).toBe("eksik");
    const t = madde({ ...tam, kilavuzlar: [kilavuz({ onaylayan: "TEST — üretici onayı değildir" })] }, "onay");
    expect(t.durum).toBe("uyari");
    expect(t.aciklama).toContain("Türkçe");
  });

  it("onayın kanıtı yoksa uyarı; onay bağlantısı kaydı ya da kanıt notu yeter, ada yazılan söz yetmez", () => {
    const onay = (onaylayan: string, onayNotu: string | null, onayBaglantisi = false) => madde({ ...tam, kilavuzlar: [kilavuz({ onaylayan, onayNotu, onayBaglantisi })] }, "onay");
    expect(onay("Ali Veli, Müdür", null)).toMatchObject({ durum: "uyari", aciklama: expect.stringContaining("Kanıtı kayıtlı olmayan onay") });
    expect(onay("Ali Veli, Müdür", "Kanıt: E-posta, 2026-12-30. Firma klasöründe").durum).toBe("tamam");
    expect(onay("Ali Veli, Müdür (onay bağlantısıyla)", null, true).durum).toBe("tamam");
    expect(onay("Ali Veli, Müdür (onay bağlantısıyla)", null).durum).toBe("uyari");
  });

  it("küçük harfli ya da yalnızca notta yazılmış TEST onayı da üretici onayı sayılmaz", () => {
    expect(madde({ ...tam, kilavuzlar: [kilavuz({ onaylayan: "Test onayı" })] }, "onay").durum).toBe("uyari");
    expect(madde({ ...tam, kilavuzlar: [kilavuz({ onaylayan: "Ali Veli", onayNotu: "test — üretici onayı değildir" })] }, "onay").durum).toBe(
      "uyari",
    );
    expect(madde({ ...tam, kilavuzlar: [kilavuz({ onaylayan: "Ali Veli (onay bağlantısıyla)", onayNotu: "Revizyon 2 kontrol edildi" })] }, "onay").durum).toBe(
      "tamam",
    );
  });

  it("üreticinin PDF'i yoksa ya da https değilse uyarı (HTML yine indirilebilir)", () => {
    for (const pdfUrl of [null, "#", "http://ornek.test/k.pdf", "javascript:alert(1)"]) {
      expect(madde({ ...tam, kilavuzlar: [kilavuz({ pdfUrl })] }, "indirme").durum, String(pdfUrl)).toBe("uyari");
    }
  });

  it("hedef pazar dili eksikse eksik; hedef bilinmiyorsa uyarı", () => {
    const e = madde({ ...tam, hedefDiller: ["tr", "de", "en"] }, "dil");
    expect(e.durum).toBe("eksik");
    expect(e.aciklama).toContain("İngilizce");
    expect(madde({ ...tam, hedefDiller: undefined }, "dil").durum).toBe("uyari");
  });

  it("ürün yayında değilse kalıcı erişim eksik", () => {
    expect(madde({ ...tam, urun: { ...tam.urun, durum: "draft" } }, "erisim").durum).toBe("eksik");
  });

  it("servis e-postası da WhatsApp da yoksa basılı kopya yolu eksik", () => {
    expect(madde({ ...tam, firma: { ...tam.firma, servisEposta: null, servisWhatsapp: null } }, "basili").durum).toBe("eksik");
    expect(madde({ ...tam, firma: { ...tam.firma, servisEposta: null, servisWhatsapp: "905321234567" } }, "basili").durum).toBe("tamam");
  });

  it("riskli bölümü olmayan yayın kılavuzunda föy uyarı", () => {
    const g = { ...tam, kilavuzlar: [kilavuz(), kilavuz({ dil: "de", riskliParca: 0 })] };
    const m = madde(g, "guvenlik");
    expect(m.durum).toBe("uyari");
    expect(m.aciklama).toContain("Almanca");
  });

  it("seri aralığı yoksa kimlik uyarı; model boşsa eksik", () => {
    expect(madde({ ...tam, urun: { ...tam.urun, seriAraligi: null } }, "kimlik").durum).toBe("uyari");
    expect(madde({ ...tam, urun: { ...tam.urun, model: " " } }, "kimlik").durum).toBe("eksik");
  });

  it("servis bağlantısı hiç yoksa uyarı", () => {
    expect(madde({ ...tam, firma: { ad: "x", servisEposta: null, servisWhatsapp: null } }, "servis").durum).toBe("uyari");
  });

  it("genel sonuç en kötü maddedir", () => {
    expect(uyumDenetle({ ...tam, hedefDiller: undefined }).genel).toBe("uyari");
    expect(uyumDenetle({ ...tam, hedefDiller: undefined, firma: { ...tam.firma, servisEposta: null, servisWhatsapp: null } }).genel).toBe("eksik");
  });

  it("örnek veri denetlenebilir (pk-200, 3 dil yayında, eski revizyon)", () => {
    const [g] = ornekUyumGirdileri();
    const s = uyumDenetle(g);
    expect(g.urun.slug).toBe("pk-200");
    expect(s.maddeler).toHaveLength(9);
    expect(madde(g, "erisim").durum).toBe("tamam");
  });

  it("uygunluk beyanı: https adres tamam; yoksa ya da https değilse gözden geçir (eksik değil)", () => {
    expect(madde(tam, "beyan").durum).toBe("tamam");
    for (const beyanUrl of [undefined, null, "", "http://ornek.test/doc.pdf", "#"]) {
      const m = madde({ ...tam, beyanUrl }, "beyan");
      expect(m.durum, String(beyanUrl)).toBe("uyari");
      expect(m.aciklama).toContain("basılı");
    }
    expect(uyumDenetle({ ...tam, beyanUrl: null }).genel).toBe("uyari");
  });
});
