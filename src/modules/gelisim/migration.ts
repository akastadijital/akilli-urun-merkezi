// Migration dosya adlarını ada çevirir ve depo ile veritabanı arasındaki farkı bulur (saf işlevler).

/** "20261208090000_ext_huni.sql" → "ext_huni"; "0001_init.sql" → "init". */
export function migrationAdi(dosya: string): string {
  return dosya.replace(/\.sql$/, "").replace(/^\d+_/, "");
}

/** Depoda olup uygulanmayanlar (depo sırasıyla). */
export function migrationFarki(depo: string[], uygulanan: string[]): { eksik: string[] } {
  const uygulandi = new Set(uygulanan);
  return { eksik: depo.filter((ad) => !uygulandi.has(ad)) };
}
