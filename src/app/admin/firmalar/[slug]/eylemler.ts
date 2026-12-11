"use server";
// Panel "Firma ayrıntısı" eylemi: servis iletişim bilgisini güncelle. Yetkiyi ayrıca denetler (proxy atlanırsa).
// Firma adresi (slug) değişmez; yalnızca companies.service_whatsapp ve service_email yazılır.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getServiceSupabase } from "@/lib/supabase";
import { iletisimDenetle } from "@/modules/panel/iletisim";
import { adminYetkisi } from "../../yetki";

export type IletisimKayitDurumu =
  | { adim: "bos" }
  | { adim: "hata"; neden?: string; hatalar?: { whatsapp?: string; eposta?: string } }
  | { adim: "tamam"; whatsapp: string | null; eposta: string | null };

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

export async function iletisimKaydet(_onceki: IletisimKayitDurumu, fd: FormData): Promise<IletisimKayitDurumu> {
  const yetki = adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki !== "izin") return { adim: "hata", neden: "Yetkisiz." };
  const slug = fd.get("firma");
  if (typeof slug !== "string" || !SLUG.test(slug)) return { adim: "hata", neden: "Geçersiz istek." };
  const sb = getServiceSupabase();
  if (!sb) return { adim: "hata", neden: "Sunucu anahtarı yok; kaydedilemez." };

  const f = await sb.from("companies").select("id").eq("slug", slug).maybeSingle();
  if (f.error || !f.data) return { adim: "hata", neden: f.error ? "Kaydedilemedi." : "Firma bulunamadı." };
  const y = await sb
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("company_id", f.data.id as string)
    .eq("status", "published");
  if (y.error) return { adim: "hata", neden: "Kaydedilemedi." };

  const d = iletisimDenetle({ whatsapp: fd.get("whatsapp"), eposta: fd.get("eposta"), yayindaUrunVar: (y.count ?? 0) > 0 });
  if (!d.tamam) return { adim: "hata", hatalar: d.hatalar };

  const { error } = await sb
    .from("companies")
    .update({ service_whatsapp: d.whatsapp, service_email: d.eposta })
    .eq("id", f.data.id as string);
  if (error) {
    console.error("firma iletişim kaydı:", error.message);
    return { adim: "hata", neden: "Kaydedilemedi." };
  }
  revalidatePath(`/admin/firmalar/${slug}`);
  revalidatePath("/admin/uyum");
  revalidatePath(`/c/${slug}`);
  revalidatePath("/p/[slug]", "page");
  return { adim: "tamam", whatsapp: d.whatsapp, eposta: d.eposta };
}
