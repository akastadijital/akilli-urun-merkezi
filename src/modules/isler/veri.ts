// Sahip: A. İşler ve firma dosyasının verisi (servis rolü, yalnızca sunucu).
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";
import { tumunuOku } from "@/modules/kurulum/oku";
import type { KurulumTaslagi } from "@/modules/kurulum/taslak";
import { taslaklar } from "@/modules/kurulum/taslak";
import type { IsFirmasi, IsKilavuzu, IsVerisi } from "./liste";
import { ornekIsVerisi } from "./ornek";

type Sb = NonNullable<ReturnType<typeof getServiceSupabase>>;

export interface HamFirma { id: string; slug: string; name: string }
export interface HamUrun { id: string; company_id: string; slug: string; name: string; model: string | null; status: string; model_3d_url: string | null; demo_until: string | null }
export interface HamKilavuz { id: string; product_id: string; locale: string; revision: string; status: IsKilavuzu["durum"]; source_locale: string | null; source_revision: string | null }
export interface HamIstek { manual_id: string; status: "open" | "approved" | "rejected" | "revoked"; created_at: string; expires_at: string; decided_at: string | null; decision_note: string | null }
export interface HamTeslim { id: string; company_id: string; handed_at: string; contents: string[] }
export interface Ham {
  firmalar: HamFirma[];
  urunler: HamUrun[];
  kilavuzlar: HamKilavuz[];
  istekler: HamIstek[];
  kontrol: { manual_id: string; locale: string }[];
  talepler: { company_id: string; created_at: string }[];
  teslimler: HamTeslim[] | null;
  taslaklar: KurulumTaslagi[];
  /** null: core_3d_onay uygulanmamış */
  uc3d?: { onayli: { product_id: string }[]; bekleyen: { product_id: string; updated_at: string }[] } | null;
}

function grupla<T>(liste: T[], anahtar: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of liste) m.set(anahtar(x), [...(m.get(anahtar(x)) ?? []), x]);
  return m;
}
/** Anahtar başına en yeni kayıt (sorgunun sırasına güvenilmez). */
function enYeni<T>(liste: T[], anahtar: (x: T) => string, zaman: (x: T) => string): Map<string, T> {
  const m = new Map<string, T>();
  for (const x of liste) {
    const o = m.get(anahtar(x));
    if (!o || Date.parse(zaman(x)) > Date.parse(zaman(o))) m.set(anahtar(x), x);
  }
  return m;
}

/** Veritabanı satırları → firma başına iş verisi. Yalnızca taslağı olan (henüz veritabanında olmayan) firma da listelenir. */
export function isVerisiEsle(h: Ham): IsVerisi {
  const kilavuz = grupla(h.kilavuzlar, (k) => k.product_id);
  const istek = enYeni(h.istekler, (i) => i.manual_id, (i) => i.created_at);
  const kontrol = grupla(h.kontrol, (k) => k.manual_id);
  const urun = grupla(h.urunler.filter((u) => u.status !== "archived" && !u.demo_until), (u) => u.company_id);
  const talep = grupla(h.talepler, (t) => t.company_id);
  const teslim = enYeni(h.teslimler ?? [], (t) => t.company_id, (t) => t.handed_at);
  const taslak = new Map(h.taslaklar.map((t) => [t.firmaSlug, t]));

  const onayli3d = h.uc3d && new Set(h.uc3d.onayli.map((x) => x.product_id));
  const bekleyen3d = new Map(h.uc3d?.bekleyen.map((x) => [x.product_id, x.updated_at]));

  const kilavuzEsle = (k: HamKilavuz): IsKilavuzu => {
    const i = istek.get(k.id);
    const bekleyen: Record<string, number> = {};
    for (const x of kontrol.get(k.id) ?? []) bekleyen[x.locale] = (bekleyen[x.locale] ?? 0) + 1;
    return {
      dil: k.locale,
      revizyon: k.revision,
      durum: k.status,
      kaynak: k.source_locale ? { dil: k.source_locale, revizyon: k.source_revision ?? "" } : null,
      istek: i ? { durum: i.status, olusturma: i.created_at, bitis: i.expires_at, zaman: i.decided_at, not: i.decision_note } : null,
      kontrol: bekleyen,
    };
  };
  const firmalar = h.firmalar.map((f): IsFirmasi => {
    const t = teslim.get(f.id);
    const acik = talep.get(f.id) ?? [];
    return {
      slug: f.slug,
      ad: f.name,
      taslak: taslak.get(f.slug) ?? null,
      urunler: (urun.get(f.id) ?? []).map((u) => ({
        slug: u.slug,
        ad: [u.name, u.model].filter(Boolean).join(" "),
        yayinda: u.status === "published",
        model3d: u.model_3d_url,
        ...(bekleyen3d.has(u.id) ? { taslak3d: bekleyen3d.get(u.id) } : {}),
        ...(onayli3d && u.status === "published" && u.model_3d_url && !onayli3d.has(u.id) ? { onaysiz3d: true } : {}),
        kilavuzlar: (kilavuz.get(u.id) ?? []).map(kilavuzEsle),
      })),
      talep: acik.length > 0 ? { adet: acik.length, enEski: acik.map((x) => x.created_at).reduce((a, b) => (Date.parse(a) < Date.parse(b) ? a : b)) } : null,
      teslim: t ? { id: t.id, zaman: t.handed_at, icerik: t.contents } : null,
    };
  });
  const bilinen = new Set(h.firmalar.map((f) => f.slug));
  const yalnizTaslak = h.taslaklar
    .filter((t) => !bilinen.has(t.firmaSlug))
    .map((t): IsFirmasi => ({ slug: t.firmaSlug, ad: t.veri.firma?.ad || t.firmaSlug, taslak: t, urunler: [], talep: null, teslim: null }));
  return { firmalar: [...firmalar, ...yalnizTaslak], teslimVar: h.teslimler !== null };
}

/** Teslim kayıtları; tablo yoksa (migration uygulanmamış) null. Başka hata fırlatılır: "hiç teslim yok" sanılmasın. */
export async function teslimleriOku(sb: Sb, firmaId?: string): Promise<HamTeslim[] | null> {
  try {
    return await tumunuOku<HamTeslim>((bas, son) => {
      let q = sb.from("handovers").select("id, company_id, handed_at, contents");
      if (firmaId) q = q.eq("company_id", firmaId);
      return q.order("handed_at", { ascending: false }).order("id").range(bas, son).returns<HamTeslim[]>();
    });
  } catch (e) {
    if (["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) return null;
    throw e;
  }
}

/** 3D onayları ve onay bekleyen değişiklikler; tablo yoksa null. */
async function onay3dOku(sb: Sb): Promise<Ham["uc3d"]> {
  try {
    const [onayli, bekleyen] = await Promise.all([
      tumunuOku<{ product_id: string }>((a, b) => sb.from("model_approvals").select("product_id").order("seq").range(a, b).returns<{ product_id: string }[]>()),
      tumunuOku<{ product_id: string; updated_at: string }>((a, b) => sb.from("model_drafts").select("product_id, updated_at").order("product_id").range(a, b).returns<{ product_id: string; updated_at: string }[]>()),
    ]);
    return { onayli, bekleyen };
  } catch (e) {
    if (["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) return null;
    throw e;
  }
}

export async function isVerisi(simdi = new Date()): Promise<Bolum<IsVerisi>> {
  const sb = getServiceSupabase();
  if (!sb) return process.env.NEXT_PUBLIC_SUPABASE_URL ? { durum: "yok", neden: "Sunucu anahtarı yok" } : { durum: "tamam", veri: ornekIsVerisi(simdi) };
  try {
    const [firmalar, urunler, kilavuzlar, istekler, kontrol, talepler, teslimler, t, uc3d] = await Promise.all([
      tumunuOku<HamFirma>((a, b) => sb.from("companies").select("id, slug, name").order("slug").range(a, b).returns<HamFirma[]>()),
      tumunuOku<HamUrun>((a, b) => sb.from("products").select("id, company_id, slug, name, model, status, model_3d_url, demo_until").order("slug").range(a, b).returns<HamUrun[]>()),
      tumunuOku<HamKilavuz>((a, b) => sb.from("manuals").select("id, product_id, locale, revision, status, source_locale, source_revision").order("id").range(a, b).returns<HamKilavuz[]>()),
      tumunuOku<HamIstek>((a, b) => sb.from("approval_requests").select("manual_id, status, created_at, expires_at, decided_at, decision_note").order("id").range(a, b).returns<HamIstek[]>()),
      tumunuOku<{ manual_id: string; locale: string }>((a, b) => sb.from("translation_items").select("manual_id, locale").eq("status", "review").order("id").range(a, b).returns<{ manual_id: string; locale: string }[]>()),
      tumunuOku<{ company_id: string; created_at: string }>((a, b) => sb.from("requests").select("company_id, created_at").is("closed_at", null).order("no").range(a, b).returns<{ company_id: string; created_at: string }[]>()),
      teslimleriOku(sb),
      taslaklar(),
      onay3dOku(sb),
    ]);
    if (t.durum === "yok") return t;
    return { durum: "tamam", veri: isVerisiEsle({ firmalar, urunler, kilavuzlar, istekler, kontrol, talepler, teslimler, taslaklar: t.veri, uc3d }) };
  } catch (e) {
    console.error("işler okunamadı:", (e as { message?: string }).message ?? e);
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}
