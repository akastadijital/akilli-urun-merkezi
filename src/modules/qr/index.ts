// Sahip: B (site, demo hattı). Adresten QR üretir: SVG yolu döner, rengi çağıran verir (currentColor).
// Yazdırma ve lazer etiket için yüksek hata düzeltme (H): çizik/kir olsa da okunur.
import { encode } from "uqr";

export interface QrYol {
  /** Kenar boşluğu dahil modül sayısı (viewBox = 0 0 boyut boyut). */
  boyut: number;
  /** Her siyah modül için birim kare; tek <path d>. */
  d: string;
}

export function qrYol(adres: string, kenar = 2): QrYol {
  const { data, size } = encode(adres, { ecc: "H", border: kenar });
  let d = "";
  for (let y = 0; y < size; y++) {
    // Aynı satırdaki ardışık modülleri tek dikdörtgende birleştir (daha küçük SVG).
    for (let x = 0; x < size; x++) {
      if (!data[y][x]) continue;
      let w = 1;
      while (x + w < size && data[y][x + w]) w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w - 1;
    }
  }
  return { boyut: size, d };
}
