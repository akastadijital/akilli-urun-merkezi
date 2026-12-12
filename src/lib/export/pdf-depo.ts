// Sahip: A. Kılavuz PDF'inin depodaki yeri. Sihirbazda yüklenen PDF yalnızca ÖZEL `kaynak` kovasında durur; onaydan
// önce açık bir adresi yoktur. `manuals.pdf_url` yine `yayin` kovasının açık adres biçimini taşır (eski kayıtlar ve
// paket doğrulayıcı bununla uyumlu), ama bu adres yalnızca kimliktir: dosya kısa ömürlü imzalı adresle verilir.
//  - Yayındaki onaylı kılavuz: /api/export?format=pdf
//  - Panel önizlemesi: /admin/kurulum/pdf (Basic Auth)
//  - Üretici onay bağlantısı: /onay/<jeton>/pdf (jeton)
import type { SupabaseClient } from "@supabase/supabase-js";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";

/** dosyaYukle'nin yol biçimi: <firma>/<12 hex>-<güvenli ad>. Başka yol okunmaz. */
export const PDF_YOLU = /^[a-z0-9][a-z0-9-]{0,79}\/[0-9a-f]{12}-[a-z0-9.-]+$/;

/** İmzalı adresin ömrü (saniye): tıklayıp indirmeye yeter, paylaşılırsa kısa sürede geçersizleşir. */
export const IMZA_SURESI = 300;

/** Açık `yayin` kovasının adres öneki (sonu `/`). */
export function yayinOneki(sb: SupabaseClient): string {
  return sb.storage.from("yayin").getPublicUrl("x").data.publicUrl.slice(0, -1);
}

/** Adres bizim kovamızın biçimindeyse kovadaki yol, değilse null (üreticinin kendi sitesindeki PDF gibi). */
export function kendiPdfYolu(adres: string | null | undefined, onek: string): string | null {
  if (!adres || !onek || !adres.startsWith(onek)) return null;
  let yol: string;
  try {
    yol = decodeURIComponent(adres.slice(onek.length));
  } catch {
    return null;
  }
  return PDF_YOLU.test(yol) ? yol : null;
}

/** Depo süre içinde cevap vermedi: geçici (rota 503 döner, "PDF yok" 404'ü değil). */
export class PdfGeciciHata extends Error {
  constructor() {
    super("Depo zaman aşımı");
    this.name = "PdfGeciciHata";
  }
}

/**
 * Özel `kaynak` kovasındaki dosya için kısa ömürlü imzalı adres; yoksa ya da hata olursa null.
 * Depo `zamanAsimiMs` içinde cevap vermezse PdfGeciciHata fırlatır (storage-js createSignedUrl sinyal almaz).
 */
export async function imzaliPdfAdresi(
  sb: SupabaseClient,
  yol: string,
  zamanAsimiMs = ACIK_OKUMA_ZAMAN_ASIMI_MS,
): Promise<string | null> {
  if (!PDF_YOLU.test(yol)) return null;
  let sure: ReturnType<typeof setTimeout> | undefined;
  const zamanAsimi = new Promise<"zaman-asimi">((coz) => {
    sure = setTimeout(() => coz("zaman-asimi"), zamanAsimiMs);
  });
  try {
    const r = await Promise.race([sb.storage.from("kaynak").createSignedUrl(yol, IMZA_SURESI), zamanAsimi]);
    if (r === "zaman-asimi") throw new PdfGeciciHata();
    return r.error || !r.data?.signedUrl ? null : r.data.signedUrl;
  } catch (e) {
    if (e instanceof PdfGeciciHata) throw e;
    return null;
  } finally {
    clearTimeout(sure);
  }
}

/** imzaliPdfAdresi'ni çağırıp geçici hatayı 503'e çevirir; adres yoksa `yok()`. */
export async function imzaliYonlendir(sb: SupabaseClient, yol: string, yok: () => Response): Promise<Response> {
  try {
    const imzali = await imzaliPdfAdresi(sb, yol);
    return imzali ? yonlendir(imzali) : yok();
  } catch (e) {
    if (!(e instanceof PdfGeciciHata)) throw e;
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" } });
  }
}

/** Önbelleğe alınmayan, Referer göndermeyen yönlendirme (imzalı adres tarayıcı geçmişi dışında bir yere yazılmasın). */
export function yonlendir(adres: string): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: adres, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
