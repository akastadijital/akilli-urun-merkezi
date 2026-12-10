// Sahip: A. Sunucu yoklaması: çevrimdışı kılavuz (CevrimdisiKayit) cihaz ağdayken sunucuya ulaşılıp ulaşılamadığını
// buradan anlar. Hizmet çalışanı bu adrese dokunmaz (public/sw.js açık listesinde yok), yani cevap her zaman ağdan gelir.
export function GET() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
