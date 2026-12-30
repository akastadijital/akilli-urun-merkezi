"use server";
// Sahip: A. Firmaya teslim kaydı: paket indikten sonra yazılır; yanlış kayıt silinir. Yetkiyi ayrıca denetler (proxy atlanırsa).
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getServiceSupabase } from "@/lib/supabase";
import { teslimIcerigi } from "@/modules/isler/liste";
import { isVerisi } from "@/modules/isler/veri";
import { adminYetkisi } from "../../yetki";

export type TeslimSonucu = { tamam: true } | { tamam: false; neden: string };
const red = (neden: string): TeslimSonucu => ({ tamam: false, neden });
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const yetkili = async () => adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) === "izin";
const yenile = (firma: string) => {
  revalidatePath(`/admin/firmalar/${firma}`);
  revalidatePath("/admin/isler");
};

export async function teslimKaydet(firma: string): Promise<TeslimSonucu> {
  if (!(await yetkili())) return red("Yetkisiz.");
  if (typeof firma !== "string" || !SLUG.test(firma)) return red("Geçersiz istek.");
  const sb = getServiceSupabase();
  if (!sb) return red("Sunucu anahtarı yok; kaydedilemez.");
  const [f, v] = await Promise.all([sb.from("companies").select("id").eq("slug", firma).maybeSingle<{ id: string }>(), isVerisi()]);
  if (f.error || v.durum === "yok") return red("Veritabanına ulaşılamadı.");
  const icerik = teslimIcerigi(v.veri.firmalar.find((x) => x.slug === firma)?.urunler ?? []);
  if (!f.data || icerik.length === 0) return red("Bu firmanın yayında ürünü yok.");
  const r = await sb.from("handovers").insert({ company_id: f.data.id, contents: icerik });
  if (r.error) return red("Teslim kaydedilemedi.");
  yenile(firma);
  return { tamam: true };
}

export async function teslimGeriAl(firma: string, id: string): Promise<TeslimSonucu> {
  if (!(await yetkili())) return red("Yetkisiz.");
  if (typeof firma !== "string" || !SLUG.test(firma) || typeof id !== "string" || !UUID.test(id)) return red("Geçersiz istek.");
  const sb = getServiceSupabase();
  if (!sb) return red("Sunucu anahtarı yok; kaydedilemez.");
  const f = await sb.from("companies").select("id").eq("slug", firma).maybeSingle<{ id: string }>();
  if (f.error || !f.data) return red("Kayıt silinemedi.");
  const r = await sb.from("handovers").delete().eq("id", id).eq("company_id", f.data.id).select("id");
  if (r.error || r.data.length === 0) return red("Kayıt silinemedi.");
  yenile(firma);
  return { tamam: true };
}
