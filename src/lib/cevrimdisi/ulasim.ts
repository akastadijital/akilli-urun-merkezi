// Sahip: A. Cihaz ağda görünse de (navigator.onLine) sunucuya ulaşılıyor mu? Kayıttan açılan sayfada uyarı çubuğu
// bununla çıkar. Hizmet çalışanının dokunmadığı /api/saglik'e önbelleksiz, zaman aşımlı istek.

export const SAGLIK_ADRESI = "/api/saglik";
export const YOKLAMA_ZAMAN_ASIMI = 4000;

export type BaglantiDurumu = "cevrimici" | "cevrimdisi" | "ulasilamiyor";

/** true: sunucu cevap verdi (durum kodu ne olursa olsun); false: ağ hatası ya da zaman aşımı. */
export async function sunucuyaUlasiliyor(
  getir: typeof fetch = fetch,
  zamanAsimi = YOKLAMA_ZAMAN_ASIMI,
): Promise<boolean> {
  const iptal = new AbortController();
  const t = setTimeout(() => iptal.abort(), zamanAsimi);
  try {
    await getir(SAGLIK_ADRESI, { cache: "no-store", signal: iptal.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}
