// Sahip: B. Firma kur sihirbazı taslağı (kurulum_taslagi): oku, iyimser kilitle kaydet, adres doluluğu.
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";
import { tumunuOku } from "./oku";

export interface UrunTaslagi {
  slug: string;
  ad: string;
  model: string;
  seri?: string;
  foto?: string;
  adim: 3 | 4 | 5 | 6 | 7 | 8;
  kilitli: boolean;
  kilavuz?: { dil: "tr" | "en" | "de"; revizyon: string; tarih: string; pdf?: string };
  kontrol?: Record<string, true>;
  /** Aktarılan paketin denetle() uyarıları (5. adımda "üreticiye sor" maddeleri). */
  paketUyarilari?: string[];
  /** 5. adım: uyarısız tehlikeli adımlar için yapay zekâ önerileri (anahtar: akis.eksikAnahtari). Karar insanda. */
  uyariOnerileri?: Record<string, UyariOnerisi>;
  yayinda?: boolean;
  /** Ürün zaten kurulu: bu kayıt yeni kılavuz sürümü (ya da ilk kılavuzu) içindir. Adres, ad, model kilitli; eski sürüm onaya kadar yayında. */
  yeniRevizyon?: boolean;
}
export interface UyariOnerisi {
  /** Önerilen uyarı metni (kılavuz dilinde); gerekli görülmediyse boş */
  uyari: string;
  gerekli: boolean;
  gerekce?: string;
}
export interface KurulumVeri {
  firma: { slug: string; ad: string; logo?: string; whatsapp?: string; eposta?: string };
  firmaKilitli: boolean;
  urunEkleme: boolean;
  urunler: UrunTaslagi[];
}
/** adim (firma düzeyi, 1–8): firmada ulaşılan en ileri adım; ürün başına adım UrunTaslagi.adim'da. */
export interface KurulumTaslagi {
  firmaSlug: string;
  adim: number;
  veri: KurulumVeri;
  guncelleme: string;
}

const CAKISMA = "Bu kurulum başka bilgisayarda değişti; sayfayı yenileyin.";
const SUTUNLAR = "firma_slug, adim, veri, guncelleme";

interface Satir {
  firma_slug: string;
  adim: number;
  veri: KurulumVeri;
  guncelleme: string;
}
const esle = (s: Satir): KurulumTaslagi => ({
  firmaSlug: s.firma_slug,
  adim: s.adim,
  veri: s.veri,
  guncelleme: s.guncelleme,
});

export async function taslakOku(firmaSlug: string): Promise<Bolum<KurulumTaslagi | null>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const r = await sb.from("kurulum_taslagi").select(SUTUNLAR).eq("firma_slug", firmaSlug).maybeSingle();
    if (r.error) throw r.error;
    return { durum: "tamam", veri: r.data ? esle(r.data as unknown as Satir) : null };
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}

export async function taslaklar(): Promise<Bolum<KurulumTaslagi[]>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const r = await sb.from("kurulum_taslagi").select(SUTUNLAR);
    if (r.error) throw r.error;
    return { durum: "tamam", veri: ((r.data ?? []) as unknown as Satir[]).map(esle) };
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}

/**
 * beklenenGuncelleme null = yeni taslak (insert); değilse damga uyuşursa günceller (iyimser kilit).
 * oncekiSlug: firma adresi değiştiyse taslağın eski adresi (satır ona göre bulunur, adres t.firmaSlug olur).
 */
export async function taslakKaydet(
  t: KurulumTaslagi,
  beklenenGuncelleme: string | null,
  oncekiSlug?: string,
): Promise<{ tamam: true; guncelleme: string } | { tamam: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: "Sunucu anahtarı yok" };
  const yeniDamga = new Date().toISOString();
  try {
    if (beklenenGuncelleme === null) {
      const r = await sb
        .from("kurulum_taslagi")
        .insert({ firma_slug: t.firmaSlug, adim: t.adim, veri: t.veri, guncelleme: yeniDamga })
        .select("guncelleme")
        .single();
      if (r.error) {
        if ((r.error as { code?: string }).code === "23505") return { tamam: false, neden: CAKISMA };
        throw r.error;
      }
      return { tamam: true, guncelleme: (r.data as unknown as { guncelleme: string }).guncelleme };
    }
    const r = await sb
      .from("kurulum_taslagi")
      .update({ firma_slug: t.firmaSlug, adim: t.adim, veri: t.veri, guncelleme: yeniDamga })
      .eq("firma_slug", oncekiSlug ?? t.firmaSlug)
      .eq("guncelleme", beklenenGuncelleme)
      .select("guncelleme");
    if (r.error) {
      if ((r.error as { code?: string }).code === "23505") return { tamam: false, neden: "Bu adres kullanılıyor." };
      throw r.error;
    }
    const satirlar = (r.data ?? []) as unknown as { guncelleme: string }[];
    if (satirlar.length === 0) return { tamam: false, neden: CAKISMA };
    return { tamam: true, guncelleme: satirlar[0].guncelleme };
  } catch {
    return { tamam: false, neden: "Veritabanına ulaşılamadı" };
  }
}

/**
 * Çekirdekteki (companies/products) ve diğer taslaklardaki firma/ürün adresleri.
 * Okunamazsa "yok": boş küme dönmez (adres boş sanılıp kaydedilmesin).
 */
export async function doluAdresler(): Promise<Bolum<{ firmalar: Set<string>; urunler: Set<string> }>> {
  const firmalar = new Set<string>();
  const urunler = new Set<string>();
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    // 1000 satır sınırı: sayfa sayfa, benzersiz sütuna göre kararlı sıralı.
    const [f, u, t] = await Promise.all([
      tumunuOku<{ slug: string }>((bas, son) => sb.from("companies").select("slug").order("slug").range(bas, son)),
      tumunuOku<{ slug: string }>((bas, son) => sb.from("products").select("slug").order("slug").range(bas, son)),
      tumunuOku<Satir>(
        (bas, son) =>
          sb.from("kurulum_taslagi").select(SUTUNLAR).order("firma_slug").range(bas, son) as unknown as PromiseLike<{
            data: Satir[] | null;
            error: unknown;
          }>,
      ),
    ]);
    for (const x of f) firmalar.add(x.slug);
    for (const x of u) urunler.add(x.slug);
    for (const s of t) {
      firmalar.add(s.firma_slug);
      for (const p of s.veri?.urunler ?? []) urunler.add(p.slug);
    }
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
  return { durum: "tamam", veri: { firmalar, urunler } };
}
