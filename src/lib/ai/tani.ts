// Sahip: A. Ölçüm tanısının /api/chat cevabına eklenip eklenmeyeceği.

/**
 * Ölçüm tanısı (arama isabetleri, LLM bölüm seçimi ve ham cevabı, ret nedeni): yalnızca TEST ortamında, yalnızca loopback'e
 * bağlı sunucuda (masaüstü uygulaması: HOSTNAME=127.0.0.1, dışarıdan ulaşılamaz) ve istek açıkça isterse (`x-ai-tani: 1`).
 * Canlı web sunucusunda hiçbir koşulda açılmaz. Ölçüm aracı (`npm run ai-test -- --adres … --ayrinti`) kullanır.
 */
export function taniAcik(request: Request, env: Record<string, string | undefined> = process.env): boolean {
  return (
    env.UYGULAMA_ORTAMI === "test" &&
    (env.HOSTNAME === "127.0.0.1" || env.HOSTNAME === "::1") &&
    request.headers.get("x-ai-tani") === "1"
  );
}
