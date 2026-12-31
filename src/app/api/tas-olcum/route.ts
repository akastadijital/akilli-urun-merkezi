// Sahip: A. Taş showroom'unun anonim sayımı (stone_events): sayfa açıldı, teklif özeti açıldı, WhatsApp / e-posta düğmesine
// dokunuldu. /api/track ile aynı kurallar: geçersiz istek 400, büyük gövde 413, sınır aşımı 429; IP yalnız bellekte sayaç
// anahtarıdır. Gövdede tanınmayan alan (ölçü, mesaj) okunmaz ve yazılmaz. Showroom kodunu almaz (yalitim.test.ts).
import { sinirliGovdeOku } from "@/lib/govde";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS, getServiceSupabase } from "@/lib/supabase";
import { AZAMI_GOVDE, istemciAnahtari, izinVar, olcumSinirlari } from "@/modules/olcum/hiz";

const FIRMA = /^[a-z0-9][a-z0-9-]{0,79}$/;
const PLAKA = /^[a-z0-9][a-z0-9-]{0,39}$/;
const OTURUM = /^[A-Za-z0-9-]{8,64}$/;
const uyar = (v: unknown, k: RegExp): v is string => typeof v === "string" && k.test(v);
const biri = (v: unknown, l: readonly string[]): v is string => typeof v === "string" && l.includes(v);
const sinirlar = olcumSinirlari();
const yanit = (status: number, ek?: HeadersInit) => new Response(null, { status, headers: ek });

export async function POST(istek: Request) {
  const govde = await sinirliGovdeOku(istek, AZAMI_GOVDE);
  if (govde.tur !== "tamam") return yanit(govde.tur === "buyuk" ? 413 : 400);
  let b: Record<string, unknown>;
  try {
    b = Object(JSON.parse(govde.metin));
  } catch {
    return yanit(400);
  }
  const { company, slab, event, locale, sessionId } = b;
  if (!uyar(company, FIRMA) || !uyar(slab, PLAKA) || !uyar(sessionId, OTURUM) || !biri(event, ["open", "summary", "whatsapp", "email"]) || !biri(locale, ["tr", "en", "ar"])) return yanit(400);
  if (!izinVar(sinirlar, istemciAnahtari(istek.headers), sessionId)) return yanit(429, { "retry-after": "600" });
  // Kurgusal örnek firma ölçülmez (ekran da göndermez).
  if (company === "ornek-tas") return yanit(204);
  try {
    const db = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
    if (db) {
      const p = await db
        .from("stone_slabs")
        .select("id, stone_companies!inner(slug)")
        .eq("code", slab)
        .eq("status", "published")
        .eq("stone_companies.slug", company)
        .eq("stone_companies.published", true)
        .maybeSingle<{ id: string }>();
      if (p.error) throw p.error;
      if (p.data) {
        const r = await db.from("stone_events").insert({ slab_id: p.data.id, event, locale, session_id: sessionId });
        if (r.error) throw r.error;
      }
    }
  } catch (e) {
    // Ölçüm hatası kullanıcıya yansımaz; tablo kurulmamış ortamda da sayfa çalışır.
    console.error("[tas-olcum]", (e as { message?: string }).message ?? e);
  }
  return yanit(204);
}
