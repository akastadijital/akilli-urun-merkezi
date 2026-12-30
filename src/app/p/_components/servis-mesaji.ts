// Sahip: A. "Servise ulaşın" WhatsApp mesajına konuşmanın bağlamını ekler (servis baştan sormasın; docs/proje-tanitim.md).
// Kişisel veri: mesaj kullanıcının KENDİ WhatsApp'ında açılır, kullanıcı görüp kendisi gönderir; bizim sunucumuza gitmez,
// hiçbir yerde saklanmaz. Soru metni yalnızca kullanıcının yazdığıdır; özet sunucunun kişisel veri içermeyen arıza özetidir.

import { numaraEkle } from "@/modules/talep/numara";

export interface ServisEki {
  /** Servise aktarılan cevaptan önceki kullanıcı sorusu */
  soru?: string;
  /** Özet satırı: `ozetBirlestir` (seçili parça + ChatAnswer.serviceSummary ya da denenen kontroller) */
  ozet?: string;
  /** Ürün sayfasının adresi (servis hangi ürün ve dil olduğunu görsün) */
  adres?: string;
  etiket: { soru: string; ozet: string; adres: string };
}

const SORU_SINIRI = 300;
const METIN_SINIRI = 1200;

const tekSatir = (s: string) => s.replace(/\s+/g, " ").trim();
const kirp = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * WhatsApp (https://wa.me/<numara>?text=…) ya da e-posta bağlantısında metnin sonuna soru, özet ve ürün adresini ekler.
 * Başka bağlantı (tel…) ya da bozuk adres aynen döner; ek boşsa da aynen döner.
 */
export function servisBaglantisi(temel: string | null | undefined, ek: ServisEki): string | null {
  if (!temel) return null;
  let url: URL;
  try {
    url = new URL(temel);
  } catch {
    return temel;
  }
  const eposta = url.protocol === "mailto:";
  if (!eposta && (url.protocol !== "https:" || url.hostname !== "wa.me" || !/^\/\d+$/.test(url.pathname))) return temel;

  const satirlar: string[] = [];
  const soru = ek.soru ? tekSatir(ek.soru) : "";
  if (soru) satirlar.push(`${ek.etiket.soru}: ${kirp(soru, SORU_SINIRI)}`);
  const ozet = ek.ozet ? tekSatir(ek.ozet) : "";
  if (ozet) satirlar.push(`${ek.etiket.ozet}: ${kirp(ozet, SORU_SINIRI)}`);
  if (ek.adres && /^https?:\/\//.test(ek.adres)) satirlar.push(`${ek.etiket.adres}: ${ek.adres}`);
  if (satirlar.length === 0) return temel;
  if (eposta) return numaraEkle(temel, kirp(satirlar.join("\n"), METIN_SINIRI).replace(/\n/g, "\r\n"));

  const ilk = url.searchParams.get("text") ?? "";
  const metin = kirp([ilk, ...satirlar].filter(Boolean).join("\n"), METIN_SINIRI);
  url.searchParams.set("text", metin);
  return url.toString();
}

/**
 * Servis özeti satırı: seçili parçanın görünen adı (istemci bilir; sunucu ham etiketi yazmaz) ve sunucunun özeti (kod / ilgili
 * bölüm) ya da denenen kontrollerin özeti. İkisi de boşsa undefined.
 */
export function ozetBirlestir(parca: string | undefined, ozet: string | undefined, etiket: string): string | undefined {
  const p = parca ? tekSatir(parca) : "";
  const o = ozet ? tekSatir(ozet) : "";
  return [p ? `${etiket}: ${p}` : "", o].filter(Boolean).join(" · ") || undefined;
}
