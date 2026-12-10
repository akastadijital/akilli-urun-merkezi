// Sahip: B. Panel "Gelen kutusu": AI'ın servise aktardığı sorular (salt okunur). v_chat_ozet'te soru metni yok; kişisel veri yok.
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";

export interface Aktarim {
  zaman: string;
  firma: string;
  urun: string;
  urunSlug: string;
  dil: string | null;
  konu: string | null;
  risk: boolean;
  /** Servise aktarılmadı ama uyarı verildi ve kılavuzda bu adım için uyarı cümlesi yoktu (kararlar.md 2026-12-10). */
  eksikUyari: boolean;
}

interface SohbetSatiri {
  created_at: string;
  product_id: string;
  locale: string | null;
  topic: string | null;
  risk: boolean;
  missing_warning?: boolean;
}
interface UrunSatiri {
  id: string;
  slug: string;
  name: string;
  company: string;
}

/** Saf: bilinmeyen ürünü atar, en yeni önce sıralar. */
export function aktarimEsle(sohbet: SohbetSatiri[], urunler: UrunSatiri[]): Aktarim[] {
  const urunBul = new Map(urunler.map((u) => [u.id, u]));
  return sohbet
    .flatMap((s) => {
      const u = urunBul.get(s.product_id);
      return u
        ? [
            {
              zaman: s.created_at,
              firma: u.company,
              urun: u.name,
              urunSlug: u.slug,
              dil: s.locale,
              konu: s.topic,
              risk: s.risk,
              eksikUyari: s.missing_warning === true,
            },
          ]
        : [];
    })
    .sort((a, b) => Date.parse(b.zaman) - Date.parse(a.zaman));
}

const SUTUNLAR: string = "created_at, product_id, locale, topic, risk";

export async function gelenKutusu(gun = 30): Promise<Bolum<Aktarim[]>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const baslangic = new Date(Date.now() - gun * 86_400_000).toISOString();
    // Aktarılanlar + kılavuzda eksik uyarı. missing_warning migration'ı (20261216090000) yoksa yalnızca aktarılanlar.
    const sorgu = (eksikle: boolean) =>
      sb
        .from("v_chat_ozet")
        .select(SUTUNLAR + (eksikle ? ", missing_warning" : ""))
        .or(eksikle ? "handoff.eq.true,missing_warning.eq.true" : "handoff.eq.true")
        .gte("created_at", baslangic)
        .order("created_at", { ascending: false })
        .limit(200);
    let { data: sohbet, error } = await sorgu(true);
    if (error && /missing_warning/.test(error.message)) ({ data: sohbet, error } = await sorgu(false));
    if (error) throw error;
    const satirlar = (sohbet ?? []) as unknown as SohbetSatiri[];
    if (satirlar.length === 0) return { durum: "tamam", veri: [] };
    const idler = [...new Set(satirlar.map((s) => s.product_id))];
    const [urunler, firmalar] = await Promise.all([
      sb.from("products").select("id, slug, name, company_id").in("id", idler),
      sb.from("companies").select("id, name"),
    ]);
    if (urunler.error) throw urunler.error;
    if (firmalar.error) throw firmalar.error;
    const firmaAdi = new Map((firmalar.data ?? []).map((f) => [f.id as string, f.name as string]));
    const esle = (urunler.data ?? []).map((u) => ({
      id: u.id as string,
      slug: u.slug as string,
      name: u.name as string,
      company: firmaAdi.get(u.company_id as string) ?? "—",
    }));
    return { durum: "tamam", veri: aktarimEsle(satirlar, esle) };
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}
