"use server";
// Sahip: A. Panel "Talepler" eylemi: talebi kapat / yeniden aç. Yetkiyi ayrıca denetler (proxy atlanırsa).
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { suzgecOku, talepDurumu, talepleriKapat } from "@/modules/talep/deposu";
import { adminYetkisi } from "../yetki";

export async function talepKapat(fd: FormData): Promise<void> {
  const yetki = adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  const no = fd.get("no");
  if (yetki !== "izin" || typeof no !== "string") return;
  await talepDurumu(no, fd.get("kapali") === "1");
  revalidatePath("/admin/talepler");
  revalidatePath("/admin/isler");
}

/** Süzgece uyan bütün açık talepler. Onay kutusu zorunlu: kapatma tek tek geri alınır. */
export async function topluKapat(fd: FormData): Promise<void> {
  const yetki = adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  const once = fd.get("once");
  if (yetki !== "izin" || fd.get("onay") !== "1" || typeof once !== "string") return;
  await talepleriKapat(suzgecOku({ firma: fd.get("firma"), urun: fd.get("urun"), tur: fd.get("tur") }), once);
  revalidatePath("/admin/talepler");
  revalidatePath("/admin/isler");
}
