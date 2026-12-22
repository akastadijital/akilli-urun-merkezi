// Sahip: A. Panelde kılavuz çevirisi: veritabanı (servis rolü, yalnızca sunucu). Kaynak = ürünün YAYINDAKİ özgün tr/en/de
// kılavuzu (içeriği kilitli). Çeviri işi translation_items'ta birikir; tamamlanınca kilavuz_aktar ile taslak kılavuz olur.
import { demoChunks, demoCompanies, demoProducts } from "@/lib/demo-data";
import { kaynakDiliMi, sayfaDilleri } from "@/lib/i18n";
import { getServiceSupabase } from "@/lib/supabase";
import type { Locale, SayfaDili } from "@/lib/types";
import type { Bolum } from "@/modules/gelisim/veri";
import { tumunuOku } from "@/modules/kurulum/oku";
import { SLUG } from "@/modules/panel/model3d";
import type { CeviriKusuru } from "@/lib/ceviri/cevir";
import type { UrunTerimi } from "@/lib/ceviri/terim-listesi";
import { ceviriRevizyonu, type Metinler, type Oge, type OgeDurumu } from "./oge";

export const ANAHTAR_YOK = "Sunucu anahtarı yok; kaydedilemez.";
const ULASILAMADI = "Veritabanına ulaşılamadı";
const MIGRATION_YOK = "Çeviri tabloları veritabanında yok: core_ceviri ya da core_ceviri_terimleri migration'ı uygulanmamış.";
type Sb = NonNullable<ReturnType<typeof getServiceSupabase>>;

export interface CeviriKilavuzu {
  revizyon: string;
  durum: "draft" | "published" | "superseded";
  pdf: string;
}
export interface DilDurumu {
  dil: SayfaDili;
  hazir: number;
  kontrol: number;
  /** Bu kaynak revizyonun bu dildeki çeviri kılavuzları (yayında olan önce, sonra taslak) */
  kilavuzlar: CeviriKilavuzu[];
  /** Bu dilde başka kaynaktan yapılmış çevirilerin revizyon adları (üstüne yazılmaz) */
  dolu: string[];
}
export interface CeviriBaglami {
  urun: { id: string; slug: string; ad: string; model: string; seri: string | null; firma: string; firmaAd: string };
  /** Çevrilebilecek kaynaklar: yayındaki özgün kılavuzlar */
  kaynaklar: { id: string; dil: Locale; revizyon: string }[];
  kaynak: { id: string; dil: Locale; revizyon: string } | null;
  diller: DilDurumu[];
}

interface ManualSatiri {
  id: string;
  locale: string;
  revision: string;
  status: CeviriKilavuzu["durum"];
  pdf_url: string;
  source_locale: string | null;
  source_revision: string | null;
}

/** Kaynak sırası: istenen dil, yoksa tr, en, de sırasıyla ilk yayında özgün kılavuz. */
function baglamKur(urun: CeviriBaglami["urun"], manuals: ManualSatiri[], istenen: string | null): CeviriBaglami {
  const kaynaklar = manuals
    .filter((m) => m.status === "published" && !m.source_locale && kaynakDiliMi(m.locale))
    .map((m) => ({ id: m.id, dil: m.locale as Locale, revizyon: m.revision }))
    .sort((a, b) => sayfaDilleri.indexOf(a.dil) - sayfaDilleri.indexOf(b.dil));
  const kaynak = kaynaklar.find((k) => k.dil === istenen) ?? kaynaklar[0] ?? null;
  // Taslak ya da eski olsa bile: o dilde üreticinin kendi kılavuzu varsa çeviri yapılmaz.
  const ozgun = new Set(manuals.filter((m) => !m.source_locale).map((m) => m.locale));
  const SIRA = { published: 0, draft: 1, superseded: 2 };
  return {
    urun,
    kaynaklar,
    kaynak,
    diller: kaynak
      ? sayfaDilleri
          .filter((d) => !ozgun.has(d))
          .map((dil) => ({
            dil,
            hazir: 0,
            kontrol: 0,
            dolu: manuals.filter((m) => m.locale === dil && !(m.source_locale === kaynak.dil && m.source_revision === kaynak.revizyon)).map((m) => m.revision),
            kilavuzlar: manuals
              .filter((m) => m.locale === dil && m.source_locale === kaynak.dil && m.source_revision === kaynak.revizyon)
              .sort((a, b) => SIRA[a.status] - SIRA[b.status])
              .map((m) => ({ revizyon: m.revision, durum: m.status, pdf: m.pdf_url })),
          }))
      : [],
  };
}

const hataNedeni = (e: unknown): string => {
  const kod = (e as { code?: string } | null)?.code;
  return kod === "42703" || kod === "42P01" || kod === "PGRST205" ? MIGRATION_YOK : ULASILAMADI;
};

/** null: böyle bir ürün yok (sayfa notFound). Dil başına hazır/kontrol sayıları dahil. */
export async function ceviriBaglami(firma: string, urun: string, kaynakDil: string | null): Promise<Bolum<CeviriBaglami> | null> {
  if (!SLUG.test(firma) || !SLUG.test(urun)) return null;
  const sb = getServiceSupabase();
  if (!sb) return ornekBaglam(firma, urun, kaynakDil) ?? { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const u = await sb
      .from("products")
      .select("id, slug, name, model, serial_range, companies!inner(slug, name)")
      .eq("slug", urun)
      .eq("companies.slug", firma)
      .maybeSingle();
    if (u.error) throw u.error;
    if (!u.data) return null;
    const f = u.data.companies as unknown as { slug: string; name: string };
    const m = await sb.from("manuals").select("id, locale, revision, status, pdf_url, source_locale, source_revision").eq("product_id", u.data.id);
    if (m.error) throw m.error;
    const b = baglamKur(
      { id: u.data.id, slug: u.data.slug, ad: u.data.name, model: u.data.model, seri: u.data.serial_range ?? null, firma: f.slug, firmaAd: f.name },
      (m.data ?? []) as ManualSatiri[],
      kaynakDil,
    );
    if (b.kaynak) {
      const kaynakId = b.kaynak.id;
      const sayim = await tumunuOku<{ locale: string; status: string }>((bas, son) =>
        sb.from("translation_items").select("locale, status").eq("manual_id", kaynakId).order("id").range(bas, son),
      );
      for (const d of b.diller) {
        const bu = sayim.filter((s) => s.locale === d.dil);
        d.kontrol = bu.filter((s) => s.status === "review").length;
        d.hazir = bu.length - d.kontrol;
      }
    }
    return { durum: "tamam", veri: b };
  } catch (e) {
    return { durum: "yok", neden: hataNedeni(e) };
  }
}

interface ParcaSatiri {
  id: string;
  section_title: string | null;
  page_start: number | null;
  page_end: number | null;
  part_tag: string | null;
  is_risk: boolean;
  content: string;
}
interface KodSatiri {
  id: string;
  code: string;
  meaning: string | null;
  cause: string | null;
  solution_steps: string | null;
  page: number | null;
}
interface OgeSatiri {
  id: string;
  chunk_id: string | null;
  error_code_id: string | null;
  title: string | null;
  content: string | null;
  cause: string | null;
  solution: string | null;
  status: Exclude<OgeDurumu, "bekliyor">;
  notes: CeviriKusuru[];
}

/** Kılavuz sırasıyla bölümler, sonra hata kodları. */
async function kilavuzSatirlari(sb: Sb, manualId: string): Promise<{ parcalar: ParcaSatiri[]; kodlar: KodSatiri[] }> {
  const [parcalar, kodlar] = await Promise.all([
    tumunuOku<ParcaSatiri>((bas, son) =>
      sb
        .from("manual_chunks")
        .select("id, section_title, page_start, page_end, part_tag, is_risk, content")
        .eq("manual_id", manualId)
        .order("page_start")
        .order("ord")
        .range(bas, son),
    ),
    tumunuOku<KodSatiri>((bas, son) =>
      sb.from("error_codes").select("id, code, meaning, cause, solution_steps, page").eq("manual_id", manualId).order("page").order("code").range(bas, son),
    ),
  ]);
  return { parcalar, kodlar };
}

const kaynakOgeleri = (parcalar: ParcaSatiri[], kodlar: KodSatiri[]): Oge[] => [
  ...parcalar.map<Oge>((p) => ({
    id: p.id, tur: "bolum", kod: null, sayfa: p.page_start, sayfaBitis: p.page_end, etiket: p.part_tag, risk: p.is_risk,
    kaynak: { baslik: p.section_title || null, metin: p.content, neden: null, cozum: null },
    ceviri: null, durum: "bekliyor", kusurlar: [],
  })),
  ...kodlar.map<Oge>((k) => ({
    id: k.id, tur: "kod", kod: k.code, sayfa: k.page, sayfaBitis: null, etiket: null, risk: false,
    kaynak: { baslik: null, metin: k.meaning ?? "", neden: k.cause || null, cozum: k.solution_steps || null },
    ceviri: null, durum: "bekliyor", kusurlar: [],
  })),
];

/** Kaynağın bütün öğeleri, bu dildeki çevirileriyle. Hata fırlatır. */
async function ogelerSb(sb: Sb, kaynakId: string, dil: SayfaDili): Promise<Oge[]> {
  const [{ parcalar, kodlar }, ceviriler] = await Promise.all([
    kilavuzSatirlari(sb, kaynakId),
    tumunuOku<OgeSatiri>((bas, son) =>
      sb
        .from("translation_items")
        .select("id, chunk_id, error_code_id, title, content, cause, solution, status, notes")
        .eq("manual_id", kaynakId)
        .eq("locale", dil)
        .order("id")
        .range(bas, son),
    ),
  ]);
  const harita = new Map(ceviriler.map((c) => [c.chunk_id ?? c.error_code_id, c]));
  return kaynakOgeleri(parcalar, kodlar).map((o) => {
    const c = harita.get(o.id);
    if (!c) return o;
    return { ...o, ceviri: { baslik: c.title, metin: c.content ?? "", neden: c.cause, cozum: c.solution }, durum: c.status, kusurlar: Array.isArray(c.notes) ? c.notes : [] };
  });
}

export async function ceviriOgeleri(b: CeviriBaglami, dil: SayfaDili): Promise<Bolum<Oge[]>> {
  if (!b.kaynak) return { durum: "tamam", veri: [] };
  const sb = getServiceSupabase();
  if (!sb) return { durum: "tamam", veri: ornekOgeler(b.urun.slug, b.kaynak.dil, dil) };
  try {
    return { durum: "tamam", veri: await ogelerSb(sb, b.kaynak.id, dil) };
  } catch (e) {
    return { durum: "yok", neden: hataNedeni(e) };
  }
}

export type Sonuc = { tamam: true } | { tamam: false; neden: string };

const satir = (kaynakId: string, dil: SayfaDili, o: Oge, c: Metinler, durum: "auto" | "review" | "human", kusurlar: CeviriKusuru[]) => ({
  manual_id: kaynakId,
  locale: dil,
  chunk_id: o.tur === "bolum" ? o.id : null,
  error_code_id: o.tur === "kod" ? o.id : null,
  title: c.baslik,
  content: c.metin,
  cause: c.neden,
  solution: c.cozum,
  status: durum,
  notes: kusurlar,
  updated_at: new Date().toISOString(),
});

/** Makine çevirisini yazar; o sırada başka oturumun ya da insanın yazdığı öğeye dokunmaz. */
export async function makineYaz(
  kaynakId: string,
  dil: SayfaDili,
  sonuclar: { oge: Oge; ceviri: Metinler; kusurlar: CeviriKusuru[] }[],
): Promise<Sonuc> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  const satirlar = sonuclar.map((s) => satir(kaynakId, dil, s.oge, s.ceviri, s.kusurlar.length > 0 ? "review" : "auto", s.kusurlar));
  for (const sutun of ["chunk_id", "error_code_id"] as const) {
    const bu = satirlar.filter((s) => s[sutun]);
    if (bu.length === 0) continue;
    const r = await sb.from("translation_items").upsert(bu, { onConflict: `${sutun},locale`, ignoreDuplicates: true });
    if (r.error) return { tamam: false, neden: hataNedeni(r.error) };
  }
  return { tamam: true };
}

/** `kabul`: denetimin reddettiği ama insanın "yine de" kabul ettiği cümleler; satırda iz olarak kalır. */
export async function insanYaz(kaynakId: string, dil: SayfaDili, o: Oge, c: Metinler, kabul: CeviriKusuru[]): Promise<Sonuc> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  const r = await sb
    .from("translation_items")
    .upsert([satir(kaynakId, dil, o, c, "human", kabul)], { onConflict: `${o.tur === "bolum" ? "chunk_id" : "error_code_id"},locale` });
  return r.error ? { tamam: false, neden: hataNedeni(r.error) } : { tamam: true };
}

/** Yeniden çevrilsin diye makine çevirisini siler: tek öğe ya da kontrol bekleyenlerin hepsi. İnsanın düzelttiği yalnızca tek tek silinir. */
export async function ceviriSil(kaynakId: string, dil: SayfaDili, oge: Oge | null): Promise<Sonuc> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  const s = sb.from("translation_items").delete().eq("manual_id", kaynakId).eq("locale", dil);
  const r = await (oge ? s.eq(oge.tur === "bolum" ? "chunk_id" : "error_code_id", oge.id) : s.eq("status", "review"));
  return r.error ? { tamam: false, neden: hataNedeni(r.error) } : { tamam: true };
}

/** Bu kılavuzun bu dildeki terim listesi; henüz çıkarılmadıysa null. */
export async function terimOku(kaynakId: string, dil: SayfaDili): Promise<Bolum<UrunTerimi[] | null>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "tamam", veri: dil === "fr" ? ORNEK_TERIMLER : null };
  const r = await sb.from("translation_terms").select("terms").eq("manual_id", kaynakId).eq("locale", dil).maybeSingle();
  if (r.error) return { durum: "yok", neden: hataNedeni(r.error) };
  return { durum: "tamam", veri: Array.isArray(r.data?.terms) ? (r.data.terms as UrunTerimi[]) : null };
}

/** `ilk`: listeyi başka oturum az önce yazdıysa ona dokunmaz (bütün bölümler aynı listeyle çevrilsin). */
export async function terimYaz(kaynakId: string, dil: SayfaDili, terimler: UrunTerimi[], ilk: boolean): Promise<Sonuc> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  const r = await sb
    .from("translation_terms")
    .upsert([{ manual_id: kaynakId, locale: dil, terms: terimler, updated_at: new Date().toISOString() }], { onConflict: "manual_id,locale", ignoreDuplicates: ilk });
  return r.error ? { tamam: false, neden: hataNedeni(r.error) } : { tamam: true };
}

/**
 * Hazırlanacak revizyon ve taslağın durumu. `eski`: taslak hazırlandıktan sonra çeviri değişti; onaya taslağın kendisi
 * gideceği için önce yeniden hazırlanmalı.
 */
export async function taslakDurumu(b: CeviriBaglami, dil: SayfaDili, ogeler: Oge[]): Promise<{ revizyon: string; taslak: CeviriKilavuzu | null; eski: boolean }> {
  const { kilavuzlar = [], dolu = [] } = b.diller.find((d) => d.dil === dil) ?? {};
  const taslak = kilavuzlar.find((k) => k.durum === "draft") ?? null;
  const revizyon = taslak?.revizyon ?? ceviriRevizyonu(b.kaynak?.revizyon ?? "", kilavuzlar, dolu);
  const sb = getServiceSupabase();
  if (!taslak || !sb) return { revizyon, taslak, eski: false };
  const m = await sb.from("manuals").select("id").eq("product_id", b.urun.id).eq("locale", dil).eq("revision", taslak.revizyon).maybeSingle();
  if (m.error || !m.data) return { revizyon, taslak, eski: true };
  const t = await kilavuzSatirlari(sb, m.data.id as string);
  const ozet = (o: Oge[], c: (x: Oge) => Metinler | null) => JSON.stringify(o.map((x) => [x.kod, x.sayfa, c(x)?.baslik || null, c(x)?.metin, c(x)?.neden || null, c(x)?.cozum || null]));
  return { revizyon, taslak, eski: ozet(kaynakOgeleri(t.parcalar, t.kodlar), (x) => x.kaynak) !== ozet(ogeler, (x) => x.ceviri) };
}

// ---------- örnek (veritabanı yokken: geliştirme ve e2e) ----------

const ORNEK_TERIMLER: UrunTerimi[] = [{ kaynak: "Basınç sensörü", hedef: "Capteur de pression" }];

function ornekBaglam(firma: string, urun: string, kaynakDil: string | null): Bolum<CeviriBaglami> | null {
  const u = demoProducts.find((p) => p.slug === urun && p.companySlug === firma);
  const f = demoCompanies.find((c) => c.slug === firma);
  if (!u || !f) return null;
  const b = baglamKur(
    { id: urun, slug: urun, ad: u.name, model: u.model, seri: u.serialRange, firma, firmaAd: f.name },
    u.manuals.map((m) => ({ id: `ornek-${m.locale}`, locale: m.locale, revision: m.revision, status: "published", pdf_url: m.pdfUrl, source_locale: null, source_revision: null })),
    kaynakDil,
  );
  for (const d of b.diller) {
    const o = ornekOgeler(urun, b.kaynak!.dil, d.dil);
    d.kontrol = o.filter((x) => x.durum === "review").length;
    d.hazir = o.filter((x) => x.durum === "auto").length;
  }
  return { durum: "tamam", veri: b };
}

function ornekOgeler(urun: string, kaynakDil: Locale, dil: SayfaDili): Oge[] {
  const parcalar = demoChunks[urun]?.[kaynakDil] ?? [];
  const ogeler = kaynakOgeleri(
    parcalar.map((p) => ({ id: p.id, section_title: p.sectionTitle, page_start: p.pageStart, page_end: p.pageStart, part_tag: p.partTag, is_risk: p.isRisk, content: p.content })),
    [],
  );
  // Fransızca yarıda bırakılmış iş örneği: ilk bölüm kontrol bekliyor, kalanlar çevrilmemiş.
  if (dil !== "fr" || !ogeler[0]) return ogeler;
  const ceviri = "EXEMPLE : la pression de service est de 60 bar.";
  ogeler[0] = {
    ...ogeler[0], durum: "review", ceviri: { baslik: "EXEMPLE : entretien du capteur de pression", metin: ceviri, neden: null, cozum: null },
    kusurlar: [{ kaynak: ogeler[0].kaynak.metin.slice(0, 160), ceviri, neden: "numbers that are not in the source line: 60" }],
  };
  return ogeler;
}
