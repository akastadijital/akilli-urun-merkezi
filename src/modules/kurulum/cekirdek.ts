// Sahip: B. Sihirbazın çekirdekle konuştuğu yer (servis rolü, yalnızca sunucu): firma okuma, A'nın
// kilavuz_aktar / kilavuz_yayinla fonksiyonları (docs/sozlesmeler.md bölüm 4), taslak kılavuz içeriği.
import type { Paket } from "@/lib/manual/paket";
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";
import type { FirmaGuncellemesi } from "./akis";
import { tumunuOku } from "./oku";

const ANAHTAR_YOK = "Sunucu anahtarı yok";
const ULASILAMADI = "Veritabanına ulaşılamadı";
const FONKSIYON_YOK = "Kılavuz fonksiyonları veritabanında yok: kilavuz_fonksiyonlari migration'ı uygulanmamış.";

export interface CekirdekFirma {
  slug: string;
  ad: string;
  logo: string | null;
}

/** Çekirdekte bu adresle firma: varsa veri, yoksa null; anahtar yok ya da okunamadıysa "yok". */
export async function cekirdekFirma(slug: string): Promise<Bolum<CekirdekFirma | null>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: ANAHTAR_YOK };
  try {
    const r = await sb.from("companies").select("slug, name, logo_url").eq("slug", slug).maybeSingle();
    if (r.error) throw r.error;
    if (!r.data) return { durum: "tamam", veri: null };
    const c = r.data as { slug: string; name: string; logo_url: string | null };
    return { durum: "tamam", veri: { slug: c.slug, ad: c.name, logo: c.logo_url ?? null } };
  } catch {
    return { durum: "yok", neden: ULASILAMADI };
  }
}

/** Çekirdekteki ürünün kimliği (bu firmanınsa); yoksa null. Yeni kılavuz sürümü bununla başlar. */
export async function cekirdekUrun(firmaSlug: string, urunSlug: string): Promise<Bolum<{ slug: string; ad: string; model: string; seri?: string; yayinda: boolean } | null>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: ANAHTAR_YOK };
  try {
    const r = await sb
      .from("products")
      .select("slug, name, model, serial_range, status, companies!inner(slug)")
      .eq("slug", urunSlug)
      .eq("companies.slug", firmaSlug)
      .maybeSingle<{ slug: string; name: string; model: string | null; serial_range: string | null; status: string }>();
    if (r.error) throw r.error;
    const u = r.data;
    return { durum: "tamam", veri: u && { slug: u.slug, ad: u.name, model: u.model ?? "", ...(u.serial_range ? { seri: u.serial_range } : {}), yayinda: u.status === "published" } };
  } catch {
    return { durum: "yok", neden: ULASILAMADI };
  }
}

/** Çekirdekte bu adresle ürün varsa firmasının adresi, yoksa null; anahtar yok ya da okunamadıysa "yok". */
export async function cekirdekUrunFirmasi(urunSlug: string): Promise<Bolum<string | null>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: ANAHTAR_YOK };
  try {
    const u = await sb.from("products").select("company_id").eq("slug", urunSlug).maybeSingle();
    if (u.error) throw u.error;
    if (!u.data) return { durum: "tamam", veri: null };
    const c = await sb
      .from("companies")
      .select("slug")
      .eq("id", (u.data as { company_id: string }).company_id)
      .maybeSingle();
    if (c.error || !c.data) throw c.error ?? new Error("firma yok");
    return { durum: "tamam", veri: (c.data as { slug: string }).slug };
  } catch {
    return { durum: "yok", neden: ULASILAMADI };
  }
}

/**
 * Çekirdekteki (kilitli) firmanın logo/servis kanallarını günceller (1. adımda değişince taslakla ayrışmasın).
 * Yalnızca verilen alanlar yazılır.
 */
export async function firmaGuncelle(
  slug: string,
  alanlar: FirmaGuncellemesi,
): Promise<{ tamam: true } | { tamam: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  try {
    const r = await sb.from("companies").update(alanlar).eq("slug", slug).select("slug");
    if (r.error) throw r.error;
    if ((r.data ?? []).length === 0) return { tamam: false, neden: "Firma veritabanında bulunamadı; sayfayı yenileyin." };
    return { tamam: true };
  } catch {
    return { tamam: false, neden: ULASILAMADI };
  }
}

/** Çekirdekteki ürünün fotoğrafı; ürün bu firmanın olmalı. */
export async function urunFotografiYaz(firmaSlug: string, urunSlug: string, adres: string): Promise<{ tamam: true } | { tamam: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  try {
    const f = await sb.from("companies").select("id").eq("slug", firmaSlug).maybeSingle();
    if (f.error) throw f.error;
    const r = await sb.from("products").update({ image_url: adres }).eq("slug", urunSlug).eq("company_id", f.data?.id ?? "").select("slug");
    if (r.error) throw r.error;
    return (r.data ?? []).length > 0 ? { tamam: true } : { tamam: false, neden: "Ürün veritabanında bulunamadı." };
  } catch {
    return { tamam: false, neden: ULASILAMADI };
  }
}

/** Sunucu anahtarı tanımlı mı (yazma ekranları anahtarsız kapalı gösterilir). */
export const servisVar = (): boolean => getServiceSupabase() !== null;

/** kilavuz_aktar'ın ek'i: yalnızca verilen anahtarlar çekirdekte güncellenir. */
export interface AktarimEki {
  logo_url?: string;
  image_url?: string;
  pdf_url?: string;
  service_whatsapp?: string;
  service_email?: string;
}

type RpcHata = { code?: string; message?: string } | null;

/** PostgREST hatasını Türkçe nedene çevirir: fonksiyon yok / raise exception metni / genel. */
function rpcNedeni(e: RpcHata): string {
  if (e?.code === "PGRST202") return FONKSIYON_YOK;
  // P0001 = plpgsql raise exception: fonksiyonun kendi Türkçe metni (ör. yayınlanmış revizyon).
  if (e?.code === "P0001" && e.message) return e.message;
  return ULASILAMADI;
}

/** Paketi TASLAK olarak aktarır (aynı revizyonun taslağı varsa içeriği yenilenir; yayınlanmışsa hata). */
export async function kilavuzAktar(
  p: Paket,
  ek: AktarimEki,
): Promise<{ tamam: true; parca: number; hataKodu: number } | { tamam: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  try {
    const r = await sb.rpc("kilavuz_aktar", { paket: p, ek });
    if (r.error) return { tamam: false, neden: rpcNedeni(r.error) };
    const d = r.data as { parca: number; hata_kodu: number };
    return { tamam: true, parca: d.parca, hataKodu: d.hata_kodu };
  } catch {
    return { tamam: false, neden: ULASILAMADI };
  }
}

/** Taslak kılavuzu üretici onayıyla yayınlar (approvals kaydı fonksiyonun içinde). */
export async function kilavuzYayinla(g: {
  urun: string;
  dil: string;
  revizyon: string;
  onaylayan: string;
  not?: string;
}): Promise<{ tamam: true } | { tamam: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  try {
    const r = await sb.rpc("kilavuz_yayinla", {
      urun: g.urun,
      dil: g.dil,
      revizyon: g.revizyon,
      onaylayan: g.onaylayan,
      not_: g.not ?? null,
    });
    if (r.error) return { tamam: false, neden: rpcNedeni(r.error) };
    return { tamam: true };
  } catch {
    return { tamam: false, neden: ULASILAMADI };
  }
}

/** Kılavuzun açık onay bağlantısını kapatır: vazgeçilen sürümü üretici sonradan onaylayıp yayına alamasın. */
export async function onayBaglantisiKapat(firmaSlug: string, urunSlug: string, dil: string, revizyon: string): Promise<boolean> {
  const sb = getServiceSupabase();
  if (!sb) return false;
  try {
    const k = await kilavuzBul(sb, firmaSlug, urunSlug, dil, revizyon);
    if (!k) return true;
    const r = await sb.from("approval_requests").update({ status: "revoked" }).eq("manual_id", k.id).eq("status", "open");
    return !r.error;
  } catch {
    return false;
  }
}

export type KilavuzDurumu = "draft" | "published" | "superseded";
type Sb = NonNullable<ReturnType<typeof getServiceSupabase>>;

/** Firmanın (company_id ile daraltılmış) ürününün dil+revizyondaki kılavuzu; yoksa null. Hata fırlatır. */
async function kilavuzBul(
  sb: Sb,
  firmaSlug: string,
  urunSlug: string,
  dil: string,
  revizyon: string,
): Promise<{ id: string; durum: KilavuzDurumu } | null> {
  const firma = await sb.from("companies").select("id").eq("slug", firmaSlug).maybeSingle();
  if (firma.error) throw firma.error;
  if (!firma.data) return null;
  const urun = await sb
    .from("products")
    .select("id")
    .eq("slug", urunSlug)
    .eq("company_id", (firma.data as { id: string }).id)
    .maybeSingle();
  if (urun.error) throw urun.error;
  if (!urun.data) return null;
  const k = await sb
    .from("manuals")
    .select("id, status")
    .eq("product_id", (urun.data as { id: string }).id)
    .eq("locale", dil)
    .eq("revision", revizyon)
    .maybeSingle();
  if (k.error) throw k.error;
  if (!k.data) return null;
  const d = k.data as { id: string; status: KilavuzDurumu };
  return { id: d.id, durum: d.status };
}

/** Kılavuzun çekirdekteki durumu (yayın adımının yeniden denenebilmesi için); kılavuz yoksa null. */
export async function kilavuzDurumu(
  firmaSlug: string,
  urunSlug: string,
  dil: string,
  revizyon: string,
): Promise<Bolum<KilavuzDurumu | null>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: ANAHTAR_YOK };
  try {
    const k = await kilavuzBul(sb, firmaSlug, urunSlug, dil, revizyon);
    return { durum: "tamam", veri: k?.durum ?? null };
  } catch {
    return { durum: "yok", neden: ULASILAMADI };
  }
}

export interface TaslakIcerik {
  /** sayfa: "3" ya da "3–4" */
  parcalar: {
    /** manual_chunks.id (5. adımda uyarı eklemek için) */
    id?: string;
    baslik: string;
    sayfa: string;
    risk: boolean;
    metin: string;
    sayfaBaslangic?: number;
    sayfaBitis?: number;
    parcaEtiketi?: string | null;
  }[];
  hataKodlari: { kod: string; anlam: string; sayfa: number; cozumAdimlari?: string | null }[];
}

/**
 * Firmanın ürününün bu dil+revizyondaki kılavuzunun parçaları ve hata kodları, sayfa sırasıyla.
 * Durumdan bağımsız okunur (taslak, yayında, eskimiş): 5–6. adımlar aktarılan taslağı gösterir, yayından sonra
 * da aynı revizyonun içeriği görülebilsin. Firma adresiyle de daraltılır (başka firmanın ürünü okunmaz).
 */
export async function taslakIcerik(
  firmaSlug: string,
  urunSlug: string,
  dil: string,
  revizyon: string,
): Promise<Bolum<TaslakIcerik>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: ANAHTAR_YOK };
  const BULUNAMADI = "Kılavuz veritabanında bulunamadı; 4. adımda paketi aktarın.";
  type P = { id: string; section_title: string; page_start: number; page_end: number; is_risk: boolean; content: string; part_tag: string | null };
  type K = { code: string; meaning: string; page: number; solution_steps: string | null };
  try {
    const kilavuz = await kilavuzBul(sb, firmaSlug, urunSlug, dil, revizyon);
    if (!kilavuz) return { durum: "yok", neden: BULUNAMADI };
    const id = kilavuz.id;
    // 1000 satır sınırı: sayfa sayfa; aynı sayfadaki satırlar id ile kararlı sıralanır.
    const [parcalar, kodlar] = await Promise.all([
      tumunuOku<P>((bas, son) =>
        sb
          .from("manual_chunks")
          .select("id, section_title, page_start, page_end, is_risk, content, part_tag")
          .eq("manual_id", id)
          .order("page_start")
          .order("id")
          .range(bas, son),
      ),
      tumunuOku<K>((bas, son) =>
        sb.from("error_codes").select("code, meaning, page, solution_steps").eq("manual_id", id).order("page").order("code").order("id").range(bas, son),
      ),
    ]);
    return {
      durum: "tamam",
      veri: {
        parcalar: parcalar.map((p) => ({
          id: p.id,
          baslik: p.section_title,
          sayfa: p.page_end > p.page_start ? `${p.page_start}–${p.page_end}` : String(p.page_start),
          risk: p.is_risk,
          metin: p.content,
          sayfaBaslangic: p.page_start,
          sayfaBitis: p.page_end,
          parcaEtiketi: p.part_tag,
        })),
        hataKodlari: kodlar.map((k) => ({ kod: k.code, anlam: k.meaning, sayfa: k.page, cozumAdimlari: k.solution_steps })),
      },
    };
  } catch {
    return { durum: "yok", neden: ULASILAMADI };
  }
}

/**
 * 5. adım: taslak kılavuzun bir parçasına eklenmiş uyarıyı yazar (metin + riskli işareti). Yalnızca TASLAK kılavuzda
 * ve yalnızca o kılavuzun parçasında; yayındaki kılavuz içerik kilidiyle zaten korunur (DB tetikleyicisi).
 * yeniMetin çağıran tarafından eski metinden üretilir (eksik-uyari.uyariSatiriEkle); eskiMetin değişmişse yazılmaz.
 */
export async function parcaUyariYaz(g: {
  firmaSlug: string;
  urunSlug: string;
  dil: string;
  revizyon: string;
  parcaId: string;
  yeniMetin: (eski: string) => string;
}): Promise<{ tamam: true } | { tamam: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: ANAHTAR_YOK };
  try {
    const k = await kilavuzBul(sb, g.firmaSlug, g.urunSlug, g.dil, g.revizyon);
    if (!k) return { tamam: false, neden: "Kılavuz veritabanında bulunamadı; 4. adımda paketi aktarın." };
    if (k.durum !== "draft") return { tamam: false, neden: "Kılavuz yayında; uyarı yalnızca taslak kılavuza eklenir (yeni revizyon aktarın)." };
    const p = await sb.from("manual_chunks").select("content").eq("id", g.parcaId).eq("manual_id", k.id).maybeSingle();
    if (p.error) throw p.error;
    if (!p.data) return { tamam: false, neden: "Bölüm bulunamadı; sayfayı yenileyin." };
    const eski = (p.data as { content: string }).content;
    const yeni = g.yeniMetin(eski);
    if (yeni === eski) return { tamam: true };
    const r = await sb
      .from("manual_chunks")
      .update({ content: yeni, is_risk: true })
      .eq("id", g.parcaId)
      .eq("manual_id", k.id)
      .eq("content", eski)
      .select("id");
    if (r.error) throw r.error;
    if ((r.data ?? []).length !== 1) return { tamam: false, neden: "Bölüm bu arada değişti; sayfayı yenileyin." };
    return { tamam: true };
  } catch {
    return { tamam: false, neden: ULASILAMADI };
  }
}
