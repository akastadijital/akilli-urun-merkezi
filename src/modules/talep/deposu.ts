// Sahip: A. Talep kaydı (sunucu, servis rolü). Kişisel veri yok; parça ve kod yalnızca ürünün kendi listesindeyse yazılır.
import { sayfaDiliMi } from "@/lib/i18n";
import { getServiceSupabase } from "@/lib/supabase";
import type { SayfaDili } from "@/lib/types";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import { TALEP_NO, TALEP_TURLERI, talepNo, type TalepTuru } from "./numara";

export interface Talep {
  no: string;
  tur: TalepTuru;
  productSlug: string;
  sessionId: string;
  locale: SayfaDili;
  parca: string | null;
  /** Kullanıcının yazdıklarındaki koda benzeyen sözcükler; yalnızca kılavuzun listesindeki kod yazılır, kalanı atılır. */
  kodlar: string[];
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const OTURUM = /^[A-Za-z0-9_-]{8,64}$/;
const ETIKET = /^[a-z0-9_]{1,64}$/;

const kodSade = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Geçerliyse talep, değilse null. Bilinmeyen alan atılır; biçime uymayan parça/kod boş sayılır. */
export function talepOku(v: unknown): Talep | null {
  if (typeof v !== "object" || v === null) return null;
  const { no, tur, productSlug, sessionId, locale, parca, kodlar } = v as Record<string, unknown>;
  const t = TALEP_TURLERI.find((x) => x === tur);
  if (!t || typeof no !== "string" || !TALEP_NO.test(no) || typeof productSlug !== "string" || !SLUG.test(productSlug)) return null;
  if (typeof sessionId !== "string" || !OTURUM.test(sessionId) || typeof locale !== "string" || !sayfaDiliMi(locale)) return null;
  return {
    no,
    tur: t,
    productSlug,
    sessionId,
    locale,
    parca: typeof parca === "string" && ETIKET.test(parca) ? parca : null,
    kodlar: Array.isArray(kodlar) ? kodlar.filter((k): k is string => typeof k === "string" && k.length <= 20).slice(0, 10).map(kodSade) : [],
  };
}

export async function talepKaydet(t: Talep, ulke: string | null): Promise<"kaydedildi" | "yok"> {
  const db = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!db) return "yok";
  const u = await db
    .from("products")
    .select("id, company_id, parts(tag), manuals(error_codes(code))")
    .eq("slug", t.productSlug)
    .eq("status", "published")
    .maybeSingle<{ id: string; company_id: string; parts: { tag: string }[]; manuals: { error_codes: { code: string }[] }[] }>();
  if (u.error) throw new Error(`talep: ürün okunamadı: ${u.error.message}`);
  if (!u.data) return "yok";
  const r = await db.from("requests").upsert(
    {
      no: t.no,
      company_id: u.data.company_id,
      product_id: u.data.id,
      kind: t.tur,
      part_tag: u.data.parts.find((p) => p.tag === t.parca)?.tag ?? null,
      error_code: u.data.manuals.flatMap((m) => m.error_codes).find((x) => t.kodlar.includes(kodSade(x.code)))?.code ?? null,
      country: ulke,
      locale: t.locale,
    },
    // Aynı düğmeye ikinci dokunuş aynı numaradır: tek kayıt.
    { onConflict: "no", ignoreDuplicates: true },
  );
  if (r.error) throw new Error(`talep kaydedilemedi: ${r.error.message}`);
  return "kaydedildi";
}

export interface TalepSatiri {
  no: string;
  tur: TalepTuru | "istek";
  zaman: string;
  firma: string;
  urun: string | null;
  konu: string | null;
  not: string | null;
  /** İsteğe eklenen PDF'in depodaki yolu */
  dosya: string | null;
  ulke: string | null;
  dil: string | null;
  kapandi: boolean;
}

interface Ham {
  no: string;
  kind: TalepSatiri["tur"];
  created_at: string;
  part_tag: string | null;
  error_code: string | null;
  note: string | null;
  file_path: string | null;
  country: string | null;
  locale: string | null;
  closed_at: string | null;
  companies: { slug: string; name: string } | null;
  products: { name: string; model: string | null; parts: { tag: string; label: string }[] } | null;
}

export function talepEsle(h: Ham): TalepSatiri {
  const parca = h.part_tag ? (h.products?.parts.find((p) => p.tag === h.part_tag)?.label ?? h.part_tag) : null;
  return {
    no: h.no,
    tur: h.kind,
    zaman: h.created_at,
    firma: h.companies?.name ?? "",
    urun: h.products ? [h.products.name, h.products.model].filter(Boolean).join(" ") : null,
    konu: [h.error_code, parca].filter(Boolean).join(" · ") || null,
    not: h.note,
    dosya: h.file_path,
    ulke: h.country,
    dil: h.locale,
    kapandi: h.closed_at !== null,
  };
}

export const TALEP_ADI: Record<TalepSatiri["tur"], string> = { servis: "Servis", parca: "Yedek parça", basili: "Basılı kopya", istek: "Sizden istek" };

/** En yeni 200 talep; null: okunamadı ya da migration yok. Açık olanlar önce. */
export async function talepler(firma: string | null): Promise<TalepSatiri[] | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
    return [
      { no: "T-ORNEK2", tur: "servis", zaman: "2026-12-20T09:12:00Z", firma: "Örnek Makine A.Ş.", urun: "Paketleme Makinesi PK-200", konu: "E-12", not: null, dosya: null, ulke: "PL", dil: "en", kapandi: false },
      { no: "T-ORNEK3", tur: "parca", zaman: "2026-12-18T14:40:00Z", firma: "Örnek Makine A.Ş.", urun: "Paketleme Makinesi PK-200", konu: "Basınç sensörü", not: null, dosya: null, ulke: "DE", dil: "de", kapandi: true },
    ];
  const db = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!db) return null;
  try {
    let s = db
      .from("requests")
      .select("no, kind, created_at, part_tag, error_code, note, file_path, country, locale, closed_at, companies!inner(slug, name), products(name, model, parts(tag, label))");
    if (firma) s = s.eq("companies.slug", firma);
    const r = await s.order("created_at", { ascending: false }).limit(200).returns<Ham[]>();
    if (r.error) {
      console.error("talepler okunamadı:", r.error.message);
      return null;
    }
    return r.data.map(talepEsle).sort((a, b) => Number(a.kapandi) - Number(b.kapandi));
  } catch {
    return null;
  }
}

/** Panel: talebi kapatır ya da yeniden açar. */
export async function talepDurumu(no: string, kapali: boolean): Promise<boolean> {
  const db = getServiceSupabase();
  if (!db || !TALEP_NO.test(no)) return false;
  const r = await db.from("requests").update({ closed_at: kapali ? new Date().toISOString() : null }).eq("no", no).select("no");
  return !r.error && r.data.length === 1;
}

/** Müşterinin kendi sayfasından isteği (yeni revizyon, düzeltme, yeni ürün). Firma başına en çok 20 açık istek. */
export async function istekKaydet(firma: string, not: string, dosyali: boolean): Promise<{ no: string; yukleme: string | null } | { hata: string }> {
  const db = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  const OLMADI = { hata: "İstek kaydedilemedi. Biraz sonra tekrar deneyin." };
  if (!db) return OLMADI;
  try {
    const f = await db.from("companies").select("id").eq("slug", firma).maybeSingle<{ id: string }>();
    if (f.error || !f.data) return OLMADI;
    const acik = await db.from("requests").select("no", { count: "exact", head: true }).eq("company_id", f.data.id).eq("kind", "istek").is("closed_at", null);
    if (acik.error) return OLMADI;
    if ((acik.count ?? 0) >= 20) return { hata: "20 açık isteğiniz var. Onlar kapanınca yenisini gönderebilirsiniz." };
    const no = talepNo();
    const yol = dosyali ? `${firma}/istek/${no}.pdf` : null;
    const r = await db.from("requests").insert({ no, company_id: f.data.id, kind: "istek", note: not, file_path: yol });
    if (r.error) return OLMADI;
    // Dosya bizim sunucudan geçmez: tarayıcı tek kullanımlık adrese yükler. Adres alınamazsa istek yine kayıtlıdır.
    const y = yol ? await db.storage.from("kaynak").createSignedUploadUrl(yol) : null;
    return { no, yukleme: y?.data?.signedUrl ?? null };
  } catch {
    return OLMADI;
  }
}

/** Panel: isteğe eklenen dosyanın 10 dakikalık adresi. Dosya yüklenmediyse null. */
export async function istekDosyasi(yol: string): Promise<string | null> {
  const r = await getServiceSupabase()?.storage.from("kaynak").createSignedUrl(yol, 600);
  return r?.data?.signedUrl ?? null;
}
