/** Servis asistanının kaynak aldığı kılavuz dilleri: emniyet ve dayanak denetimleri yalnızca bu dillerde koşar. */
export type Locale = "tr" | "en" | "de";

/** Ürün sayfasının dilleri (dil seçici) ve yayınlanabilen kılavuz dilleri. Asistan bunların hepsinde cevap verir; kaynağı `Locale`'dir. */
export type SayfaDili = Locale | "fr" | "it" | "es" | "ar";

export interface Company {
  slug: string;
  name: string;
  logoUrl: string | null;
  /** Servis WhatsApp numarası, ülke koduyla, sadece rakam (örn. 905551112233) */
  serviceWhatsapp: string | null;
  serviceEmail: string | null;
}

export interface ManualVersion {
  locale: SayfaDili;
  /** Çeviriyse kaynak kılavuzun dili: asistan yalnızca özgün kılavuzdan cevap verir. */
  sourceLocale?: Locale | null;
  revision: string;
  publishedAt: string;
  pdfUrl: string;
}

export interface Product {
  slug: string;
  companySlug: string;
  name: string;
  model: string;
  serialRange: string | null;
  imageUrl: string | null;
  /** 3D model (GLB) adresi; yoksa 3D sekmesi gösterilmez */
  model3dUrl: string | null;
  /** AB uygunluk beyanı PDF adresi (products.declaration_url); yoksa bağlantı gösterilmez */
  declarationUrl?: string | null;
  manuals: ManualVersion[];
  /** Yerini yenisine bırakmış (superseded) onaylı revizyonlar, yeniden eskiye; 2023/1230: eski revizyonlar erişilebilir kalır */
  previousManuals?: ManualVersion[];
}
