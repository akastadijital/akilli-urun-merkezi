// Sahip: A. Panel "İlgi" ekranı ve firma sayfasındaki bayi listesi (servis rolü).
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceSupabase } from "@/lib/supabase";
import type { SayfaDili } from "@/lib/types";
import type { Bolum } from "@/modules/gelisim/veri";
import type { IlgiTuru } from "./metin";

export interface BayiSatiri {
  id: string;
  kod: string;
  ad: string;
  whatsapp: string | null;
  eposta: string | null;
  dil: SayfaDili;
  acik: boolean;
}

export async function firmaBayileri(sb: SupabaseClient, firma: string): Promise<{ satisEposta: string | null; bayiler: BayiSatiri[] } | null> {
  const r = await sb
    .from("companies")
    .select("lead_contacts(email), dealers(id, code, name, whatsapp, email, locale, active)")
    .eq("slug", firma)
    .maybeSingle<{ lead_contacts: { email: string } | null; dealers: { id: string; code: string; name: string; whatsapp: string | null; email: string | null; locale: SayfaDili; active: boolean }[] }>();
  if (r.error || !r.data) return null;
  return {
    satisEposta: r.data.lead_contacts?.email ?? null,
    bayiler: r.data.dealers
      .map((d) => ({ id: d.id, kod: d.code, ad: d.name, whatsapp: d.whatsapp, eposta: d.email, dil: d.locale, acik: d.active }))
      .sort((a, b) => Number(b.acik) - Number(a.acik) || a.ad.localeCompare(b.ad, "tr")),
  };
}

export interface IlgiSatiri {
  id: number;
  zaman: string;
  tur: IlgiTuru;
  firma: string;
  urun: string;
  bayi: string | null;
  ulke: string | null;
  dil: string | null;
  bildirildi: boolean;
}

export async function ilgiler(gun = 30): Promise<Bolum<IlgiSatiri[]>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  const r = await sb
    .from("leads")
    .select("id, created_at, kind, country, locale, notified_at, dealers(name), products(name, model, companies(name))")
    .gte("created_at", new Date(Date.now() - gun * 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<{ id: number; created_at: string; kind: IlgiTuru; country: string | null; locale: string | null; notified_at: string | null; dealers: { name: string } | null; products: { name: string; model: string; companies: { name: string } | null } | null }[]>();
  if (r.error) return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  return {
    durum: "tamam",
    veri: r.data.map((l) => ({
      id: l.id,
      zaman: l.created_at,
      tur: l.kind,
      firma: l.products?.companies?.name ?? "—",
      urun: l.products ? `${l.products.name} ${l.products.model}` : "—",
      bayi: l.dealers?.name ?? null,
      ulke: l.country,
      dil: l.locale,
      bildirildi: l.notified_at !== null,
    })),
  };
}
