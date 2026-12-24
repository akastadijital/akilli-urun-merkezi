// Sahip: A. Word kılavuzu (.docx) sihirbazda PDF'e çevrilmeden önce denetlenir (tarayıcıda). Çeviriyi masaüstü uygulaması yapar.
import { strFromU8, unzipSync } from "fflate";

export const wordMu = (ad: string) => /\.(docx?|docm|dotx|rtf|odt)$/i.test(ad);

const FARKLI_KAYDET = "Word'de Dosya → Farklı Kaydet ile";

/**
 * Hata metni ya da null. Dış dosyaya bağlı belge (bağlı resim, uzak şablon) çevrilmez: bağlı resim müşterinin bilgisayarında kalmıştır,
 * PDF'te boş çıkar; uzak şablon ise belge açılırken internetten indirilir. Köprüler (hyperlink) serbesttir.
 */
export function wordDenetle(ad: string, b: Uint8Array): string | null {
  if (!/\.docx$/i.test(ad)) return `Yalnızca .docx ve PDF yüklenebilir. Dosyayı ${FARKLI_KAYDET} .docx ya da PDF olarak kaydedin.`;
  if (b.length > 50 * 1024 * 1024) return "Word dosyası en çok 50 MB olabilir.";
  let dosyalar: Record<string, Uint8Array>;
  try {
    dosyalar = unzipSync(b, { filter: (d) => (d.name === "[Content_Types].xml" || d.name.endsWith(".rels")) && d.originalSize < 5 * 1024 * 1024 });
  } catch {
    return "Dosya açılamadı: bozuk ya da parolalı olabilir.";
  }
  const tur = dosyalar["[Content_Types].xml"];
  if (!tur) return "Dosya geçerli bir Word belgesi değil.";
  if (/macroEnabled/i.test(strFromU8(tur))) return `Belge makro içeriyor. ${FARKLI_KAYDET} PDF olarak kaydedip onu yükleyin.`;
  for (const [yol, icerik] of Object.entries(dosyalar)) {
    if (!yol.endsWith(".rels")) continue;
    for (const [bag] of strFromU8(icerik).matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g))
      if (/TargetMode\s*=\s*["']External["']/i.test(bag) && !/Type\s*=\s*["'][^"']*\/hyperlink["']/i.test(bag))
        return `Belge başka bir dosyaya bağlı (bağlı resim ya da şablon); PDF'te eksik çıkar. Bağlantıyı Word'de kesin (Dosya → Bilgi → Dosya bağlantılarını düzenle) ya da müşteriden PDF isteyin.`;
  }
  return null;
}

export const WORD_HATASI: Record<string, string> = {
  "word-yok": `Bu bilgisayarda Microsoft Word yok. Dosyayı ${FARKLI_KAYDET} PDF olarak kaydedip onu yükleyin.`,
  degisiklik: "Belgede kabul edilmemiş değişiklikler var (Değişiklikleri İzle). Hangi metnin geçerli olduğu belli değil: üretici Word'de değişiklikleri kabul ya da reddetsin.",
  acilamadi: `Word belgeyi PDF'e çeviremedi: bozuk ya da parolalı olabilir. Belgeyi ${FARKLI_KAYDET} PDF olarak kaydedip onu yükleyin.`,
  "zaman-asimi": `Çevirme çok uzun sürdü. Belgeyi ${FARKLI_KAYDET} PDF olarak kaydedip onu yükleyin.`,
  tarayici: `Word dosyasını masaüstü uygulaması PDF'e çevirir. Burada dosyayı ${FARKLI_KAYDET} PDF olarak kaydedip onu yükleyin.`,
};
