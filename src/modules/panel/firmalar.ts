// Sahip: B. Panel "Firmalar": firma kartları; kurulumdaki (sihirbaz taslağı olan) firmalar da burada.
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";
import { taslaklar, type KurulumTaslagi } from "@/modules/kurulum/taslak";

export interface FirmaKarti {
  slug: string;
  ad: string;
  logo: string | null;
  urun: number;
  yayindaUrun: number;
  adim: "yayında" | "taslak" | "boş";
  /** Sihirbaz taslağı sürüyorsa: "kurulumda: adım 2" ya da "kurulumda: 1/3 ürün yayında". */
  kurulum?: { adim: string };
}

export const adimBul = (urun: number, yayindaUrun: number): FirmaKarti["adim"] =>
  yayindaUrun > 0 ? "yayında" : urun > 0 ? "taslak" : "boş";

/** Taslağın kart etiketi; ürünlerin hepsi yayındaysa kurulum bitmiştir (null). */
export function kurulumEtiketi(t: KurulumTaslagi): string | null {
  const urunler = t.veri.urunler ?? [];
  // Var olan firmaya ürün ekleme açılmış ama ürün yok: süren bir iş değil.
  if (urunler.length === 0 && t.veri.urunEkleme) return null;
  const yayinda = urunler.filter((u) => u.yayinda).length;
  if (urunler.length > 0 && yayinda === urunler.length) return null;
  if (yayinda > 0) return `kurulumda: ${yayinda}/${urunler.length} ürün yayında`;
  return `kurulumda: adım ${t.adim}`;
}

/** Çekirdek kartlara kurulum etiketini ekler; çekirdekte olmayan taslak firmaları sona (ada göre) ekler. */
export function kurulumuBirlestir(kartlar: FirmaKarti[], liste: KurulumTaslagi[]): FirmaKarti[] {
  const etiket = new Map<string, string>();
  for (const t of liste) {
    const e = kurulumEtiketi(t);
    if (e) etiket.set(t.firmaSlug, e);
  }
  const cekirdek = new Set(kartlar.map((k) => k.slug));
  const sonuc = kartlar.map((k) => {
    const e = etiket.get(k.slug);
    return e ? { ...k, kurulum: { adim: e } } : k;
  });
  const yalnizTaslak = liste
    .filter((t) => !cekirdek.has(t.firmaSlug) && etiket.has(t.firmaSlug))
    .map(
      (t): FirmaKarti => ({
        slug: t.firmaSlug,
        ad: t.veri.firma?.ad || t.firmaSlug,
        logo: t.veri.firma?.logo ?? null,
        urun: 0,
        yayindaUrun: 0,
        adim: "boş",
        kurulum: { adim: etiket.get(t.firmaSlug)! },
      }),
    )
    .sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  return [...sonuc, ...yalnizTaslak];
}

export async function firmalar(): Promise<Bolum<FirmaKarti[]>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const [f, u, t] = await Promise.all([
      sb.from("companies").select("id, slug, name, logo_url").order("name"),
      sb.from("products").select("company_id, status"),
      // Taslak tablosu yoksa (migration uygulanmamış) kartlar yine gelir.
      taslaklar(),
    ]);
    if (f.error) throw f.error;
    if (u.error) throw u.error;
    const sayac = new Map<string, { urun: number; yayinda: number }>();
    for (const p of u.data ?? []) {
      const k = sayac.get(p.company_id as string) ?? { urun: 0, yayinda: 0 };
      k.urun += 1;
      if (p.status === "published") k.yayinda += 1;
      sayac.set(p.company_id as string, k);
    }
    const kartlar = (f.data ?? []).map((c): FirmaKarti => {
      const k = sayac.get(c.id as string) ?? { urun: 0, yayinda: 0 };
      return {
        slug: c.slug as string,
        ad: c.name as string,
        logo: (c.logo_url as string | null) ?? null,
        urun: k.urun,
        yayindaUrun: k.yayinda,
        adim: adimBul(k.urun, k.yayinda),
      };
      });
    return { durum: "tamam", veri: kurulumuBirlestir(kartlar, t.durum === "tamam" ? t.veri : []) };
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}
