"use server";
// Sahip: A. Firmanın kendi alan adı (qr.firma.com): kaydet, denetle. Yetkiyi ayrıca denetler (proxy atlanırsa).
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { SITE_URL } from "@/app/(site)/site";
import { alanAdiDenetle } from "@/lib/alan-adi";
import { getServiceSupabase } from "@/lib/supabase";
import { adminYetkisi } from "../../yetki";

export type AlanAdiDurumu = { adim: "bos" } | { adim: "hata"; neden: string; onayGerek?: boolean } | { adim: "tamam"; metin: string };

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const DENETIM_MS = 8000;

async function firmaOku(fd: FormData) {
  if (adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) !== "izin") return { neden: "Yetkisiz." };
  const slug = fd.get("firma");
  if (typeof slug !== "string" || !SLUG.test(slug)) return { neden: "Geçersiz istek." };
  const sb = getServiceSupabase();
  if (!sb) return { neden: "Sunucu anahtarı yok; kaydedilemez." };
  const f = await sb.from("companies").select("id, custom_domain, domain_verified_at").eq("slug", slug).maybeSingle<{ id: string; custom_domain: string | null; domain_verified_at: string | null }>();
  if (f.error || !f.data) return { neden: f.error ? "Veritabanına ulaşılamadı." : "Firma bulunamadı." };
  return { slug, sb, firma: f.data };
}

export async function alanAdiKaydet(_onceki: AlanAdiDurumu, fd: FormData): Promise<AlanAdiDurumu> {
  const o = await firmaOku(fd);
  if (!o.sb) return { adim: "hata", neden: o.neden };
  const d = alanAdiDenetle(fd.get("alan"), SITE_URL);
  if (!d.tamam) return { adim: "hata", neden: d.neden };
  if (d.alan === o.firma.custom_domain) return { adim: "tamam", metin: "Değişiklik yok." };
  // Doğrulanmış adres basılı etiketlerde olabilir: değişirse o etiketler açılmaz.
  if (o.firma.custom_domain && o.firma.domain_verified_at && fd.get("degistir") !== "evet")
    return { adim: "hata", onayGerek: true, neden: `${o.firma.custom_domain} adresiyle basılmış QR etiketleri artık açılmaz. Yine de değiştirmek için kutuyu işaretleyin.` };
  const r = await o.sb.from("companies").update({ custom_domain: d.alan }).eq("id", o.firma.id);
  if (r.error) return { adim: "hata", neden: r.error.code === "23505" ? "Bu alan adı başka bir firmada kayıtlı." : "Kaydedilemedi." };
  revalidatePath(`/admin/firmalar/${o.slug}`);
  return { adim: "tamam", metin: d.alan ? "Kaydedildi. DNS kaydından sonra bağlantıyı denetleyin." : "Alan adı kaldırıldı." };
}

/** Adres gerçekten bu sunucuya geliyor mu (DNS + sertifika). Geliyorsa QR etiketleri bu adresi taşımaya başlar. */
export async function alanAdiDogrula(_onceki: AlanAdiDurumu, fd: FormData): Promise<AlanAdiDurumu> {
  const o = await firmaOku(fd);
  if (!o.sb) return { adim: "hata", neden: o.neden };
  const alan = o.firma.custom_domain;
  if (!alan) return { adim: "hata", neden: "Önce alan adını kaydedin." };
  let firma: unknown;
  try {
    const r = await fetch(`https://${alan}/api/alan-adi`, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(DENETIM_MS) });
    firma = ((await r.json()) as { firma?: unknown }).firma;
  } catch {
    return { adim: "hata", neden: `https://${alan} henüz bu sunucuya gelmiyor. DNS kaydı ve sertifika birkaç saat sürebilir.` };
  }
  if (firma !== o.slug) return { adim: "hata", neden: `https://${alan} bu firmayı açmıyor. Kaydı bir dakika önce değiştirdiyseniz yeniden deneyin.` };
  const y = await o.sb.from("companies").update({ domain_verified_at: new Date().toISOString() }).eq("id", o.firma.id).eq("custom_domain", alan);
  if (y.error) return { adim: "hata", neden: "Kaydedilemedi." };
  revalidatePath(`/admin/firmalar/${o.slug}`);
  return { adim: "tamam", metin: "Bağlantı çalışıyor. Yeni QR etiketleri bu adresi taşır." };
}
