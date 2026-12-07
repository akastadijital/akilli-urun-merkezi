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
}

interface SohbetSatiri {
  created_at: string;
  product_id: string;
  locale: string | null;
  topic: string | null;
  risk: boolean;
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
        ? [{ zaman: s.created_at, firma: u.company, urun: u.name, urunSlug: u.slug, dil: s.locale, konu: s.topic, risk: s.risk }]
        : [];
    })
    .sort((a, b) => Date.parse(b.zaman) - Date.parse(a.zaman));
}

export async function gelenKutusu(gun = 30): Promise<Bolum<Aktarim[]>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const baslangic = new Date(Date.now() - gun * 86_400_000).toISOString();
    const { data: sohbet, error } = await sb
      .from("v_chat_ozet")
      .select("created_at, product_id, locale, topic, risk")
      .eq("handoff", true)
      .gte("created_at", baslangic)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    const satirlar = (sohbet ?? []) as SohbetSatiri[];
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
