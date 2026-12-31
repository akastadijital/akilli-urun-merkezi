// Metraj, fire, plaka sayısı ve tahmini tutar. Saf hesap; ekran, teklif özeti ve mesaj aynı sonucu kullanır.
import type { Dizilim, Parca, Plaka } from "./tip";
import { plakadanCikan, yerlestir } from "./yerlesim";

export const SINIR = { m2: 100_000, cm: 10_000, adet: 10_000, satir: 6, fire: 50 } as const;
export const KAT: Record<Dizilim, number> = { duz: 1, ikili: 2, dortlu: 4 };
/** Başlangıç fire oranı: kelebekte damar eşleştirmek daha çok kesim payı ister. Kullanıcı değiştirebilir. */
export const VARSAYILAN_FIRE: Record<Dizilim, number> = { duz: 10, ikili: 20, dortlu: 20 };

export type Olcu = { m2: number } | { parcalar: Parca[] };

export interface Sonuc {
  netM2: number;
  /** Fire eklenmiş alan */
  gerekliM2: number;
  plaka: number;
  /** Satın alınan alan: plakalar bütün satılır */
  alinanM2: number;
  /** Fiyat verilmemişse ya da eskiyse null */
  tutarSent: number | null;
  /** Stokta eksik kalan plaka (0: yeterli ya da güncel stok bilinmiyor) */
  eksik: number;
  /** Plakaya tek parça sığmayan satırların sırası (0'dan) */
  sigmayan: number[];
  /** Kesim yerleşimi, alan hesabından daha çok plaka gerektirdi */
  kesimBelirledi: boolean;
}

const yuvarla2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Ölçü geçersizse null (boş alan, sıfır, sınır dışı). */
export function hesapla(
  plaka: Pick<Plaka, "enCm" | "boyCm" | "stok" | "m2Sent">,
  olcu: Olcu,
  dizilim: Dizilim,
  fireYuzde: number,
): Sonuc | null {
  if (!Number.isFinite(fireYuzde) || fireYuzde < 0 || fireYuzde > SINIR.fire) return null;
  // cm² üzerinden tamsayı: 0,1 + 0,2 türü ondalık hata plaka sayısını bir artırmasın.
  let netCm2 = 0;
  let sigmayanCm2 = 0;
  const sigan: Parca[] = [];
  const sigmayan: number[] = [];
  const plakaCm2 = plaka.enCm * plaka.boyCm;
  if ("m2" in olcu) {
    if (!(olcu.m2 > 0) || olcu.m2 > SINIR.m2) return null;
    netCm2 = Math.round(olcu.m2 * 10_000);
  } else {
    if (olcu.parcalar.length === 0 || olcu.parcalar.length > SINIR.satir) return null;
    for (const [i, s] of olcu.parcalar.entries()) {
      const gecerli = s.enCm > 0 && s.boyCm > 0 && s.enCm <= SINIR.cm && s.boyCm <= SINIR.cm && Number.isInteger(s.adet) && s.adet > 0 && s.adet <= SINIR.adet;
      if (!gecerli) return null;
      const alan = s.enCm * s.boyCm * s.adet;
      netCm2 += alan;
      if (plakadanCikan(plaka, s) > 0) sigan.push(s);
      else {
        sigmayan.push(i);
        sigmayanCm2 += alan;
      }
    }
    if (netCm2 > SINIR.m2 * 10_000) return null;
  }
  if (netCm2 <= 0) return null;
  const gerekliCm2 = (netCm2 * (100 + fireYuzde)) / 100;
  const yukari = (n: number) => Math.max(1, Math.ceil(n - 1e-9));
  const alanPlaka = yukari(gerekliCm2 / plakaCm2);
  // Sığan parçalar gerçekten yerleştirilir. Sığmayan satır (ör. duvar) ek yeriyle bölünür: alanı kadar plaka ister;
  // artıktan yalnızca en boş plakanınki sayılır, birçok plakaya dağılmış ince şeritler sayılmaz.
  const yer = sigan.length > 0 ? yerlestir(plaka, sigan) : null;
  const ekPlaka = Math.ceil(Math.max(0, sigmayanCm2 - (yer?.enBosCm2 ?? 0)) / plakaCm2 - 1e-9);
  const enAz = Math.max(alanPlaka, (yer?.plaka ?? 0) + ekPlaka);
  const plakaSayisi = Math.ceil(enAz / KAT[dizilim]) * KAT[dizilim];
  const alinanCm2 = plakaSayisi * plakaCm2;
  return {
    netM2: yuvarla2(netCm2 / 10_000),
    gerekliM2: yuvarla2(gerekliCm2 / 10_000),
    plaka: plakaSayisi,
    alinanM2: yuvarla2(alinanCm2 / 10_000),
    tutarSent: plaka.m2Sent === null ? null : Math.round((alinanCm2 * plaka.m2Sent) / 10_000),
    eksik: plaka.stok === null ? 0 : Math.max(0, plakaSayisi - plaka.stok),
    sigmayan,
    kesimBelirledi: enAz > alanPlaka,
  };
}

/** Arap ve Fars rakamları ile ayırıcıları Latin karşılığına; görünmez karakter ve boşluk atılır. ٬ (binlik) "'" olur. */
const sadelestir = (ham: string) =>
  ham
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[٫،]/g, ",")
    .replace(/\u066c/g, "'")
    .replace(/[\s\u00a0\u200e\u200f]/g, "");

/**
 * "1.250" bin iki yüz elli mi, bir virgül yirmi beş mi? Yanlış metraj ya da fiyat yerine sorulur. Kural tek yerde: panel,
 * m² ve en × boy alanları bunu kullanır. "0,125" ve "1250,125" belirsiz değildir.
 */
export const belirsizSayi = (ham: string): boolean => /^[1-9]\d{0,2}([.,']\d{3})+([.,]\d+)?$/.test(sadelestir(ham));

/** Kullanıcının yazdığı sayı: virgül ya da nokta ondalık, Arap rakamları da olur. Anlaşılmazsa ya da belirsizse null. */
export function sayiOku(ham: string): number | null {
  const s = sadelestir(ham);
  return !/^\d+([.,]\d+)?$/.test(s) || belirsizSayi(s) ? null : Number(s.replace(",", "."));
}
