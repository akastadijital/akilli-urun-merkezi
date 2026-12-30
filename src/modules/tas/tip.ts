// Mermer ve doğal taş showroom'u. Bu klasör yalıtılmıştır: uygulamanın geri kalanından hiçbir şey almaz
// (yalitim.test.ts denetler), böylece ayrı bir depoya taşınabilir.

export type TasDili = "tr" | "en" | "ar";
export type CokDilli = Record<TasDili, string>;

/** Plakaların yan yana gelişi: aynı yönde, 2'li kelebek (bookmatch) ya da 4'lü kelebek. */
export type Dizilim = "duz" | "ikili" | "dortlu";
export type TasTuru = "mermer" | "traverten" | "oniks" | "granit";
export type Yuzey = "cilali" | "honlu" | "dolgulu";

export interface Plaka {
  /** Adresin parçası (/tas/<firma>/<id>) ve QR'ın hedefi: yayına çıktıktan sonra değişmez. */
  id: string;
  ad: CokDilli;
  tur: TasTuru;
  yuzey: Yuzey;
  lot: string;
  enCm: number;
  boyCm: number;
  kalinlikMm: number;
  /** Aynı lottan stoktaki plaka sayısı */
  stok: number;
  /** m² başına fiyat, sent (kuruş hatası olmasın). null: fiyat gösterilmez, alıcı sorar. */
  m2Sent: number | null;
  /** Aynı bloktan ardışık kesim: kelebek dizilebilir */
  kelebek: boolean;
  doku: { buyuk: string; kucuk: string };
  /** Satıldı ya da stoktan çıktı: listede yok, üstündeki QR "stokta değil" sayfasını açar. */
  arsiv?: true;
}

export interface TasFirmasi {
  slug: string;
  ad: string;
  /** Kurgusal örnek firma: her ekranda söylenir, arama motoruna girmez. */
  ornek: boolean;
  paraBirimi: "EUR" | "USD";
  /** Talep nereye gider. Boşsa kullanıcı alıcıyı kendi uygulamasında seçer. */
  whatsapp: string | null;
  eposta: string | null;
  plakalar: Plaka[];
}

/** Alıcının girdiği ölçü satırı: en × boy (cm) × adet */
export interface Parca {
  enCm: number;
  boyCm: number;
  adet: number;
}
