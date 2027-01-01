import { dokuKatlari, type Resim } from "../cizim";

// Aynı ziyarette yeniden seçilen mekân ve plaka beklemeden çizilir. Hata önbellekte kalmaz.
const dokular = new Map<string, Promise<Resim[]>>();
export function sakla<T>(m: Map<string, Promise<T>>, ad: string, yap: () => Promise<T>): Promise<T> {
  let s = m.get(ad);
  if (!s) {
    s = yap();
    m.set(ad, s);
    s.catch(() => m.delete(ad));
  }
  return s;
}

export async function resimOku(adres: string, enCok = Infinity): Promise<Resim> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = adres;
  await img.decode();
  const g = Math.min(enCok, img.naturalWidth);
  const y = Math.round((img.naturalHeight * g) / img.naturalWidth);
  const c = document.createElement("canvas");
  c.width = g;
  c.height = y;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) throw new Error("canvas");
  x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, g, y);
  return { data: x.getImageData(0, 0, g, y).data, width: g, height: y };
}

/** Plakanın dokusu ve küçültülmüş kopyaları; yakın çekimde daha ince doku istenir. */
export const dokuAl = (adres: string, enCok: number) => sakla(dokular, `${enCok}|${adres}`, async () => dokuKatlari(await resimOku(adres, enCok), 7));
