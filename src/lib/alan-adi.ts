// Sahip: A. Müşterinin kendi alan adı (qr.firma.com → companies.custom_domain). O adreste yalnızca o firmanın sayfaları açılır.
import { getSupabase } from "@/lib/supabase";

const BICIM = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const YEREL = /(?:^|\.)(?:localhost|local|internal|test|invalid)$/;
/** Proxy → sayfa: istek müşteri alan adından geldiyse firmanın adresi (slug). */
export const FIRMA_BASLIGI = "x-alan-adi-firmasi";

/** Yazılan metinden sade alan adı ("https://QR.Firma.com/" → "qr.firma.com"); geçersizse neden. Boş metin null (kaldır). */
export function alanAdiDenetle(ham: unknown, site: string | null): { tamam: true; alan: string | null } | { tamam: false; neden: string } {
  const alan = (typeof ham === "string" ? ham : "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!alan) return { tamam: true, alan: null };
  if (alan.length > 253 || !BICIM.test(alan) || YEREL.test(alan)) return { tamam: false, neden: "Alan adı biçimi geçersiz (ör. qr.firma.com)." };
  const bizim = site ? new URL(site).hostname : null;
  if (bizim && (alan === bizim || alan.endsWith(`.${bizim}`))) return { tamam: false, neden: "Bu adres sitenin kendi adresi; müşterinin alan adını yazın." };
  return { tamam: true, alan };
}

/** İstek adresindeki alan adı müşteriye ait olabilir mi: sitenin kendisi, yerel makine ve IP elenir (veritabanına sorulmaz). */
export function yabanciAlan(host: string | null, site: string | null = process.env.SITE_URL || null): string | null {
  const alan = (host ?? "").toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  if (!BICIM.test(alan) || YEREL.test(alan)) return null;
  const bizim = site ? new URL(site).hostname.toLowerCase() : null;
  return bizim && (alan === bizim || alan === `www.${bizim}`) ? null : alan;
}

const ORNEK: Record<string, string> = { "qr.ornek-makine.example": "ornek-makine" };
const SURE_MS = 60_000;
/** Listede olmayan adres sorulursa liste en erken bu kadar sonra yeniden okunur: yeni kaydedilen alan adı beklemesin. */
const YENI_MS = 10_000;
const SAYFA = 1000;
let liste: Map<string, string> | null = null;
let okundu = 0;
let suren: Promise<void> | null = null;

async function listeyiOku(db: NonNullable<ReturnType<typeof getSupabase>>, simdi: number): Promise<void> {
  const yeni = new Map<string, string>();
  for (let bas = 0; ; bas += SAYFA) {
    const { data, error } = await db.from("companies").select("slug, custom_domain").not("custom_domain", "is", null).order("slug").range(bas, bas + SAYFA - 1);
    if (error) {
      // Veritabanı takıldıysa eldeki son listeyle sürer; hiç liste yoksa sayfa normal adresteymiş gibi açılır.
      console.error("alan adları okunamadı:", error.message);
      if (liste) okundu = simdi;
      return;
    }
    for (const f of (data ?? []) as { slug: string; custom_domain: string }[]) yeni.set(f.custom_domain, f.slug);
    if ((data ?? []).length < SAYFA) break;
  }
  liste = yeni;
  okundu = simdi;
}

/**
 * Alan adının firması (slug); yoksa null. Hata fırlatmaz. Kayıtlı alan adlarının tamamı bir dakika bellekte durur:
 * uydurma adres yağmuru (/api/alan-adi herkese açık) veritabanına en çok 10 saniyede bir gider. İstek başına sınır
 * konmadı: Caddy sertifika sorusunu kendi adresinden sorar, sınır dolunca gerçek müşterinin sertifikası da alınamazdı.
 */
export async function alanAdiFirmasi(alan: string, simdi = Date.now()): Promise<string | null> {
  const db = getSupabase();
  if (!db) return ORNEK[alan] ?? null;
  const yas = simdi - okundu;
  if (!liste || yas >= SURE_MS || (!liste.has(alan) && yas >= YENI_MS)) await (suren ??= listeyiOku(db, simdi).finally(() => (suren = null)));
  return liste?.get(alan) ?? null;
}

/** Belgeye yazılacak kök: istek müşterinin alan adından geldiyse o adres. */
export async function musteriKoku(host: string | null): Promise<string | null> {
  const alan = yabanciAlan(host);
  return alan && (await alanAdiFirmasi(alan)) ? `https://${alan}` : null;
}
