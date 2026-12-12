// Basılan QR gerçekten doğru adresi okutuyor mu? Öbür QR testleri çıktıyı aynı kütüphanenin (uqr) matrisiyle
// karşılaştırır: uqr yanlış kodlasa da geçerler. Burada bağımsız bir okuyucu (jsqr) görüntüyü çözer.
// Kalıcı QR yanlışsa etiket basıldıktan sonra düzeltilemez (CLAUDE.md: /p/<slug> asla değişmez).
import { inflateSync } from "node:zlib";
import jsQR from "jsqr";
import { describe, expect, it, vi } from "vitest";
import { qrPng } from "@/modules/demo/qr-png";
import { qrMetni } from "@/modules/kurulum/onay";
import { qrYaniti } from "@/modules/kurulum/qr-etiket";
import { qrYol } from "./index";

// Yalnızca QR içeriği sınanır; ürünün firmaya ait olduğu denetimi qr-etiket.test.ts'te (veritabanına gidilmez).
vi.mock("@/modules/kurulum/cekirdek", () => ({ servisVar: () => false, cekirdekUrunFirmasi: async () => null }));

/** qrPng çıktısı (8 bit gri, filtresiz) → RGBA. */
function pngRgba(png: Buffer) {
  const g = png.readUInt32BE(16);
  const idat: Buffer[] = [];
  for (let i = 8; i < png.length; ) {
    const n = png.readUInt32BE(i);
    if (png.toString("ascii", i + 4, i + 8) === "IDAT") idat.push(png.subarray(i + 8, i + 8 + n));
    i += 12 + n;
  }
  const ham = inflateSync(Buffer.concat(idat));
  const rgba = new Uint8ClampedArray(g * g * 4);
  for (let y = 0; y < g; y++) {
    expect(ham[y * (g + 1)]).toBe(0);
    for (let x = 0; x < g; x++) {
      const v = ham[y * (g + 1) + 1 + x];
      rgba.set([v, v, v, 255], (y * g + x) * 4);
    }
  }
  return { rgba, g };
}

/** qrYol'un SVG yolu (M x y h w v1 h-w z) → RGBA, modül başına `olcek` piksel. */
function yolRgba(boyut: number, d: string, olcek = 8) {
  const g = boyut * olcek;
  const rgba = new Uint8ClampedArray(g * g * 4).fill(255);
  const kalip = /M(\d+) (\d+)h(\d+)v1h-\3z/g;
  let toplam = 0;
  for (let m; (m = kalip.exec(d)); ) {
    const [x, y, w] = [Number(m[1]), Number(m[2]), Number(m[3])];
    toplam += m[0].length;
    for (let py = y * olcek; py < (y + 1) * olcek; py++)
      for (let px = x * olcek; px < (x + w) * olcek; px++) rgba.set([0, 0, 0, 255], (py * g + px) * 4);
  }
  expect(toplam).toBe(d.length); // yolda tanımadığımız komut yok
  return { rgba, g };
}

const oku = ({ rgba, g }: { rgba: Uint8ClampedArray; g: number }) => jsQR(rgba, g, g)?.data ?? null;

const ADRESLER = [
  "/p/pk-200",
  "https://urun.example.com/p/pk-200",
  `https://cok-uzun-bir-alan-adi.example.com.tr/p/${"a".repeat(40)}-${"b".repeat(39)}`, // en uzun slug (80)
  "https://urun.example.com/01/09506000134352/21/SN-2026-000123", // GS1 Digital Link
  "https://urun.example.com/c/ornek-makine",
];

describe("QR bağımsız okuyucuyla çözülür", () => {
  it.each(ADRESLER)("demo/etiket PNG'si (qrPng): %s", (adres) => {
    expect(oku(pngRgba(qrPng(adres)))).toBe(adres);
  });

  it.each(ADRESLER)("site tip etiketi SVG yolu (qrYol): %s", (adres) => {
    const { boyut, d } = qrYol(adres, 4);
    expect(oku(yolRgba(boyut, d))).toBe(adres);
  });

  it("sihirbaz 8. adım PNG'si ürünün kalıcı adresini taşır", async () => {
    const r = await qrYaniti("ornek-makine", "pk-200", "https://urun.example.com");
    expect(r.status).toBe(200);
    const png = Buffer.from(await r.arrayBuffer());
    expect(oku(pngRgba(png))).toBe("https://urun.example.com/p/pk-200");
    expect(qrMetni("https://urun.example.com", "pk-200")).toBe("https://urun.example.com/p/pk-200");
  });
});
