// Sahip: B. Panel "Firmalar": firma kartları (salt okunur). Yeni firma ekleme aşama 4.
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";

export interface FirmaKarti {
  slug: string;
  ad: string;
  logo: string | null;
  urun: number;
  yayindaUrun: number;
  adim: "yayında" | "taslak" | "boş";
}

export const adimBul = (urun: number, yayindaUrun: number): FirmaKarti["adim"] =>
  yayindaUrun > 0 ? "yayında" : urun > 0 ? "taslak" : "boş";

export async function firmalar(): Promise<Bolum<FirmaKarti[]>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const [f, u] = await Promise.all([
      sb.from("companies").select("id, slug, name, logo_url").order("name"),
      sb.from("products").select("company_id, status"),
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
    return {
      durum: "tamam",
      veri: (f.data ?? []).map((c) => {
        const k = sayac.get(c.id as string) ?? { urun: 0, yayinda: 0 };
        return {
          slug: c.slug as string,
          ad: c.name as string,
          logo: (c.logo_url as string | null) ?? null,
          urun: k.urun,
          yayindaUrun: k.yayinda,
          adim: adimBul(k.urun, k.yayinda),
        };
      }),
    };
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}
