// Sahip: A. Fransızca ve İtalyancada kesme işaretli kısaltma: ünsüz önünde olmaz ("qu’commerciales"), ünlü önünde atlanmaz
// ("QUE À LA MAIN"). İkisi de canlı denemede (2026-12-23) çevirmenden ve ikinci denetimden geçti. Emin olunmayan durum (h aspiré
// olabilecek sözcük, marka, kod, "Placez-le à plat") hata sayılmaz.
import type { SayfaDili } from "@/lib/types";

const KISALTMA: Partial<Record<SayfaDili, string>> = {
  fr: "l|d|j|m|n|s|t|c|qu|jusqu|lorsqu|puisqu|quoiqu",
  it: "l|d|c|un|all|dall|dell|nell|sull|coll|quell|bell",
};
// Aksanlı ünlü de ünlüdür ("l’étape", "c’è").
const ACIK = "aeiouàâäæéèêëîïôöœùûüìòóú";
/** Kısaltılmadan yazılamayan sözcük ve ardından gelen ünlü; kısaltma istemeyen sözcükler dışarıda. */
const EKSIK: Partial<Record<SayfaDili, RegExp[]>> = {
  fr: [
    new RegExp(
      `(?<![\\p{L}\\d'’‑-])(?:le|la|de|que|jusque|lorsque|puisque|ne|se|je|me|te)\\s+(?!(?:ou|où|et|oui|onze|onzième|ouistiti)(?!\\p{L}))(?:[${ACIK}]\\p{L}*|(?:huile|humid|heure|hydrau|hygi|horizont|hélic|hexag|hermét|homolog|homme|habit)\\p{L}*)(?!\\p{L})`,
      "giu",
    ),
    /(?<![\p{L}\d'’‑-])(?:(?:ne|se|me|te)\s+y|si\s+ils?|ce\s+(?:est|était))(?!\p{L})/giu,
  ],
  it: [new RegExp(`(?<![\\p{L}\\d'’‑-])(?:il|del|al|dal|nel|sul|dell[ao]|all[ao]|dall[ao]|nell[ao]|sull[ao])\\s+(?!(?:e|ed|o|od|oppure|i[aeou]\\p{L}*)(?!\\p{L}))[${ACIK}]\\p{L}*`, "giu")],
};

const BUYUK = /^[\p{Lu}]+$/u;
/** Ardından gelen sözcük kod, marka ya da harf mi ("DE EPDM", "de Avantco", "DE A À Z"): küçük harfli sözcük değildir. */
function ozelAd(ilk: string, sonraki: string, kaynak: string): boolean {
  if (sonraki === sonraki.toLowerCase()) return false;
  if (!BUYUK.test(ilk) || !BUYUK.test(sonraki) || /^[A-Z]$/.test(sonraki)) return true;
  return new RegExp(`(?<!\\p{L})${sonraki}(?!\\p{L})`, "u").test(kaynak);
}

export function kisaltmaKusuru(kaynak: string, hedef: string, dil: SayfaDili): string | null {
  const kalip = KISALTMA[dil];
  if (!kalip) return null;
  const h = hedef.normalize("NFC");
  for (const m of h.matchAll(new RegExp(`(?<![\\p{L}\\d'’])(?:${kalip})['’]([\\p{L}\\d]+)`, "giu"))) {
    const unlu = /^[aeiouyhœæ]/i.test(m[1].normalize("NFD"));
    // Harf harf okunan kod ("l’M12", "l’RCD") hata değildir.
    const kod = /\d/.test(m[1]) || /^\p{Lu}{2,5}$/u.test(m[1]);
    if (!unlu && !kod) return `wrong elision before a consonant: ${m[0]}`;
  }
  for (const m of (EKSIK[dil] ?? []).flatMap((k) => [...h.matchAll(k)])) {
    const [ilk, sonraki] = m[0].split(/\s+/);
    if (!ozelAd(ilk, sonraki, kaynak)) return `missing elision before a vowel: ${m[0]}`;
  }
  return null;
}
