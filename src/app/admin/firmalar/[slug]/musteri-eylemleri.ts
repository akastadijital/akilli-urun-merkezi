"use server";
// Sahip: A. Müşteri sayfası bağlantısı: oluştur (eskisini iptal eder) ya da kapat. Yetkiyi ayrıca denetler (proxy atlanırsa).
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { SITE_URL } from "@/app/(site)/site";
import { getServiceSupabase } from "@/lib/supabase";
import { musteriAdresi } from "@/modules/musteri/veri";
import { jetonUret } from "@/modules/onay/jeton";
import { adminYetkisi } from "../../yetki";

export type MusteriDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "kapandi" } | { adim: "hazir"; adres: string };

const hata = (neden: string): MusteriDurumu => ({ adim: "hata", neden });

export async function musteriBaglantisi(_onceki: MusteriDurumu, fd: FormData): Promise<MusteriDurumu> {
  if (adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) !== "izin") return hata("Yetkisiz.");
  const slug = fd.get("firma");
  if (typeof slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return hata("Geçersiz istek.");
  const sb = getServiceSupabase();
  if (!sb) return hata("Sunucu anahtarı yok; kaydedilemez.");
  if (fd.get("islem") === "kapat") {
    const f = await sb.from("companies").select("id").eq("slug", slug).maybeSingle<{ id: string }>();
    if (f.error || !f.data) return hata("Bağlantı kapatılamadı; hâlâ açık.");
    const r = await sb.from("customer_links").update({ revoked_at: new Date().toISOString() }).eq("company_id", f.data.id).is("revoked_at", null);
    if (r.error) return hata("Bağlantı kapatılamadı; hâlâ açık.");
    revalidatePath(`/admin/firmalar/${slug}`);
    return { adim: "kapandi" };
  }
  const { jeton, ozet } = jetonUret();
  const r = await sb.rpc("musteri_baglantisi_olustur", { firma: slug, jeton_ozeti: ozet });
  if (r.error) return hata("Bağlantı oluşturulamadı.");
  revalidatePath(`/admin/firmalar/${slug}`);
  return { adim: "hazir", adres: musteriAdresi(SITE_URL, jeton) };
}
