"use server";
// Sahip: A. Taş showroom'u: firma ve plaka kaydı. Yetkiyi ayrıca denetler (proxy atlanırsa).
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceSupabase } from "@/lib/supabase";
import { bugunTr } from "@/lib/tarih";
import { icerikDenetle, SINIRLAR } from "@/modules/kurulum/dosya";
import { iletisimDenetle } from "@/modules/panel/iletisim";
import { PANEL_SUTUNLARI, type PanelSatiri } from "@/modules/tas/depo";
import { adresYap, firmaFormu, plakaFormu } from "@/modules/tas/form";
import { adminYetkisi } from "../yetki";
import type { TasDurumu } from "./durum";
import { dogrulamaOku, KANIT_KURULU_DEGIL, kanitGereken, kanitOku, kisaKaynak, type KanitSecimi } from "./kanit";

const hata = (neden: string): TasDurumu => ({ adim: "hata", neden });
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const KOD = /^[a-z0-9][a-z0-9-]{0,39}$/;
const metin = (fd: FormData, ad: string) => String(fd.get(ad) ?? "").trim();

async function baglan(): Promise<SupabaseClient | string> {
  if (adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) !== "izin") return "Yetkisiz.";
  return getServiceSupabase() ?? "Sunucu anahtarı yok; kaydedilemez.";
}

export async function tasFirmaKaydet(_o: TasDurumu, fd: FormData): Promise<TasDurumu> {
  const sb = await baglan();
  if (typeof sb === "string") return hata(sb);
  const i = iletisimDenetle({ whatsapp: fd.get("whatsapp"), eposta: fd.get("eposta"), yayindaUrunVar: false });
  if (!i.tamam) return hata(i.hatalar.whatsapp ?? i.hatalar.eposta!);
  const f = firmaFormu(fd, i);
  if (!f.tamam) return hata(f.neden);
  const slug = metin(fd, "firma");
  if (slug) {
    if (!SLUG.test(slug)) return hata("Geçersiz istek.");
    const r = await sb.from("stone_companies").update(f.deger).eq("slug", slug).select("id");
    if (r.error?.hint === "para") return hata("Fiyatlı plaka yayında ya da arşivdeyken para birimi değişmez: aynı sayı başka para biriminde yanlış fiyat olur. Önce bu plakaların fiyatını boşaltın.");
    if (r.error || r.data.length !== 1) return hata("Kaydedilemedi.");
    revalidatePath(`/admin/tas/${slug}`);
    return { adim: "tamam", metin: "Kaydedildi." };
  }
  const yeni = adresYap(metin(fd, "adres") || f.deger.name);
  if (!SLUG.test(yeni) || yeni === "ornek-tas") return hata("Adres küçük harf, rakam ve tireden oluşmalı (ör. ege-mermer).");
  const r = await sb.from("stone_companies").insert({ ...f.deger, slug: yeni, published: false });
  if (r.error) return hata(r.error.code === "23505" ? "Bu adres kullanılıyor; başka bir adres yazın." : "Kaydedilemedi.");
  redirect(`/admin/tas/${yeni}`);
}

/** Yeniden kodlanır: fotoğrafın çekim yeri gibi gizli bilgileri silinir, boyutu sınırlanır. */
async function fotoYukle(sb: SupabaseClient, firma: string, kod: string, d: File): Promise<{ photo_url: string; photo_small_url: string } | string> {
  if (d.size > SINIRLAR.gorsel.bayt) return "Fotoğraf en çok 5 MB olabilir.";
  if (!["image/jpeg", "image/png", "image/webp"].includes(d.type)) return "Fotoğraf JPG, PNG ya da WebP olmalı.";
  const ham = new Uint8Array(await d.arrayBuffer());
  const kotu = icerikDenetle(ham, d.type);
  if (kotu) return kotu;
  try {
    const kaynak = sharp(ham, { limitInputPixels: 40_000_000 }).rotate();
    const [buyuk, kucuk] = await Promise.all([
      kaynak.clone().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(),
      kaynak.clone().resize({ width: 720, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer(),
    ]);
    const kova = sb.storage.from("yayin");
    const adres = async (b: Buffer, ek: string) => {
      const yol = `${firma}/${randomBytes(6).toString("hex")}-${kod}${ek}.webp`;
      // Kopya şart: sharp'ın WASM sürümü paylaşımlı bellek döndürür, fetch onu metne çevirip görseli bozar.
      const r = await kova.upload(yol, Uint8Array.from(b), { contentType: "image/webp", upsert: false, cacheControl: "31536000" });
      if (r.error) throw r.error;
      return kova.getPublicUrl(yol).data.publicUrl;
    };
    const [photo_url, photo_small_url] = await Promise.all([adres(buyuk, ""), adres(kucuk, "-kucuk")]);
    return { photo_url, photo_small_url };
  } catch {
    return "Fotoğraf yüklenemedi.";
  }
}

const yazmaHatasi = (e: { code?: string; message: string; hint?: string | null } | null): string =>
  // Fonksiyon yoksa kural atlanmaz, kayıt durur.
  ["PGRST202", "42883"].includes(e?.code ?? "") ? KANIT_KURULU_DEGIL :
  e?.hint === "kanit"
    ? `Kaydedilmedi: ${e.message}. Bu plakada daha önce kullanılmış ya da daha eski tarihli kayıt seçilemez; yeni bildirim girin.`
    : e?.message.includes("kalıcı")
      ? "Yayınlanmış plaka taslağa dönmez; satıldıysa \"Satıldı\" seçin."
      : "Kaydedilemedi.";

const DURUM: readonly unknown[] = ["draft", "published", "archived"];

export async function tasPlakaKaydet(_o: TasDurumu, fd: FormData): Promise<TasDurumu> {
  const sb = await baglan();
  if (typeof sb === "string") return hata(sb);
  const firma = metin(fd, "firma"), eski = metin(fd, "kod");
  const status = fd.get("durum");
  if (!SLUG.test(firma) || (eski && !KOD.test(eski)) || !DURUM.includes(status)) return hata("Geçersiz istek.");
  const p = plakaFormu(fd);
  if (!p.tamam) return hata(p.neden);
  const kod = eski || adresYap(metin(fd, "yeni_kod") || p.deger.lot);
  if (!KOD.test(kod) || ["teklif", "yeni", "etiketler"].includes(kod)) return hata("Plaka adresi 1–40 karakter olmalı: küçük harf, rakam ve tire (ör. kd-2041).");
  const f = await sb.from("stone_companies").select("id").eq("slug", firma).maybeSingle<{ id: string }>();
  if (f.error || !f.data) return hata(f.error ? "Veritabanına ulaşılamadı." : "Firma bulunamadı.");
  const mevcut = await sb.from("stone_slabs").select(PANEL_SUTUNLARI).eq("company_id", f.data.id).eq("code", kod).maybeSingle<PanelSatiri>();
  if (mevcut.error) return hata("Veritabanına ulaşılamadı.");
  if (eski ? !mevcut.data : mevcut.data) return hata(eski ? "Plaka bulunamadı." : "Bu lot için plaka var. Aynı lottan ikinci plaka tipi giriyorsanız adresi değiştirin.");
  const d = fd.get("foto");
  const fotoVar = d instanceof File && d.size > 0;
  if (status !== "draft" && !fotoVar && !mevcut.data?.photo_url) return hata("Yayın için plakanın fotoğrafını ekleyin.");
  // Yayındaki bilgi ihracatçının bildirimine dayanır (docs/kararlar.md 2026-12-31).
  const gerekli = kanitGereken(mevcut.data, p.deger, status, fotoVar);
  const k = kanitOku(fd, bugunTr());
  if (!k.tamam && status === "published") return hata(k.neden);
  const secim: KanitSecimi = k.tamam && status === "published" ? k.secim : { tur: "yok" };
  const kisa = secim.tur === "yeni" && secim.kayit.kind === "stock";
  if (gerekli.icerik && (secim.tur === "yok" || kisa))
    return hata("Yayındaki plakanın fiyatı, ölçüsü, adı, lotu ve fotoğrafı ihracatçının bildirimiyle değişir: kim, nasıl, ne zaman bildirdi ve kaydı nerede duruyor, girin.");
  if (gerekli.stok && secim.tur === "yok") return hata("Stok değişikliğinin kaynağını ve tarihini girin.");
  const stok = gerekli.stok || fd.get("dogrular_stok") === "evet", fiyat = gerekli.fiyat || (fd.get("dogrular_fiyat") === "evet" && p.deger.m2_cents !== null);
  const baglar = [gerekli.icerik && "evidence_id", fiyat && "price_evidence_id", stok && "stock_evidence_id"].filter(Boolean);
  if (secim.tur !== "yok" && baglar.length === 0) return hata("Bilgi değişmedi. Bildirim stoku ya da fiyatı doğruluyorsa ilgili kutuyu işaretleyin.");
  const foto = fotoVar ? await fotoYukle(sb, firma, kod, d) : {};
  if (typeof foto === "string") return hata(foto);
  const kayit = { ...p.deger, status, ...foto };
  if (secim.tur !== "yok") {
    // Kanıt ve plaka tek işlemde: plaka yazılamazsa sahipsiz kanıt kalmaz.
    const r = await sb.rpc("tas_plaka_kaydet", { p_firma: f.data.id, p_kod: kod, p_yeni: !eski, p_plaka: kayit, p_kanit: secim.tur === "var" ? { id: secim.id } : secim.kayit, p_baglar: baglar });
    if (r.error) return hata(yazmaHatasi(r.error));
  } else {
    const r = eski
      ? await sb.from("stone_slabs").update(kayit).eq("company_id", f.data.id).eq("code", kod).select("id")
      : await sb.from("stone_slabs").insert({ ...kayit, company_id: f.data.id, code: kod }).select("id");
    if (r.error || r.data.length !== 1) return hata(yazmaHatasi(r.error));
  }
  revalidatePath(`/admin/tas/${firma}`);
  if (!eski) redirect(`/admin/tas/${firma}/${kod}`);
  return { adim: "tamam", metin: "Kaydedildi." };
}

/**
 * "Bugün doğrulandı": ihracatçı seçilen plakaların stokunun ve/ya da fiyatının hâlâ geçerli olduğunu söyledi. Değer değişmez,
 * bugünün tarihi kaynağıyla kaydedilir. `plaka` değeri ekranda görüleni taşır: arada değişen plaka doğrulanmış sayılmaz.
 */
export async function tasDogrula(_o: TasDurumu, fd: FormData): Promise<TasDurumu> {
  const sb = await baglan();
  if (typeof sb === "string") return hata(sb);
  const firma = metin(fd, "firma"), ne = metin(fd, "ne");
  const secilen = [...new Set(fd.getAll("plaka").map(String))];
  if (!SLUG.test(firma) || !["ikisi", "stok", "fiyat"].includes(ne) || secilen.length > 500) return hata("Geçersiz istek.");
  if (secilen.length === 0) return hata("En az bir plaka seçin.");
  const plakalar = secilen.map(dogrulamaOku);
  if (plakalar.includes(null)) return hata("Geçersiz istek.");
  if (ne === "fiyat" && plakalar.some((x) => x!.m2_cents === null)) return hata("Seçilen plakalardan birinin fiyatı yok; doğrulanacak fiyat kalmadı.");
  const bugun = bugunTr();
  const k = kisaKaynak(metin(fd, "kaynak"), bugun, bugun);
  if (!k.tamam) return hata(k.neden);
  const f = await sb.from("stone_companies").select("id").eq("slug", firma).maybeSingle<{ id: string }>();
  if (f.error || !f.data) return hata(f.error ? "Veritabanına ulaşılamadı." : "Firma bulunamadı.");
  // Değerler yazma anında veritabanında karşılaştırılır: arada değişen plaka doğrulanmış sayılmaz.
  const r = await sb.rpc("tas_dogrula", { p_firma: f.data.id, p_kanit: (k.secim as Extract<KanitSecimi, { tur: "yeni" }>).kayit, p_stok: ne !== "fiyat", p_fiyat: ne !== "stok", p_plakalar: plakalar });
  if (r.error) return hata(r.error.hint === "degisti" ? "Seçilen plakalardan biri bu sayfa açıldıktan sonra değişti. Sayfayı yenileyip yeniden seçin." : yazmaHatasi(r.error));
  revalidatePath(`/admin/tas/${firma}`);
  return { adim: "tamam", metin: `${plakalar.length} plaka bugünün tarihiyle doğrulandı.` };
}

/** Yalnızca hiç yayınlanmamış plaka silinir (veritabanı da engeller). */
export async function tasPlakaSil(_o: TasDurumu, fd: FormData): Promise<TasDurumu> {
  const sb = await baglan();
  if (typeof sb === "string") return hata(sb);
  const firma = metin(fd, "firma"), kod = metin(fd, "kod");
  if (!SLUG.test(firma) || !KOD.test(kod)) return hata("Geçersiz istek.");
  const f = await sb.from("stone_companies").select("id").eq("slug", firma).maybeSingle<{ id: string }>();
  if (f.error || !f.data) return hata("Firma bulunamadı.");
  const r = await sb.from("stone_slabs").delete().eq("company_id", f.data.id).eq("code", kod).eq("status", "draft").select("id");
  if (r.error || r.data.length !== 1) return hata("Silinemedi: yalnızca taslak plaka silinir.");
  revalidatePath(`/admin/tas/${firma}`);
  redirect(`/admin/tas/${firma}`);
}
