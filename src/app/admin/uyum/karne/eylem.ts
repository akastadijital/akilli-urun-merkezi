"use server";
// Sahip: A. Kılavuz karnesi eylemi: yüklenen PDF yalnızca bellekte okunur; dosya da sonuç da hiçbir yere kaydedilmez.
import { headers } from "next/headers";
import { karneCikar, type KarneSonucu } from "@/lib/manual/karne";
import { pdfSayfalari } from "@/lib/manual/pdf-oku";
import { dosyaDenetle, icerikDenetle } from "@/modules/kurulum/dosya";
import { adminYetkisi } from "../../yetki";

export type KarneDurum =
  | { adim: "bos" }
  | { adim: "hata"; neden: string }
  | { adim: "tamam"; kimlik: number; dosya: string; firma: string; makine: string; sonuc: KarneSonucu };

const metin = (fd: FormData, ad: string) => {
  const v = fd.get(ad);
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 120) : "";
};

export async function karneHazirla(_onceki: KarneDurum, fd: FormData): Promise<KarneDurum> {
  const yetki = adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki !== "izin") return { adim: "hata", neden: "Yetkisiz." };
  const dosya = fd.get("pdf");
  if (!(dosya instanceof File) || dosya.size === 0) return { adim: "hata", neden: "Kılavuz PDF'ini seçin." };
  const hata = dosyaDenetle({ ad: dosya.name, tip: dosya.type, boyut: dosya.size }, "pdf");
  if (hata) return { adim: "hata", neden: hata };
  const bayt = new Uint8Array(await dosya.arrayBuffer());
  const icerikHatasi = icerikDenetle(bayt, "application/pdf");
  if (icerikHatasi) return { adim: "hata", neden: icerikHatasi };
  const okuma = await pdfSayfalari(bayt);
  if (!okuma.tamam) return { adim: "hata", neden: okuma.neden };
  const makine = metin(fd, "model");
  const sonuc = karneCikar(okuma.sayfalar, { model: makine });
  // Yarıdan çoğu görsel olan PDF'te "bulunamadı" yanıltır: önce metni tanınmalı.
  if (sonuc.metinsizSayfalar.length * 2 > sonuc.sayfaSayisi) {
    return { adim: "hata", neden: "PDF'in çoğu sayfası resim; metni okunamıyor. Önce kurulum sihirbazının 3. adımındaki “Metni tanı” ile metinli PDF hazırlayın." };
  }
  return { adim: "tamam", kimlik: Date.now(), dosya: dosya.name.slice(0, 120), firma: metin(fd, "firma"), makine, sonuc };
}
