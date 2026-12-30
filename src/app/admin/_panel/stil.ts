// Sahip: B. Panelin ortak görsel sabitleri (tek yer). Sakin, açık zemin; tek vurgu rengi (çelik mavisi).
// Başlık ve sayılar Bahnschrift (Windows'ta yerleşik DIN yazısı; makine tip etiketlerinin dili). Ağdan yazı tipi yok:
// masaüstü uygulaması çevrimdışı da açılır. Gövde metni sistem yazısı (Windows'ta Segoe UI).
//
// Renkler (açık / koyu):
//   zemin   #ffffff / #12171c     yüzey  #f3f5f7 / #1a2128     çizgi #e4e8ec / #26303a
//   mürekkep #1a2430 / #e6eaee    soluk  #5a6672 / #9aa6b2     vurgu #2b5a86 / #8db4dc
// Soluk metin her iki zeminde ve yüzeyde ≥ 4.5:1.
export const BASLIK_YAZISI =
  "font-[Bahnschrift,'DIN_Alternate','DIN_2014','Barlow','Segoe_UI',system-ui,sans-serif]";

export const ZEMIN = "bg-white dark:bg-[#12171c]";
export const YUZEY = "bg-[#f3f5f7] dark:bg-[#1a2128]";
export const MUREKKEP = "text-[#1a2430] dark:text-[#e6eaee]";
export const SOLUK = "text-[#5a6672] dark:text-[#9aa6b2]";
export const CIZGI = "border-[#e4e8ec] dark:border-[#26303a]";
export const AYRAC = "divide-[#e4e8ec] dark:divide-[#26303a]";
export const VURGU = "text-[#2b5a86] dark:text-[#8db4dc]";

// Görünür klavye odağı (tüm panel bağlantıları, düğmeleri ve açılır özetleri).
export const ODAK =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2b5a86] dark:focus-visible:outline-[#8db4dc]";

// Sunucu bileşenleri de kullanır: "use client" dosyasından alınan sabit orada boş gelir.
export const ANA_DUGME = `min-h-11 rounded-md bg-[#2b5a86] px-5 text-[15px] font-medium text-white hover:bg-[#244d73] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#8db4dc] dark:text-[#12171c] ${ODAK}`;

// Sayfa iskeleti ve başlıklar: her ekran aynı ritimde.
export const SAYFA = "w-full max-w-[88rem] flex-1 px-5 pt-6 pb-12 sm:px-8";
export const H1 = `${BASLIK_YAZISI} text-[1.75rem] leading-tight font-semibold tracking-[0.01em] ${MUREKKEP}`;
export const H2 = `${BASLIK_YAZISI} text-lg leading-snug font-semibold tracking-[0.01em] ${MUREKKEP}`;
export const ACIKLAMA = `mt-2 max-w-prose text-[15px] leading-relaxed ${SOLUK}`;
export const BAGLANTI = `${MUREKKEP} rounded-[2px] underline-offset-4 hover:underline ${ODAK}`;
export const YER_TUTUCU = `animate-pulse rounded-lg ${YUZEY}`;

// Küçük, sessiz durum etiketi (metin her zaman var; renk yalnızca nokta).
export const CIP = "inline-flex items-center gap-1.5 whitespace-nowrap text-xs";

// Ortam plakası: CANLI kırmızı (dikkat: gerçek müşteri verisi), TEST kehribar, GELİŞTİRME arduvaz.
export const ORTAM_RENGI = {
  CANLI: "bg-[#b3261e] text-white",
  TEST: "bg-[#f0b429] text-[#1b1300]",
  GELİŞTİRME: "bg-[#3e4c5a] text-white dark:bg-[#4a5a6a]",
} as const;
