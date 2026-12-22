// Sahip: A. Satış demosunun Kılavuz sekmesi. Kurgusal örnek ürün (PK-200) tam metniyle okunur; aday firmanın üretici onayı
// olmayan taslağından yalnızca içindekiler (bölüm adı + sayfa) gösterilir: kılavuz metni onaysız yayınlanmaz.
import { createSupabaseStore } from "./ai/store";
import { defaultLocale, kaynakDiliMi } from "./i18n";
import { bolumlereAyir, type OkuyucuKilavuz } from "./manual/okuyucu";
import { ornekDemoKilavuzu } from "./ornek-demo";
import { getServiceSupabase } from "./supabase";
import type { Locale, SayfaDili } from "./types";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "./zaman-asimi";

export async function demoKilavuzu(slug: string, dil: SayfaDili): Promise<{ dil: Locale; icerik: OkuyucuKilavuz } | null> {
  const kaynak = kaynakDiliMi(dil) ? dil : defaultLocale;
  const ornek = ornekDemoKilavuzu(slug, kaynak);
  if (ornek) return { dil: ornek.manualLocale, icerik: { revizyon: "", bolumler: bolumlereAyir(ornek.chunks), hataKodlari: [] } };
  const db = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!db) return null;
  // Kılavuz okunamazsa demo yine açılır (asistan ve 3D çalışır).
  const k = await createSupabaseStore(db)
    .load(slug, kaynak, { demo: true })
    .catch(() => null);
  if (!k || k.chunks.length === 0) return null;
  const bolumler = bolumlereAyir(k.chunks).map((b) => ({ ...b, parcalar: b.parcalar.map((p) => ({ ...p, metin: "" })) }));
  return { dil: k.manualLocale, icerik: { revizyon: "", bolumler, hataKodlari: [] } };
}
