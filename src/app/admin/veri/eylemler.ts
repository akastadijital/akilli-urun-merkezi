"use server";
// Tek tıkla yedek: zip'i yükle ve hedef ortama birleştir. Her eylem yetkiyi ayrıca denetler (proxy atlanırsa).
import { headers } from "next/headers";
import { getServiceSupabase } from "@/lib/supabase";
import type { Rapor } from "@/modules/yedek/bicim";
import { yedegiYukle, ZIP_SINIRI } from "@/modules/yedek/ice-aktar";
import { adminYetkisi } from "../yetki";

export type YuklemeDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; rapor: Rapor };

export async function yedekYukle(_onceki: YuklemeDurumu, fd: FormData): Promise<YuklemeDurumu> {
  const yetki = adminYetkisi(
    (await headers()).get("authorization"),
    process.env.ADMIN_KULLANICI,
    process.env.ADMIN_PAROLA,
  );
  if (yetki !== "izin") return { adim: "hata", neden: "Yetkisiz." };
  const sb = getServiceSupabase();
  if (!sb) return { adim: "hata", neden: "Sunucu anahtarı yok; yükleme yapılamaz." };
  const d = fd.get("yedek");
  if (!(d instanceof File) || d.size === 0) return { adim: "hata", neden: "Bir yedek dosyası seçin." };
  if (d.size > ZIP_SINIRI) {
    return { adim: "hata", neden: "Tek seferde en çok 60 MB gönderilebilir; sayfayı yenileyip yedeği yeniden seçin." };
  }
  const sonuc = await yedegiYukle(sb, new Uint8Array(await d.arrayBuffer()));
  return sonuc.tamam ? { adim: "tamam", rapor: sonuc.rapor } : { adim: "hata", neden: sonuc.neden };
}
