// Sahip: B. Demo linki için QR PNG (WhatsApp/LinkedIn'e görsel olarak eklenir). Yalnızca Node (betikler) kullanır.
// Ek bağımlılık yok: uqr matrisi → 8 bit gri PNG (zlib). Hata düzeltme "M": baskı/ekran için yeterli, daha seyrek desen.
import { crc32, deflateSync } from "node:zlib";
import { encode } from "uqr";

const IMZA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function parca(tur: string, veri: Buffer): Buffer {
  const uzunluk = Buffer.alloc(4);
  uzunluk.writeUInt32BE(veri.length);
  const turVeri = Buffer.concat([Buffer.from(tur, "ascii"), veri]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(turVeri) >>> 0);
  return Buffer.concat([uzunluk, turVeri, crc]);
}

/**
 * Metni QR PNG'ye çevirir. `olcek`: modül başına piksel; `kenar`: sessiz bölge (modül, standart 4).
 * Siyah modül 0x00, beyaz 0xFF.
 */
export function qrPng(metin: string, { olcek = 10, kenar = 4 }: { olcek?: number; kenar?: number } = {}): Buffer {
  if (!Number.isInteger(olcek) || olcek < 1 || olcek > 40) throw new Error("olcek 1–40 arası tam sayı olmalı.");
  const { data } = encode(metin, { ecc: "M", border: kenar });
  const n = data.length;
  const genislik = n * olcek;

  const satir = genislik + 1; // her satır başında filtre baytı (0 = yok)
  const ham = Buffer.alloc(satir * genislik, 0xff);
  for (let y = 0; y < genislik; y++) {
    const r = data[Math.floor(y / olcek)];
    const bas = y * satir;
    ham[bas] = 0;
    for (let x = 0; x < genislik; x++) {
      if (r[Math.floor(x / olcek)]) ham[bas + 1 + x] = 0x00;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(genislik, 0);
  ihdr.writeUInt32BE(genislik, 4);
  ihdr[8] = 8; // bit derinliği
  ihdr[9] = 0; // gri
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([IMZA, parca("IHDR", ihdr), parca("IDAT", deflateSync(ham, { level: 9 })), parca("IEND", Buffer.alloc(0))]);
}
