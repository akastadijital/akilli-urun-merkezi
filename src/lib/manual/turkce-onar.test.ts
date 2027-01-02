import { describe, expect, it } from "vitest";
import { paketUret } from "./isle";
import { turkceHarfKusuru, turkceHarfOnar } from "./turkce-onar";

const METIN = "Makine çalışırken kapağı açmayınız. Şalteri kapatınız. Ölçü: 1,5 lt";
const CP: Record<string, string> = { ı: "ý", ş: "þ", ğ: "ð", İ: "Ý", Ş: "Þ", Ğ: "Ð" };

describe("Türkçe harf onarımı", () => {
  it("Windows-1254 ve UTF-8 bozulması ile ayrık aksan onarılır", () => {
    const cp = METIN.replace(/[ışğİŞĞ]/g, (x) => CP[x]);
    const utf8 = METIN.replace(/ı/g, "Ä±").replace(/ş/g, "ÅŸ").replace(/ğ/g, "ÄŸ").replace(/ç/g, "Ã§").replace(/Ö/g, "Ã–").replace(/ü/g, "Ã¼").replace(/Ş/g, "Åž");
    for (const bozuk of [cp, utf8, METIN.normalize("NFD")]) expect(turkceHarfOnar([bozuk])).toEqual([METIN]);
    expect(turkceHarfKusuru(cp, "tr")).toBe("kodlama");
  });
  it("sağlam metne dokunulmaz", () => {
    for (const t of [METIN, "Öffnen Sie die Abdeckung über den Griff.", "Þór ships Ä 230 V"]) {
      expect(turkceHarfOnar([t])).toEqual([t]);
      expect(turkceHarfKusuru(t, "tr")).toBeNull();
    }
  });
});

describe("dağınık KOBİ kılavuzu", () => {
  const sayfalar = [
    "1- GENEL GÜVENLİK KURALLARI\n* Makina çalışırken elinizi kazanın içine kesinlikle sokmayınız.\n* Koruyucu kapağı sökülmüş makinayı çalıştırmayınız.",
    "2- TEKNİK ÖZELLİKLER\nKazan kapasitesi 50 kg olan modelde motor gücü 2,2 kW değerindedir.",
    "3- ÇALIŞTIRMA\n3.1. Kazana önce suyu sonra unu koyunuz.\n3.2. Kapağı kapatınız.\n3.3. Yeşil butona basınız.",
    "4- BAKIM\nDişli kutusundaki yağı her 500 saatte bir değiştiriniz. Miktar 1,5 lt olmalıdır.",
    "5- ARIZA KODLARI\nE01 Motor aşırı ısındı\nE 02 : Kapak açık\nHata 3 - Faz eksik",
  ];
  const p = paketUret({ sayfalar, firma: { slug: "ornek", ad: "Örnek" }, urun: { slug: "ornek-h50", ad: "Hamur", model: "H50", seriAraligi: null }, kilavuz: { dil: "tr", revizyon: "r1", yayinTarihi: "2026-01-01", kaynakDosya: "x.pdf", pdfUrl: "https://example.com/x.pdf" } } as never) as { paket: { parcalar: { baslik: string }[]; hataKodlari: { kod: string; anlam: string }[] } };
  it("adımlar başlığı yutmaz, kodlar ayrı ayrı okunur", () => {
    expect(p.paket.parcalar.map((c) => c.baslik)).toContain("3- ÇALIŞTIRMA");
    expect(p.paket.parcalar.some((c) => /^3\.\d/.test(c.baslik))).toBe(false);
    expect(p.paket.hataKodlari.map((k) => [k.kod, k.anlam])).toEqual([["E01", "Motor aşırı ısındı"], ["E 02", "Kapak açık"], ["Hata 3", "Faz eksik"]]);
  });
});
