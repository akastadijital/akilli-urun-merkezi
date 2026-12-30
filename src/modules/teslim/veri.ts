// Sahip: A. Teslim paketinin verisi (servis rolü): yalnızca yayındaki ürünlerin onaylı kılavuzları.
import type { SupabaseClient } from "@supabase/supabase-js";
import { kendiPdfYolu, yayinOneki } from "@/lib/export/pdf-depo";
import { createSupabaseExportStore } from "@/lib/export/store";
import { uyumHtml } from "@/lib/uyum/html";
import { supabaseUyumGirdileri } from "@/lib/uyum/store";
import type { SayfaDili } from "@/lib/types";
import { qrPng } from "@/modules/demo/qr-png";
import { qrMetni } from "@/modules/kurulum/onay";
import { firmaKoku } from "@/modules/panel/firma-koku";
import { GLB_YOLU as MODEL_YOLU } from "@/lib/glb-yolu";
import type { TeslimFirmasi, TeslimUrunu } from "./paket";

/** Okunamayan dosya paketi durdurur: müşteriye eksik kılavuz teslim edilmesin. */
export class EksikDosya extends Error {}

/** null: böyle bir firma yok. */
export async function teslimVerisi(sb: SupabaseClient, firma: string, site: string | null): Promise<{ firma: TeslimFirmasi; urunler: TeslimUrunu[] } | null> {
  const f = await sb.from("companies").select("id, slug, name, service_whatsapp, service_email").eq("slug", firma).maybeSingle();
  if (f.error) throw f.error;
  if (!f.data) return null;
  const u = await sb
    .from("products")
    .select("slug, name, model, model_3d_url, manuals(locale, revision, status)")
    .eq("company_id", f.data.id)
    .eq("status", "published")
    .order("slug");
  if (u.error) throw u.error;
  const kok = await firmaKoku(firma, site);
  const depo = createSupabaseExportStore(sb);
  const onek = yayinOneki(sb);
  const indir = async (yol: string | null, kova: "kaynak" | "yayin"): Promise<Uint8Array | null> => {
    if (!yol) return null;
    const r = await sb.storage.from(kova).download(yol);
    if (r.error || !r.data) throw new EksikDosya(yol);
    return new Uint8Array(await r.data.arrayBuffer());
  };
  const uyum = new Map((await supabaseUyumGirdileri(sb, { firma })).map((g) => [g.urun.slug, uyumHtml(g, kok)]));
  const urunler: TeslimUrunu[] = [];
  for (const p of u.data ?? []) {
    const manuals = (p.manuals ?? []) as { locale: SayfaDili; revision: string; status: string }[];
    const kilavuzlar: TeslimUrunu["kilavuzlar"] = [];
    for (const m of manuals.filter((x) => x.status !== "draft")) {
      const k = await depo.load(p.slug as string, m.locale, m.revision);
      if (k) kilavuzlar.push({ m: k, pdf: await indir(kendiPdfYolu(k.pdfUrl, onek), "kaynak") });
    }
    // Panelin yüklediği model kendi kovamızdadır; başka sitedeki model pakete girmez.
    const uc3d = (p.model_3d_url as string | null) ?? "";
    const uc3dYol = uc3d.startsWith(onek) && MODEL_YOLU.test(uc3d.slice(onek.length)) ? uc3d.slice(onek.length) : null;
    urunler.push({
      slug: p.slug as string,
      ad: p.name as string,
      model: p.model as string,
      kilavuzlar,
      uyum: uyum.get(p.slug as string),
      model3d: await indir(uc3dYol, "yayin"),
      qr: kok ? new Uint8Array(qrPng(qrMetni(kok, p.slug as string), { olcek: 12, kenar: 4 })) : null,
    });
  }
  return {
    firma: { slug: f.data.slug as string, ad: f.data.name as string, whatsapp: f.data.service_whatsapp ?? null, eposta: f.data.service_email ?? null, kok },
    urunler,
  };
}
