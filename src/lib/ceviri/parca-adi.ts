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

const anahtar = (s: string, dil: string) => (sade(s, dil).match(/[\p{L}\d]+/gu) ?? []).map((x) => (dil === "en" && x.length > 3 ? x.replace(/s$/, "") : x));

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
