// Sahip: B. Panelin ortak görsel sabitleri.
// Başlık ve sayılar Bahnschrift (Windows'ta yerleşik DIN yazısı; makine tip etiketlerinin dili). Ağdan yazı tipi yok:
// masaüstü uygulaması çevrimdışı da açılır. Gövde metni sistem yazısı.
export const BASLIK_YAZISI = "font-[Bahnschrift,'DIN_Alternate','Barlow',system-ui,sans-serif]";

// Ortam plakası: CANLI kırmızı (dikkat: gerçek müşteri verisi), TEST kehribar, GELİŞTİRME çelik mavisi.
export const ORTAM_RENGI = {
  CANLI: "bg-[#b3261e] text-white",
  TEST: "bg-[#f0b429] text-[#1b1300]",
  GELİŞTİRME: "bg-[#2f5d8a] text-white",
} as const;

// Görünür klavye odağı (tüm panel bağlantıları ve düğmeleri).
export const ODAK =
  "outline-none focus-visible:ring-2 focus-visible:ring-[#f0b429] focus-visible:ring-offset-2 focus-visible:ring-offset-[#18222c]";
