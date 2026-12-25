"use server";
// Sahip: A. Müşterinin isteği. Yetki = bağlantıdaki jeton; hiçbir içerik değişmez, yalnızca istek kaydı açılır.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { istemciIp } from "@/lib/hiz-siniri";
import { erisim } from "@/modules/musteri/veri";
import { istekKaydet } from "@/modules/talep/deposu";

const sinir = createRateLimiter({ limit: 10, windowMs: 10 * 60_000 });

export async function istekGonder(jeton: string, notHam: string, dosyali: boolean): Promise<{ no: string; yukleme: string | null } | { hata: string }> {
  if (typeof jeton !== "string" || typeof notHam !== "string") return { hata: "Geçersiz istek." };
  if (!allowRequest(sinir, istemciIp(await headers()))) return { hata: "Çok fazla deneme; birkaç dakika sonra tekrar deneyin." };
  const not = notHam.replace(/\0/g, "").trim();
  if (not.length < 5) return { hata: "İsteğinizi yazın." };
  if (not.length > 2000) return { hata: "İstek en çok 2000 karakter olabilir." };
  const e = await erisim(jeton);
  if (e.durum !== "tamam") return { hata: e.durum === "yok" ? "Bağlantı artık geçerli değil." : "İstek kaydedilemedi. Biraz sonra tekrar deneyin." };
  const s = await istekKaydet(e.firma, not, dosyali === true);
  if ("no" in s) revalidatePath(`/musteri/${jeton}/talepler`);
  return s;
}
