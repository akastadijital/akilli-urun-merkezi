import { crc32, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { encode } from "uqr";
import { qrPng } from "./qr-png";

function parcalar(png: Buffer) {
  const sonuc: { tur: string; veri: Buffer; crcDogru: boolean }[] = [];
  let i = 8;
  while (i < png.length) {
    const len = png.readUInt32BE(i);
    const tur = png.subarray(i + 4, i + 8).toString("ascii");
    const veri = png.subarray(i + 8, i + 8 + len);
    const crc = png.readUInt32BE(i + 8 + len);
    sonuc.push({ tur, veri, crcDogru: (crc32(png.subarray(i + 4, i + 8 + len)) >>> 0) === crc });
    i += 12 + len;
  }
  return sonuc;
}

describe("qrPng", () => {
  const adres = "https://ornek.com/demo/ornek-makine/pk-200";

  it("geçerli PNG: imza, IHDR boyutu, CRC'ler, IEND", () => {
    const png = qrPng(adres, { olcek: 4, kenar: 4 });
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const p = parcalar(png);
    expect(p.map((x) => x.tur)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(p.every((x) => x.crcDogru)).toBe(true);
    const n = encode(adres, { ecc: "M", border: 4 }).data.length;
    expect(p[0].veri.readUInt32BE(0)).toBe(n * 4);
    expect(p[0].veri.readUInt32BE(4)).toBe(n * 4);
  });

  it("pikseller QR matrisiyle birebir; sessiz bölge beyaz, konum deseni köşesi siyah", () => {
    const olcek = 3;
    const kenar = 4;
    const png = qrPng(adres, { olcek, kenar });
    const { data } = encode(adres, { ecc: "M", border: kenar });
    const w = data.length * olcek;
    const ham = inflateSync(parcalar(png)[1].veri);
    expect(ham.length).toBe((w + 1) * w);
    const piksel = (x: number, y: number) => ham[y * (w + 1) + 1 + x];

    expect(piksel(0, 0)).toBe(0xff);
    expect(piksel(kenar * olcek, kenar * olcek)).toBe(0x00);
    for (let y = 0; y < data.length; y++) {
      for (let x = 0; x < data.length; x++) {
        expect(piksel(x * olcek + 1, y * olcek + 1)).toBe(data[y][x] ? 0x00 : 0xff);
      }
    }
  });

  it("geçersiz ölçeği reddeder", () => {
    expect(() => qrPng(adres, { olcek: 0 })).toThrow();
    expect(() => qrPng(adres, { olcek: 1.5 })).toThrow();
  });
});
