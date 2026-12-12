// Sahip: A. Dağıtık hız sınırı: bütün sunucu örneklerinin ortak sayacı (migration 20261217090000_core_hiz_siniri).
// Bellek içi sınırın (src/lib/ai/ratelimit.ts) arkasında ikinci kat: önce bellek (ucuz), geçerse veritabanı.
//
// Kişisel veri yok: anahtar HMAC-SHA256 özetidir (IP ya da oturum kimliği açık yazılmaz). HMAC anahtarı servis
// anahtarından türetilir: yalnızca sunucuda bulunur, yani tablo okunsa bile IP'ler deneme yoluyla çözülemez.
//
// Veritabanına ulaşılamazsa ya da migration uygulanmamışsa izin verilir ("açık kalır"): bellek içi sınır yine çalışır,
// asistan veritabanı yüzünden durmaz. Hata bir kez günlüğe yazılır.
import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface DagitikKural {
  /** Ad alanı + değer, ör. "sohbet:ip" + "203.0.113.5". Değer özetlenir. */
  tur: string;
  deger: string;
  sinir: number;
}

let uyarildi = false;

function tuz(): string {
  return `hiz-siniri:${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`;
}

/** Veritabanına giden anahtar: tür açık, değer HMAC özeti (geri çevrilemez, 120 karakteri aşmaz). */
export function dagitikAnahtar(tur: string, deger: string, gizli = tuz()): string {
  const ozet = createHmac("sha256", gizli).update(`${tur}\u0000${deger}`).digest("base64url").slice(0, 32);
  return `${tur.slice(0, 40)}:${ozet}`;
}

/** true: izin ver. Bütün kurallar aynı pencerede tek çağrıyla sayılır. */
export async function dagitikIzin(sb: SupabaseClient | null, kurallar: DagitikKural[], pencereSn: number): Promise<boolean> {
  if (!sb || kurallar.length === 0) return true;
  try {
    const r = await sb.rpc("hiz_siniri_say", {
      anahtarlar: kurallar.map((k) => dagitikAnahtar(k.tur, k.deger)),
      sinirlar: kurallar.map((k) => k.sinir),
      pencere_sn: pencereSn,
    });
    if (r.error) throw new Error(r.error.code === "PGRST202" ? "hiz_siniri_say yok (migration uygulanmamış)" : r.error.message);
    return r.data !== false;
  } catch (e) {
    if (!uyarildi) {
      uyarildi = true;
      console.warn("Dağıtık hız sınırı çalışmıyor, yalnızca bellek içi sınır var:", e instanceof Error ? e.message : e);
    }
    return true;
  }
}

/** Testler için: uyarı bayrağını sıfırlar. */
export function _uyariSifirla(): void {
  uyarildi = false;
}

/**
 * Bellek içi sayaç anahtarı için istemci IP'si: önce platformun yazdığı (istemcinin taklit edemediği) başlıklar,
 * en son x-forwarded-for'un ilk değeri. Saklanmaz, günlüğe yazılmaz.
 */
export function istemciIp(h: Headers): string {
  return (
    h.get("cf-connecting-ip")?.trim() ||
    h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "bilinmiyor"
  );
}
