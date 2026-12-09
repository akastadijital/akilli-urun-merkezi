"use server";
// Uyum ekranı eylemleri: hedef pazar dilleri (products.target_locales) ve AB uygunluk beyanı (products.declaration_url).
// Her eylem yetkiyi ayrıca denetler (proxy atlanırsa).
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getServiceSupabase } from "@/lib/supabase";
import { gtin14 } from "@/lib/gs1/gtin";
import { hedefDilleriAyristir } from "@/lib/uyum/diller";
import { dosyaYukle } from "@/modules/kurulum/dosya";
import { adminYetkisi } from "../yetki";

export type DilKayitDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; diller: string[] };

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

export async function hedefDilleriKaydet(_onceki: DilKayitDurumu, fd: FormData): Promise<DilKayitDurumu> {
  const yetki = adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki !== "izin") return { adim: "hata", neden: "Yetkisiz." };
  const slug = fd.get("urun");
  const girdi = fd.get("diller");
  if (typeof slug !== "string" || !SLUG.test(slug) || typeof girdi !== "string") return { adim: "hata", neden: "Geçersiz istek." };
  const a = hedefDilleriAyristir(girdi);
  if (!a.tamam) return { adim: "hata", neden: a.neden };
  const sb = getServiceSupabase();
  if (!sb) return { adim: "hata", neden: "Sunucu anahtarı yok; kaydedilemez." };
  const { data, error } = await sb.from("products").update({ target_locales: a.diller }).eq("slug", slug).select("slug");
  if (error) {
    console.error("hedef dil kaydı:", error.message);
    return {
      adim: "hata",
      neden: /target_locales/.test(error.message)
        ? "Veritabanında hedef dil alanı yok: 20261213090000_core_hedef_pazar migration'ı uygulanmalı."
        : "Kaydedilemedi.",
    };
  }
  if (!data || data.length === 0) return { adim: "hata", neden: "Ürün bulunamadı." };
  revalidatePath("/admin/uyum");
  return { adim: "tamam", diller: a.diller };
}

export type BeyanKayitDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; adres: string | null };

const BEYAN_YOK = "Veritabanında uygunluk beyanı alanı yok: 20261214090000_core_uygunluk_beyani migration'ı uygulanmalı.";

/**
 * Beyan PDF'ini yükler (kurulum sihirbazının denetimi: tür, boyut, içerik imzası) ve ürüne bağlar; "kaldir" verilirse
 * bağlantıyı siler (dosya Storage'da kalır: yayımlanmış bir adres sonradan kırılmasın diye silinmez).
 */
export async function beyanKaydet(_onceki: BeyanKayitDurumu, fd: FormData): Promise<BeyanKayitDurumu> {
  const yetki = adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki !== "izin") return { adim: "hata", neden: "Yetkisiz." };
  const slug = fd.get("urun");
  if (typeof slug !== "string" || !SLUG.test(slug)) return { adim: "hata", neden: "Geçersiz istek." };
  const sb = getServiceSupabase();
  if (!sb) return { adim: "hata", neden: "Sunucu anahtarı yok; kaydedilemez." };

  const urun = await sb.from("products").select("slug, companies(slug)").eq("slug", slug).maybeSingle();
  if (urun.error) return { adim: "hata", neden: "Ürün okunamadı." };
  const firma = (urun.data?.companies as unknown as { slug: string } | null)?.slug;
  if (!urun.data || !firma) return { adim: "hata", neden: "Ürün bulunamadı." };

  let adres: string | null = null;
  if (fd.get("kaldir") !== "1") {
    const dosya = fd.get("beyan");
    if (!(dosya instanceof File) || dosya.size === 0) return { adim: "hata", neden: "Beyan PDF'ini seçin." };
    const y = await dosyaYukle(dosya, "pdf", firma);
    if (!y.tamam) return { adim: "hata", neden: y.neden };
    adres = y.adres;
  }
  const { error } = await sb.from("products").update({ declaration_url: adres }).eq("slug", slug);
  if (error) {
    console.error("uygunluk beyanı kaydı:", error.message);
    return { adim: "hata", neden: /declaration_url/.test(error.message) ? BEYAN_YOK : "Kaydedilemedi." };
  }
  revalidatePath("/admin/uyum");
  revalidatePath(`/p/${slug}`);
  return { adim: "tamam", adres };
}

export type GtinKayitDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; gtin: string | null };

/** GTIN kaydı: boş bırakılırsa siler. Sağlama basamağı denetlenir; aynı GTIN başka ürüne verilemez (DB tekil indeks). */
export async function gtinKaydet(_onceki: GtinKayitDurumu, fd: FormData): Promise<GtinKayitDurumu> {
  const yetki = adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki !== "izin") return { adim: "hata", neden: "Yetkisiz." };
  const slug = fd.get("urun");
  const girdi = fd.get("gtin");
  if (typeof slug !== "string" || !SLUG.test(slug) || typeof girdi !== "string") return { adim: "hata", neden: "Geçersiz istek." };
  let deger: string | null = null;
  if (girdi.trim() !== "") {
    deger = gtin14(girdi);
    if (!deger) return { adim: "hata", neden: "GTIN geçersiz: 8, 12, 13 ya da 14 rakam ve doğru sağlama basamağı gerekir." };
  }
  const sb = getServiceSupabase();
  if (!sb) return { adim: "hata", neden: "Sunucu anahtarı yok; kaydedilemez." };
  const { data, error } = await sb.from("products").update({ gtin: deger }).eq("slug", slug).select("slug");
  if (error) {
    console.error("gtin kaydı:", error.message);
    if (/products_gtin_tekil|duplicate/.test(error.message)) return { adim: "hata", neden: "Bu GTIN başka bir ürüne kayıtlı." };
    return {
      adim: "hata",
      neden: /gtin/.test(error.message) ? "Veritabanında GTIN alanı yok: 20261215090000_core_gtin migration'ı uygulanmalı." : "Kaydedilemedi.",
    };
  }
  if (!data || data.length === 0) return { adim: "hata", neden: "Ürün bulunamadı." };
  revalidatePath("/admin/uyum");
  return { adim: "tamam", gtin: deger };
}
