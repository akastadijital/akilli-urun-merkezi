"use server";
// Hedef pazar dillerini kaydet. Her eylem yetkiyi ayrıca denetler (proxy atlanırsa). Yalnızca products.target_locales yazılır.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getServiceSupabase } from "@/lib/supabase";
import { hedefDilleriAyristir } from "@/lib/uyum/diller";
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
