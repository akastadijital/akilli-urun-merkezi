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
const EN_COK = 500;
const bellek = new Map<string, { firma: string | null; bitis: number }>();

/** Alan adının firması (slug); yoksa null. Bir dakika bellekte: her sayfa isteği veritabanına gitmez. Hata fırlatmaz. */
export async function alanAdiFirmasi(alan: string, simdi = Date.now()): Promise<string | null> {
  const b = bellek.get(alan);
  if (b && b.bitis > simdi) return b.firma;
  const db = getSupabase();
  if (!db) return ORNEK[alan] ?? null;
  const { data, error } = await db.from("companies").select("slug").eq("custom_domain", alan).maybeSingle<{ slug: string }>();
  if (error) {
    // Veritabanı takıldıysa eldeki son bilgiyle sürer; yoksa sayfa normal adresteymiş gibi açılır.
    console.error("alan adı okunamadı:", error.message);
    return b?.firma ?? null;
  }
  if (bellek.size >= EN_COK) bellek.clear();
  bellek.set(alan, { firma: data?.slug ?? null, bitis: simdi + SURE_MS });
  return data?.slug ?? null;
}

/** Belgeye yazılacak kök: istek müşterinin alan adından geldiyse o adres. */
export async function musteriKoku(host: string | null): Promise<string | null> {
  const alan = yabanciAlan(host);
  return alan && (await alanAdiFirmasi(alan)) ? `https://${alan}` : null;
}
