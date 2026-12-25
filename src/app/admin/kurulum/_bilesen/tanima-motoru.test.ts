import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { metinKatmaniEkle } from "@/lib/manual/metin-katmani";
import { pdfSayfalari } from "@/lib/manual/pdf-oku";
import { katmanYap, metinTamMi, type TaninanSayfa } from "./tanima-motoru";

const satir = (y1: number) => ({ metin: "", guven: 90, x0: 200, x1: 1200, y0: y1 - 40, y1, taban: y1 - 8, boy: 40 });
const sayfa = (...alt: number[]): TaninanSayfa => ({ sayfa: 1, aci: 0, en: 2500, boy: 3300, resim: "", m: [0.24, 0, 0, 0, -0.24, 792], satirlar: alt.map(satir) });
async function oku(s: TaninanSayfa, metinler: string[], ek: string) {
  const d = await PDFDocument.create();
  d.addPage([600, 792]);
  const r = await pdfSayfalari(await metinKatmaniEkle(await d.save(), [katmanYap(s, metinler, ek)]));
  if (!r.tamam) throw new Error(r.neden);
  return r.sayfalar[0].split("\n");
}

describe("katmanYap: denetlenmiş metin PDF'ten eksiksiz okunur", () => {
  const cok = Array.from({ length: 30 }, (_, i) => `Ek uyarı ${i + 1}: kapağı açmayın`);
  it.each([
    ["sayfa ortası", 1500],
    ["sayfa altı dolu", 3190],
  ])("elle eklenen satırlar kaybolmaz: %s", async (_ad, alt) => {
    expect(await oku(sayfa(300, alt), ["Birinci satır burada", "Sonuncu satır burada"], "Ek satır: elinizi sokmayın")).toEqual([
      "Birinci satır burada",
      "Sonuncu satır burada",
      "Ek satır: elinizi sokmayın",
    ]);
    expect((await oku(sayfa(300, alt), ["Birinci satır burada", "Sonuncu satır burada"], cok.join("\n"))).filter((l) => l.startsWith("Ek"))).toEqual(cok);
  });
  it("iki sütunlu sayfada ek satır sona gelir, uyarı etiketiyle metninin arasına girmez", async () => {
    const sag = (y1: number) => ({ ...satir(y1), x0: 1350, x1: 2300 });
    const s = sayfa(300, 350, 400);
    s.satirlar.push(...[300, 350, 400, 2000, 2050].map(sag));
    const m = ["Sol sütunun birinci satırı", "sol sütunun ikinci satırı", "sol sütunun son satırı", "Sağ sütunun birinci satırı", "sağ sütunun ikinci satırı", "sağ sütunun üçüncü satırı", "TEHLİKE", "Kapağı açmadan enerjiyi kesin"];
    const r = await oku(s, m, "Ek satır: 6,5 bar");
    expect(r.at(-1)).toBe("Ek satır: 6,5 bar");
    expect(r.indexOf("Kapağı açmadan enerjiyi kesin")).toBe(r.indexOf("TEHLİKE") + 1);
  });
  it("eksik yazılan satır yakalanır", async () => {
    const d = await PDFDocument.create();
    d.addPage([600, 792]);
    const k = katmanYap(sayfa(300, 3295), ["Birinci satır", "Son satır: 6,5 bar"], "Ek uyarı");
    const bos = await d.save();
    expect(await metinTamMi(new Blob([await metinKatmaniEkle(bos, [k])]), [k])).toBe(true);
    const disari = { ...k, satirlar: k.satirlar.map((l, i) => (i === 1 ? { ...l, y: -50 } : l)) };
    expect(await metinTamMi(new Blob([await metinKatmaniEkle(bos, [disari])]), [disari])).toBe(false);
  });
  it("hiç yazı okunmayan sayfaya satır eklenir", async () => expect(await oku(sayfa(), [], "Basınç 6,5 bar")).toEqual(["Basınç 6,5 bar"]));
  it("boş bırakılan satır yazılmaz", async () => expect(await oku(sayfa(300, 400), ["", "Kalan satır burada"], "")).toEqual(["Kalan satır burada"]));
});
