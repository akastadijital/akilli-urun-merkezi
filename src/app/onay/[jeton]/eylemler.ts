"use server";
// Sahip: A. Üretici onay bağlantısı: karar (onay / değişiklik isteği). Yetki = bağlantıdaki 256 bitlik jeton; panel
// oturumu yoktur. Kararın tüm kuralı (süre, tek kullanım, içerik değişmediği) veritabanı fonksiyonundadır
// (onay_istegi_karar); burada yalnızca biçim denetimi, hız sınırı ve onay metni.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { onaylayanMetni } from "@/modules/kurulum/onay";
import { jetonGecerliMi, jetonOzeti } from "@/modules/onay/jeton";
import { kararVer } from "@/modules/onay/deposu";

export interface KararDurumu {
  hata?: string;
  alan?: "ad" | "unvan" | "not" | "okudum";
}

const sinir = createRateLimiter({ limit: 12, windowMs: 10 * 60_000 });

const sade = (s: string) => s.replace(/[\s\p{Cc}]+/gu, " ").trim();
const metin = (fd: FormData, ad: string): string => {
  const v = fd.get(ad);
  return typeof v === "string" ? v : "";
};

async function istemci(): Promise<string> {
  const h = await headers();
  return h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || h.get("cf-connecting-ip") || h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "bilinmiyor";
}

export async function kararGonder(_onceki: KararDurumu, fd: FormData): Promise<KararDurumu> {
  const jeton = metin(fd, "jeton");
  if (!jetonGecerliMi(jeton)) return { hata: "Bağlantı geçersiz." };
  if (!allowRequest(sinir, await istemci())) return { hata: "Çok fazla deneme; birkaç dakika sonra tekrar deneyin." };

  const karar = metin(fd, "karar");
  if (karar !== "onay" && karar !== "red") return { hata: "Bir seçim yapın." };
  const ad = sade(metin(fd, "ad"));
  const unvan = sade(metin(fd, "unvan"));
  const not = metin(fd, "not").replace(/\0/g, "").trim();
  if (ad.length < 2) return { hata: "Adınızı ve soyadınızı yazın.", alan: "ad" };
  if (ad.length > 120) return { hata: "Ad en çok 120 karakter.", alan: "ad" };
  if (unvan.length < 2) return { hata: "Unvanınızı yazın.", alan: "unvan" };
  if (unvan.length > 120) return { hata: "Unvan en çok 120 karakter.", alan: "unvan" };
  if (not.length > 2000) return { hata: "Not en çok 2000 karakter.", alan: "not" };
  if (karar === "red" && not.length < 5) return { hata: "Değişiklik isteğinizi yazın.", alan: "not" };
  if (karar === "onay" && fd.get("okudum") !== "on") {
    return { hata: "Onaylamak için içeriği okuduğunuzu işaretleyin.", alan: "okudum" };
  }

  const s = await kararVer({
    ozet: jetonOzeti(jeton),
    karar,
    ad,
    unvan,
    not: not || null,
    // CANLI dışında metin "TEST — üretici onayı değildir" önekiyle başlar (panel yayınıyla aynı kural).
    onayMetni: `${onaylayanMetni(ortamBilgisi().ortam, ad, unvan)} (onay bağlantısıyla)`,
  });
  if (!s.tamam) return { hata: s.neden };
  redirect(`/onay/${jeton}`);
}
