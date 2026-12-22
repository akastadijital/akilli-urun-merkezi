// Fotoğrafı tarayıcıda küçültür: uzun kenar en çok 1568 px, JPEG. Yeniden çizildiği için EXIF (konum, cihaz, tarih) sunucuya gitmez.
export const FOTO_KENAR = 1568;

/** En/boy oranı korunarak hedef boyut (büyütülmez). */
export function hedefBoyut(en: number, boy: number, kenar = FOTO_KENAR): { en: number; boy: number } {
  const oran = Math.min(1, kenar / Math.max(en, boy, 1));
  return { en: Math.max(1, Math.round(en * oran)), boy: Math.max(1, Math.round(boy * oran)) };
}

export async function fotoKucult(dosya: Blob): Promise<{ tur: "image/jpeg"; veri: string }> {
  const resim = await createImageBitmap(dosya, { imageOrientation: "from-image" });
  try {
    const { en, boy } = hedefBoyut(resim.width, resim.height);
    const tuval = document.createElement("canvas");
    tuval.width = en;
    tuval.height = boy;
    const c = tuval.getContext("2d");
    if (!c) throw new Error("canvas yok");
    c.imageSmoothingQuality = "high";
    c.drawImage(resim, 0, 0, en, boy);
    const url = tuval.toDataURL("image/jpeg", 0.85);
    const veri = url.slice(url.indexOf(",") + 1);
    if (!url.startsWith("data:image/jpeg") || veri.length < 100) throw new Error("jpeg üretilemedi");
    return { tur: "image/jpeg", veri };
  } finally {
    resim.close();
  }
}
