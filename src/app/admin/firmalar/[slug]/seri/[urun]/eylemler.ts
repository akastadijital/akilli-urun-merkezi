"use server";
// Sahip: A. Seri numarası + teslim edilen kılavuz revizyonu kaydı. Yetkiyi ayrıca denetler (proxy atlanırsa).
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getServiceSupabase } from "@/lib/supabase";
import { bugunTr, gunEkle } from "@/lib/tarih";
import { seriListesi } from "@/modules/seri/seri";
import { MIGRATION, tabloYok } from "@/modules/seri/veri";
import { adminYetkisi } from "../../../../yetki";

export type SeriDurumu = { adim: "bos" } | { adim: "hata"; nedenler: string[] } | { adim: "tamam"; metin: string };

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hata = (...nedenler: string[]): SeriDurumu => ({ adim: "hata", nedenler });
const yazmaHatasi = (e: { code?: string; message: string }) => {
  console.error("teslim kaydı:", e.message);
  return hata(tabloYok(e) ? `Migration uygulanmamış: ${MIGRATION}` : "Kaydedilemedi.");
};

async function urunOku(fd: FormData) {
  if (adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) !== "izin") return "Yetkisiz.";
  const [firma, urun] = [fd.get("firma"), fd.get("urun")];
  if (typeof firma !== "string" || typeof urun !== "string" || !SLUG.test(firma) || !SLUG.test(urun)) return "Geçersiz istek.";
  const sb = getServiceSupabase();
  if (!sb) return "Sunucu anahtarı yok; kaydedilemez.";
  const u = await sb.from("products").select("id, companies!inner(slug)").eq("slug", urun).eq("companies.slug", firma).maybeSingle();
  if (u.error || !u.data) return u.error ? "Veritabanına ulaşılamadı." : "Ürün bulunamadı.";
  return { sb, id: u.data.id as string, yol: `/admin/firmalar/${firma}/seri/${urun}` };
}

/** Bir kılavuz revizyonunun verildiği makineler. Zaten kayıtlı makineye dokunulmaz (ilk tarihi kalır). */
export async function seriKaydet(_onceki: SeriDurumu, fd: FormData): Promise<SeriDurumu> {
  const o = await urunOku(fd);
  if (typeof o === "string") return hata(o);
  const kilavuz = String(fd.get("kilavuz") ?? "");
  if (!UUID.test(kilavuz)) return hata("Verilen kılavuzu seçin.");
  const tarih = String(fd.get("tarih") ?? "");
  let gecerli = false;
  try {
    gecerli = /^\d{4}-\d{2}-\d{2}$/.test(tarih) && gunEkle(tarih, 0) === tarih;
  } catch {
    // takvimde olmayan ay (2026-13-01)
  }
  if (!gecerli || tarih < "1990-01-01") return hata("Teslim tarihi geçersiz.");
  if (tarih > bugunTr()) return hata("Teslim tarihi ileri bir gün olamaz.");
  const musteri = String(fd.get("musteri") ?? "").replace(/\s+/g, " ").trim();
  if (musteri.length > 120) return hata("Müşteri adı en çok 120 karakter.");
  const l = seriListesi(String(fd.get("seriler") ?? ""), musteri || null);
  if (l.hatalar.length) return hata(...l.hatalar);
  if (l.satirlar.length === 0) return hata("En az bir seri numarası yazın.");
  const k = await o.sb.from("manuals").select("id").eq("id", kilavuz).eq("product_id", o.id).in("status", ["published", "superseded"]).maybeSingle();
  if (k.error) return hata("Veritabanına ulaşılamadı.");
  if (!k.data) return hata("Bu kılavuz bu ürünün yayınlanmış kılavuzu değil.");
  const r = await o.sb
    .from("deliveries")
    .upsert(
      l.satirlar.map((s) => ({ manual_id: kilavuz, serial: s.seri, customer: s.musteri, delivered_on: tarih })),
      { onConflict: "manual_id,serial_key", ignoreDuplicates: true },
    )
    .select("id");
  if (r.error) return yazmaHatasi(r.error);
  revalidatePath(o.yol);
  const vardi = l.satirlar.length - r.data.length;
  return {
    adim: "tamam",
    metin: [
      `${r.data.length} makine kaydedildi.`,
      vardi ? `${vardi} makinede bu revizyon zaten kayıtlıydı; değiştirilmedi.` : "",
      l.tekrar ? `Listede ${l.tekrar} tekrar vardı; bir kez yazıldı.` : "",
    ]
      .filter(Boolean)
      .join(" "),
  };
}

/** Yanlış girilen kayıt silinir; silme değişiklik kaydında seri numarasıyla kalır. */
export async function seriSil(_onceki: SeriDurumu, fd: FormData): Promise<SeriDurumu> {
  const o = await urunOku(fd);
  if (typeof o === "string") return hata(o);
  const id = String(fd.get("id") ?? "");
  if (!UUID.test(id)) return hata("Geçersiz istek.");
  const d = await o.sb.from("deliveries").select("id, manuals!inner(product_id)").eq("id", id).eq("manuals.product_id", o.id).maybeSingle();
  if (d.error) return yazmaHatasi(d.error);
  if (!d.data) return hata("Kayıt bulunamadı.");
  const r = await o.sb.from("deliveries").delete().eq("id", id);
  if (r.error) return yazmaHatasi(r.error);
  revalidatePath(o.yol);
  return { adim: "tamam", metin: "Silindi." };
}
