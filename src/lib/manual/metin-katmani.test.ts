import { PDFDocument, degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { paketUret } from "./isle";
import { metinKatmaniEkle, type KatmanSatiri } from "./metin-katmani";
import { pdfSayfalari } from "./pdf-oku";

async function bosPdf(aci = 0, sayfa = 1) {
  const d = await PDFDocument.create();
  for (let i = 0; i < sayfa; i++) d.addPage([600, 800]).setRotation(degrees(aci));
  return d.save();
}
const s = (metin: string, x: number, y: number, boy = 10): KatmanSatiri => ({ metin, x, y, boy, genislik: metin.length * boy * 0.5 });
const oku = async (b: Uint8Array) => {
  const r = await pdfSayfalari(b);
  if (!r.tamam) throw new Error(r.neden);
  return r;
};

describe("metin katmanı", () => {
  it("Türkçe metin birebir ve yukarıdan aşağı okunur; taranmış sayfalar izlenir", async () => {
    const b = await metinKatmaniEkle(await bosPdf(0, 3), [
      { sayfa: 2, aci: 0, satirlar: [s("Kapağı açmadan önce enerjiyi kesin (LOTO).", 50, 700), s("Basınç 6,5 bar, sıcaklık 80 °C, ĞÜŞİÖÇ ğüşıöç", 50, 688)] },
    ]);
    const r = await oku(b);
    expect(r.sayfalar[1]).toBe("Kapağı açmadan önce enerjiyi kesin (LOTO).\nBasınç 6,5 bar, sıcaklık 80 °C, ĞÜŞİÖÇ ğüşıöç");
    expect(r.sayfalar[0]).toBe("");
    expect(r.taranmis).toEqual([2]);
  });

  it("izi olmayan PDF'te taranmış sayfa yok", async () => {
    expect((await oku(await bosPdf())).taranmis).toEqual([]);
  });

  // Görünen konum (gx soldan, gy alttan) → kullanıcı uzayı.
  it.each([
    [90, (gx: number, gy: number) => [600 - gy, gx]],
    [180, (gx: number, gy: number) => [600 - gx, 800 - gy]],
    [270, (gx: number, gy: number) => [gy, 800 - gx]],
  ])("%i° döndürülmüş sayfada satır sırası korunur", async (aci, cevir) => {
    const satirlar = ["Birinci satır buradadır", "İkinci satır buradadır", "Üçüncü satır buradadır"].map((m, i) => {
      const [x, y] = cevir(50, 500 - i * 12);
      return s(m, x, y);
    });
    const r = await oku(await metinKatmaniEkle(await bosPdf(aci), [{ sayfa: 1, aci, satirlar: [satirlar[2], satirlar[0], satirlar[1]] }]));
    expect(r.sayfalar[0].split("\n").map((l) => l.split(" ")[0])).toEqual(["Birinci", "İkinci", "Üçüncü"]);
  });

  it("işleme, tanınan sayfaları üreticiye sorulacak uyarı yapar", async () => {
    const govde = ["1. GÜVENLİK", "Kapağı açmadan önce makineyi durdurun ve enerjiyi kesin. Sıcak yüzeylere dokunmayın.", "2. BAKIM", "Bandı her ay kontrol edin ve gerekiyorsa gerginliğini ayarlayın."];
    const r = await oku(await metinKatmaniEkle(await bosPdf(), [{ sayfa: 1, aci: 0, satirlar: govde.map((m, i) => s(m, 50, 700 - i * 30)) }]));
    const p = paketUret({
      sayfalar: r.sayfalar,
      taranmis: r.taranmis,
      firma: { slug: "ornek", ad: "Örnek" },
      urun: { slug: "ornek-1", ad: "Makine", model: "M1" },
      kilavuz: { dil: "tr", revizyon: "Rev. 1", yayinTarihi: "2026-12-25", pdfUrl: "https://ornek.test/k.pdf" },
    });
    expect(p.hatalar).toEqual([]);
    expect(p.uyarilar.join(" ")).toMatch(/1 sayfanın metni taranmış görüntüden tanındı \(sayfa 1\)/);
  });
});
