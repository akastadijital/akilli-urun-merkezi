"use server";
// Sahip: A. Firmanın bayileri ve satış bildirimi adresi. Yetkiyi ayrıca denetler (proxy atlanırsa).
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { sayfaDiliMi } from "@/lib/i18n";
import { getServiceSupabase } from "@/lib/supabase";
import { BAYI_KODU } from "@/modules/bayi/metin";
import { iletisimDenetle } from "@/modules/panel/iletisim";
import { adminYetkisi } from "../../yetki";

export type BayiDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; metin: string };

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const hata = (neden: string): BayiDurumu => ({ adim: "hata", neden });

async function firmaOku(fd: FormData) {
  if (adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) !== "izin") return "Yetkisiz.";
  const slug = fd.get("firma");
  if (typeof slug !== "string" || !SLUG.test(slug)) return "Geçersiz istek.";
  const sb = getServiceSupabase();
  if (!sb) return "Sunucu anahtarı yok; kaydedilemez.";
  const f = await sb.from("companies").select("id").eq("slug", slug).maybeSingle<{ id: string }>();
  if (f.error || !f.data) return f.error ? "Veritabanına ulaşılamadı." : "Firma bulunamadı.";
  return { slug, sb, id: f.data.id };
}

/** Yeni bayi ya da var olanın bilgisi (`kod` paylaşılan bağlantıdadır: sonradan değişmez). */
export async function bayiKaydet(_onceki: BayiDurumu, fd: FormData): Promise<BayiDurumu> {
  const o = await firmaOku(fd);
  if (typeof o === "string") return hata(o);
  const ad = String(fd.get("ad") ?? "").trim();
  const dil = fd.get("dil");
  if (!ad || ad.length > 120) return hata("Bayi adını yazın (en çok 120 karakter).");
  if (typeof dil !== "string" || !sayfaDiliMi(dil)) return hata("Dil geçersiz.");
  const i = iletisimDenetle({ whatsapp: fd.get("whatsapp"), eposta: fd.get("eposta"), yayindaUrunVar: false });
  if (!i.tamam) return hata(i.hatalar.whatsapp ?? i.hatalar.eposta!);
  if (!i.whatsapp && !i.eposta) return hata("En az bir iletişim kanalı gerekli: teklif isteği bayiye buradan gider.");
  const bilgi = { name: ad, whatsapp: i.whatsapp, email: i.eposta, locale: dil };
  const id = fd.get("id");
  if (typeof id === "string" && id) {
    const r = await o.sb.from("dealers").update({ ...bilgi, active: fd.get("acik") === "evet" }).eq("id", id).eq("company_id", o.id).select("id");
    if (r.error || r.data.length !== 1) return hata("Kaydedilemedi.");
  } else {
    const kod = String(fd.get("kod") ?? "").trim();
    if (!BAYI_KODU.test(kod)) return hata("Kod 2–40 karakter: küçük harf, rakam ve tire (ör. berlin-nord).");
    const r = await o.sb.from("dealers").insert({ ...bilgi, code: kod, company_id: o.id });
    if (r.error) return hata(r.error.code === "23505" ? "Bu kod bu firmada kullanılıyor." : "Kaydedilemedi.");
  }
  revalidatePath(`/admin/firmalar/${o.slug}`);
  return { adim: "tamam", metin: "Kaydedildi." };
}

/** Boş bırakılırsa üreticiye bildirim gitmez. */
export async function satisAdresiKaydet(_onceki: BayiDurumu, fd: FormData): Promise<BayiDurumu> {
  const o = await firmaOku(fd);
  if (typeof o === "string") return hata(o);
  const i = iletisimDenetle({ eposta: fd.get("eposta"), yayindaUrunVar: false });
  if (!i.tamam) return hata(i.hatalar.eposta!);
  const r = i.eposta
    ? await o.sb.from("lead_contacts").upsert({ company_id: o.id, email: i.eposta })
    : await o.sb.from("lead_contacts").delete().eq("company_id", o.id);
  if (r.error) return hata("Kaydedilemedi.");
  revalidatePath(`/admin/firmalar/${o.slug}`);
  return { adim: "tamam", metin: i.eposta ? "Kaydedildi." : "Üreticiye bildirim kapatıldı." };
}
