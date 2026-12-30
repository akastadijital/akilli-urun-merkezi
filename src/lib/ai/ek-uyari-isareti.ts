// Sahip: A. Yayın öncesi denetimde kılavuza SONRADAN eklenen uyarının işareti. Bu satır üreticinin özgün PDF'inde yazmaz: sohbet
// onu kılavuzun o sayfasındaki söz gibi göstermez (bağımsız denetim 2026-12-31). Uyarı yine kırmızı şeritte çıkar.
import type { SayfaDili } from "@/lib/types";

/** Eklenen uyarının işareti (kılavuz dilinde). Ayıklayıcı bunu uyarı cümlesi sayar; onay sayfası ayrıca gösterir. */
export const EK_UYARI_ISARETI: Record<SayfaDili, string> = {
  tr: "⚠ EK UYARI:",
  en: "⚠ ADDED WARNING:",
  de: "⚠ ERGÄNZTER WARNHINWEIS:",
  // Kılavuz çevirileri (src/lib/ceviri): işaret çevrilmez, dilin kendi biçimi yazılır.
  fr: "⚠ AVERTISSEMENT AJOUTÉ :",
  it: "⚠ AVVERTENZA AGGIUNTA:",
  es: "⚠ ADVERTENCIA AÑADIDA:",
  ar: "⚠ تحذير مضاف:",
};

/** Satır eklenmiş uyarıysa işaretsiz metni, değilse null. */
export function ekUyariAyir(satir: string): string | null {
  const s = satir.trim();
  const isaret = Object.values(EK_UYARI_ISARETI).find((i) => s.startsWith(i));
  return (isaret && s.slice(isaret.length).trim()) || null;
}

/** Metin eklenmiş uyarı işareti taşıyor mu (satırın neresinde olursa olsun). */
export const ekUyariVar = (t: string): boolean => Object.values(EK_UYARI_ISARETI).some((i) => t.includes(i));

/** Alıntı gövdesindeki işaretleri kullanıcının anlayacağı başlığa çevirir (`baslik`: "Additional safety warning (not in the original …):"). */
export const ekUyariBaslikla = (t: string, baslik: string): string => Object.values(EK_UYARI_ISARETI).reduce((x, i) => x.split(i).join(`⚠ ${baslik}`), t);

/** Alıntı, parçanın eklenmiş uyarı satırından mı. */
export function ekUyaridanMi(icerik: string, alinti: string | undefined): boolean {
  const duz = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const a = duz(alinti ?? "");
  if (!a) return false;
  const satirlar = icerik.split("\n");
  return satirlar.some((s) => ekUyariAyir(s) !== null && duz(s).includes(a)) && !satirlar.some((s) => ekUyariAyir(s) === null && duz(s).includes(a));
}
