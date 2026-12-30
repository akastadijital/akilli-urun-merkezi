// Sahip: A. Ctrl+K araması (saf): firma, ürün, ekran. Türkçe harf ve büyük/küçük farkı aranmaz; her sözcük geçmeli.
export interface AramaOgesi {
  ad: string;
  alt: string;
  href: string;
}

const HARF: Record<string, string> = { ı: "i", ş: "s", ğ: "g", ü: "u", ö: "o", ç: "c" };
export const sade = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .replace(/[ışğüöç]/g, (h) => HARF[h])
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** En çok 12 sonuç; adı aranan sözle başlayan önce. */
export function ara(ogeler: AramaOgesi[], soru: string): AramaOgesi[] {
  const q = sade(soru).trim();
  const sozcukler = q.split(/\s+/).filter(Boolean);
  if (sozcukler.length === 0) return ogeler.slice(0, 12);
  return ogeler
    .filter((o) => {
      const m = sade(`${o.ad} ${o.alt}`);
      return sozcukler.every((s) => m.includes(s));
    })
    .map((o, i) => ({ o, i, puan: sade(o.ad).startsWith(q) ? 0 : 1 }))
    .sort((a, b) => a.puan - b.puan || a.i - b.i)
    .slice(0, 12)
    .map((x) => x.o);
}
