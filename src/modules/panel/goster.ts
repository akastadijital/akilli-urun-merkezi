// Sahip: A. "Telefonda göster" ekranının listesi: yayındaki ürünler ve süresi dolmamış satış demoları.
import { getServiceSupabase } from "@/lib/supabase";

export interface Gosterilecek {
  yol: string;
  ad: string;
  firma: string;
  tur: "demo" | "yayında";
}

/** Veritabanından bağımsız açılan örnek demo; her zaman listenin sonunda. */
export const ORNEK_DEMO: Gosterilecek = { yol: "/demo/ornek-makine/pk-200", ad: "Paketleme Makinesi PK-200 (3D dahil)", firma: "Örnek Makine", tur: "demo" };

type Satir = { slug: string; name: string; model: string | null; status: string; demo_until: string | null; companies: { slug: string; name: string } | null };

export function listele(satirlar: Satir[], bugun: string): Gosterilecek[] {
  const liste = satirlar.flatMap((u): Gosterilecek[] => {
    if (!u.companies) return [];
    const ad = [u.name, u.model].filter(Boolean).join(" ");
    if (u.status === "published") return [{ yol: `/p/${u.slug}`, ad, firma: u.companies.name, tur: "yayında" }];
    if (u.demo_until && u.demo_until.slice(0, 10) >= bugun) return [{ yol: `/demo/${u.companies.slug}/${u.slug}`, ad, firma: u.companies.name, tur: "demo" }];
    return [];
  });
  liste.sort((a, b) => a.tur.localeCompare(b.tur, "tr") || a.firma.localeCompare(b.firma, "tr") || a.ad.localeCompare(b.ad, "tr"));
  return [...liste.filter((x) => x.yol !== ORNEK_DEMO.yol), ORNEK_DEMO];
}

export async function gosterilecekler(): Promise<Gosterilecek[]> {
  const sb = getServiceSupabase();
  if (!sb) return [ORNEK_DEMO];
  const { data, error } = await sb
    .from("products")
    .select("slug, name, model, status, demo_until, companies(slug, name)")
    .or("status.eq.published,demo_until.not.is.null")
    .returns<Satir[]>();
  if (error) {
    console.error("gösterilecek ürünler okunamadı:", error.message);
    return [ORNEK_DEMO];
  }
  return listele(data ?? [], new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }));
}
