// Sahip: A. Onay bağlantısı veritabanı erişimi (servis rolü, yalnızca sunucu): onay_istegi_* fonksiyonları
// (migration 20261211090000_core_onay_istegi). Hata metinleri fonksiyonların kendi Türkçe raise exception metinleridir.
import { getServiceSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";

const ANAHTAR_YOK = "Sunucu anahtarı yok";
const ULASILAMADI = "Veritabanına ulaşılamadı";
const FONKSIYON_YOK = "Onay bağlantısı veritabanında yok: core_onay_istegi migration'ı uygulanmamış.";

export type IstekDurumu = "open" | "approved" | "rejected" | "revoked" | "suresi_doldu";

export interface OnayIcerigi {
  durum: IstekDurumu;
  bitis: string;
  /** Bağlantı oluşturulduktan sonra taslak değişti: onaylanamaz. */
  icerik_degisti: boolean;
  /** Bağlantının süresi dolduysa ad, unvan ve not null. */
  karar: { zaman: string; ad: string | null; unvan: string | null; not: string | null } | null;
  firma: { slug: string; ad: string };
  urun: { slug: string; ad: string; model: string };
  /** kaynakDil doluysa bu kılavuz bir çeviridir; özgün metin parçalarda ve hata kodlarında `kaynak` alanında gelir. */
  kilavuz: { dil: string; revizyon: string; tarih: string | null; pdf: string; durum: string; kaynakDil?: string | null; kaynakRevizyon?: string | null };
  parcalar: { baslik: string | null; bas: number | null; bit: number | null; etiket: string | null; risk: boolean; metin: string; kaynak?: { baslik: string | null; metin: string } | null }[];
  hata_kodlari: { kod: string; anlam: string | null; neden: string | null; cozum: string | null; sayfa: number | null; kaynak?: string | null }[];
}

export interface IstekOzeti {
  durum: IstekDurumu | "yok";
  olusturma?: string;
  bitis?: string;
  zaman?: string | null;
  ad?: string | null;
  unvan?: string | null;
  not?: string | null;
  /** Şu anki içeriğin reddi (revizyon adı farklı olsa da); yoksa null. Alan hiç yoksa migration 20270107090000 uygulanmamıştır. */
  red?: { zaman: string; ad: string | null; unvan: string | null; not: string | null; revizyon: string } | null;
}

interface RpcHata {
  code?: string;
  message?: string;
}
type Sonuc<T> = { tamam: true; veri: T } | { tamam: false; neden: string };

function neden(e: RpcHata | null): string {
  if (e?.code === "PGRST202") return FONKSIYON_YOK;
  if (e?.code === "P0001" && e.message) return e.message;
  return ULASILAMADI;
}

// zamanAsimiMs yalnızca okumada: karar (yayınlama) istemci vazgeçse de veritabanında tamamlanabilir.
async function rpc<T>(ad: string, args: Record<string, unknown>, secenek: { zamanAsimiMs?: number; yapan?: string } = {}): Promise<Sonuc<T>> {
  const sb = getServiceSupabase(secenek);
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  try {
    const r = await sb.rpc(ad, args);
    if (r.error) return { tamam: false, neden: neden(r.error) };
    return { tamam: true, veri: r.data as T };
  } catch {
    return { tamam: false, neden: ULASILAMADI };
  }
}

export const istekOlustur = (g: { urun: string; dil: string; revizyon: string; ozet: string; gun?: number }) =>
  rpc<{ id: string; bitis: string }>("onay_istegi_olustur", {
    urun: g.urun,
    dil: g.dil,
    revizyon: g.revizyon,
    jeton_ozeti: g.ozet,
    gun: g.gun ?? 14,
  });

/** Bağlantı sayfası: jeton yoksa "yok". */
export async function istekOku(ozet: string): Promise<Sonuc<OnayIcerigi | "yok">> {
  const r = await rpc<OnayIcerigi | { durum: "yok" }>("onay_istegi_oku", { jeton_ozeti: ozet }, { zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!r.tamam) return r;
  if (r.veri.durum === "yok") return { tamam: true, veri: "yok" };
  const o = r.veri as OnayIcerigi;
  // Aynı kural veritabanında da var (20270105090000); burada migration'ı uygulanmamış ortam için.
  if (o.karar && !(new Date(o.bitis).getTime() > Date.now())) o.karar = { zaman: o.karar.zaman, ad: null, unvan: null, not: null };
  return { tamam: true, veri: o };
}

export const kararVer = (g: {
  ozet: string;
  karar: "onay" | "red";
  ad: string;
  unvan: string;
  not: string | null;
  onayMetni: string;
}) =>
  rpc<{ durum: "onaylandi" | "reddedildi" }>(
    "onay_istegi_karar",
    { jeton_ozeti: g.ozet, karar: g.karar, onaylayan: g.ad, unvan: g.unvan, not_: g.not, onay_metni: g.onayMetni },
    { yapan: "Üretici (onay bağlantısı)" },
  );

/** Panel: bu kılavuzun son isteğinin durumu (jeton özeti dönmez). */
export const istekDurumu = (g: { urun: string; dil: string; revizyon: string }) =>
  rpc<IstekOzeti>("onay_istegi_durumu", { urun: g.urun, dil: g.dil, revizyon: g.revizyon });
