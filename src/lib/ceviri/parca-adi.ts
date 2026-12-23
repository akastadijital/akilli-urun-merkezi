// Sahip: A. Parça listesinde farklı iki parça çeviride aynı adı almasın. Neden: canlı denemede (2026-12-22, v0.1.82) "5 Auger" ile
// "24 Worm" ikisi de "Vis sans fin", "2 Grinder Housing" ile "31 Enclosure" ikisi de "Carter" oldu; her satır tek başına doğru
// göründüğü için iki denetim de görmedi. Adıyla sipariş eden müşteriye yanlış parça gider.
import type { Locale, SayfaDili } from "@/lib/types";
import { sade } from "./terim-listesi";

export interface ParcaAdi {
  kaynak: string;
  hedef: string;
}

/** Metin, ancak bu kadar numaralı ad satırı varsa parça listesi sayılır (tek "3. Cleaning" başlığı değil). */
const EN_AZ_SATIR = 3;
const AD_UZUNLUK = 60;

/** "24 Worm: Replacement Part # 177PMG16" → "Worm"; numaralı ad satırı değilse null. */
export function parcaAdi(satir: string): string | null {
  const ad = satir.trim().match(/^\d+[.)]?\s+(\p{L}[^:|]*)/u)?.[1].trim();
  return ad && ad.length <= AD_UZUNLUK && !/[.!?؟]$/.test(ad) ? ad : null;
}

/** Metindeki parça listesinin satırları; liste yoksa boş. */
export function listeSatirlari(metin: string): string[] {
  const s = metin.split("\n").map((x) => x.trim()).filter((x) => parcaAdi(x) !== null);
  return s.length >= EN_AZ_SATIR ? s : [];
}

/** Kaynak bölüm ile çevirisindeki parça adları, satır satır (satır sayısı farklıysa eşlenemez). */
export function adCiftleri(kaynak: string, ceviri: string): ParcaAdi[] {
  if (listeSatirlari(kaynak).length === 0) return [];
  const k = kaynak.split("\n");
  const c = ceviri.split("\n");
  if (k.length !== c.length) return [];
  return k.flatMap((s, i) => {
    const [a, b] = [parcaAdi(s), parcaAdi(c[i])];
    return a && b ? [{ kaynak: a, hedef: b }] : [];
  });
}

/**
 * Parçayı ayırt etmeyen sözcükler: canlı denemede (2026-12-23) "19 Worm Shaft" = "Arbre de vis sans fin", "24 Worm" = "Arbre à vis
 * sans fin" oldu. "sans", "avec", "without" gibi anlam taşıyanlar burada yoktur.
 */
const ARA_SOZCUK: Partial<Record<string, Set<string>>> = {
  en: new Set("a an the of for to".split(" ")),
  fr: new Set("a au aux d de des du en l la le les pour un une".split(" ")),
  it: new Set("a ad al alla allo ai agli alle d da dal dalla dei degli del dell della dello delle di i gli il in l la le lo per un una".split(" ")),
  es: new Set("a al de del el en la las los para un una".split(" ")),
  de: new Set("am an das dem den der des die ein eine fur im in vom von zu zum zur".split(" ")),
  tr: new Set(["icin"]),
};
/** Parça harfi ("Joint A", "SEAL D 20") bağlaç sayılmaz: tek harf ancak küçük, aksanlı ya da kesme işaretliyse ve sonda değilse bağlaçtır. */
function anahtar(s: string, dil: string): string[] {
  const sozcukler = [...s.normalize("NFC").matchAll(/[\p{L}\d]+/gu)];
  return sozcukler.flatMap((m, i) => {
    const x = sade(m[0], dil);
    const harf = m[0].length === 1 && (i === sozcukler.length - 1 || (/^[A-Z]$/.test(m[0]) && !/['’]/.test(s.normalize("NFC")[m.index + 1] ?? "")));
    if (!harf && ARA_SOZCUK[dil]?.has(x)) return [];
    return [dil === "en" && x.length > 3 ? x.replace(/s$/, "") : x];
  });
}

/** Alınmış adlar. `kusur` ad boşsa onu alır (null), başka bir parçanınsa nedenini döner. Aynı parça (aynı kaynak ad) adını paylaşır. */
export function adDefteri(kaynakDili: Locale, dil: SayfaDili) {
  const alinan = new Map<string, { kaynak: string; ad: string }>();
  return {
    kusur({ kaynak, hedef }: ParcaAdi): string | null {
      // Sözcük sırası parçayı değiştirmez: "M6 Screw" = "Screw M6".
      const k = anahtar(kaynak, kaynakDili).sort().join(" ");
      const h = anahtar(hedef, dil).join(" ");
      const o = alinan.get(h);
      if (o && o.kaynak !== k) return `"${hedef}" is already the name of a different part: ${o.ad}`;
      alinan.set(h, { kaynak: k, ad: kaynak });
      return null;
    },
  };
}
