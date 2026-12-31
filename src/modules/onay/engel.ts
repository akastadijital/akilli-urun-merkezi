// Sahip: A. Üreticinin reddettiği içerik panelden yayınlanamaz: ekran ve sunucu eylemi aynı cümleyi kullanır.
import type { IstekOzeti } from "./deposu";

/**
 * Onayı panelden kaydetmeye engel: üretici bu içeriği reddetti. Asıl kural veritabanında (approvals_kural);
 * migration'ı uygulanmamış ortamda son kararı red olan kılavuz kapalı kalır.
 */
export function panelEngeli(i: IstekOzeti): string | null {
  const not = i.red ? i.red.not : i.red === undefined && i.durum === "rejected" ? (i.not ?? null) : undefined;
  if (not === undefined) return null;
  return `Üretici bu içeriği reddetti; buradan yayınlanamaz.${not ? ` Notu: "${not}".` : ""} Kılavuzu düzeltin, sonra yeni onay bağlantısı gönderin.`;
}
