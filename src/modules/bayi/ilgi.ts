// Sahip: A. Potansiyel müşteri kaydı ve bildirimi (sunucu): AR'da yerleştirme ve teklif isteği. Kişisel veri yok (oturum, ürün, dil, ülke).
// E-posta yalnızca EPOSTA_API_KEY (Resend) ve EPOSTA_GONDEREN tanımlıysa gider; yoksa ilgi yine kaydedilir, panelde görünür.
import type { TrackEvent } from "@/lib/contracts";
import { esc } from "@/lib/export/html";
import { getServiceSupabase } from "@/lib/supabase";
import type { SayfaDili } from "@/lib/types";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import { ilgiBildirimi, type IlgiTuru } from "./metin";

/** Aynı alıcıya 24 saatte en çok bu kadar bildirim (kötüye kullanım ve gürültü sınırı). */
export const GUNLUK_BILDIRIM = 20;
const GONDERIM_MS = 5000;

const TUR: Partial<Record<TrackEvent["event"], IlgiTuru>> = { view_ar: "ar", quote_click: "teklif" };

interface UrunSatiri {
  id: string;
  name: string;
  model: string;
  company_id: string;
  companies: { name: string; lead_contacts: { email: string } | null } | null;
}

async function epostaGonder(alici: string, m: { konu: string; metin: string }, anahtar: string): Promise<boolean> {
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.EPOSTA_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": anahtar },
      // Konu tek satır: ürün adından satır sonu başlığa geçmesin.
      body: JSON.stringify({ from: process.env.EPOSTA_GONDEREN, to: [alici], subject: m.konu.replace(/\s+/g, " ").slice(0, 200), text: m.metin, html: `<p dir="auto" style="white-space:pre-line">${esc(m.metin)}</p>` }),
      signal: AbortSignal.timeout(GONDERIM_MS),
    });
    if (!r.ok) console.error("[ilgi] e-posta reddedildi:", r.status);
    return r.ok;
  } catch (e) {
    console.error("[ilgi] e-posta gönderilemedi:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** İlgi olayıysa kaydeder ve gerekirse bildirir. İlgi olmayan olayda hiçbir şey yapmaz. */
export async function ilgiIsle(e: TrackEvent, ulke: string | null): Promise<"yok" | "kaydedildi" | "bildirildi" | "gonderilemedi"> {
  const tur = TUR[e.event];
  const db = tur && getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!tur || !db) return "yok";
  const { data: u, error } = await db
    .from("products")
    .select("id, name, model, company_id, companies(name, lead_contacts(email))")
    .eq("slug", e.productSlug)
    .eq("status", "published")
    .maybeSingle<UrunSatiri>();
  if (error) throw new Error(`ilgi: ürün okunamadı: ${error.message}`);
  if (!u) return "yok";
  const bayi = e.dealer
    ? (await db.from("dealers").select("id, name, email, locale").eq("company_id", u.company_id).eq("code", e.dealer).eq("active", true).maybeSingle<{ id: string; name: string; email: string | null; locale: SayfaDili }>()).data
    : null;
  const alicilar = [
    ...(bayi?.email ? [{ adres: bayi.email, dil: bayi.locale }] : []),
    ...(u.companies?.lead_contacts ? [{ adres: u.companies.lead_contacts.email, dil: "tr" as const }] : []),
  ];
  const acik = Boolean(process.env.EPOSTA_API_KEY && process.env.EPOSTA_GONDEREN) && alicilar.length > 0;
  const k = await db.rpc("ilgi_kaydet", { p_urun: u.id, p_oturum: e.sessionId, p_bayi: bayi?.id ?? null, p_tur: tur, p_ulke: ulke, p_dil: e.locale, p_sinir: acik ? GUNLUK_BILDIRIM : 0 });
  if (k.error) throw new Error(`ilgi kaydedilemedi: ${k.error.message}`);
  if (k.data === null) return "kaydedildi";
  const bilgi = { tur, urun: `${u.name} ${u.model}`, firma: u.companies?.name ?? "", bayi: bayi?.name ?? null, ulke, dil: e.locale };
  const sonuc = await Promise.all(alicilar.map((a, i) => epostaGonder(a.adres, ilgiBildirimi(bilgi, a.dil), `ilgi-${k.data}-${tur}-${i}`)));
  if (sonuc.some(Boolean)) return "bildirildi";
  // Hiçbiri gitmedi: panelde "bildirilmedi" görünsün.
  await db.from("leads").update({ notified_at: null }).eq("id", k.data);
  return "gonderilemedi";
}
