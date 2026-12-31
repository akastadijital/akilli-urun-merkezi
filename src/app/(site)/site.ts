// Sahip: B. Tanıtım sitesinin tek ayar dosyası. Marka ve iletişim kararı verilince yalnızca burası değişir.

/** Geçici çalışma adı. Marka kararı: docs/kararlar.md (açık). */
export const MARKA = "Akıllı Ürün Merkezi";

/**
 * Satış iletişimi. Boşsa iletişim bölümü ve "pilot için yazın" düğmeleri görünmez (sahte adres gösterilmez).
 * whatsapp: uluslararası biçimde numara (örn. "+90 5xx xxx xx xx"); email: satış adresi.
 */
export const ILETISIM: { email: string | null; whatsapp: string | null } = {
  email: null,
  whatsapp: null,
};

/**
 * Gizlilik sayfasında yazan işletici: verilerden kim sorumlu ve soru kime sorulur. Karar bekliyor (docs/durum.md); boşken sayfa
 * üreticinin servisine yönlendirir ve `npm run canli '--' duman <adres> --canli` KALDI der. Bilgi uydurulmaz.
 */
export const ISLETICI: { ad: string; adres: string; eposta: string } | null = null;

/** Sitenin kalıcı adresi (QR ve arama motoru için). Yoksa istek başlığındaki adres kullanılır. */
export const SITE_URL = process.env.SITE_URL?.replace(/\/+$/, "") || null;

/** Bize ulaşma bağlantısı; iletişim girilmediyse null (çağıran, boş yönlendirme yapmayan bir metin yazar). */
export function iletisimBaglantisi(konu = "Kurucu Pilot", mesaj = "Merhaba, makinemiz için Kurucu Pilot hakkında bilgi almak istiyoruz."): string | null {
  const numara = ILETISIM.whatsapp?.replace(/\D/g, "");
  if (numara) return `https://wa.me/${numara}?text=${encodeURIComponent(mesaj)}`;
  if (ILETISIM.email) return `mailto:${ILETISIM.email}?subject=${encodeURIComponent(konu)}&body=${encodeURIComponent(mesaj)}`;
  return null;
}
