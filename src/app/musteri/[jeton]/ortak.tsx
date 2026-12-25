// Sahip: A. Müşteri sayfalarının ortak kapısı: jeton, hız sınırı, ay seçimi. Panel oturumu yok; yetki bağlantıdaki jeton.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { BAGLANTI, SOLUK, VURGU, YUZEY } from "@/app/admin/_panel/stil";
import { Yazdir } from "@/app/admin/rapor/Yazdir";
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { istemciIp } from "@/lib/hiz-siniri";
import { istanbulBugun } from "@/modules/olcum/huni";
import { ayDonemi, donemOku, kirpilmisDonem, type Donem } from "@/modules/olcum/rapor";
import { erisim } from "@/modules/musteri/veri";

export type Arama = Promise<Record<string, string | string[] | undefined>>;

/** Bağlantı gizlidir: dizinlenmez, Referer ile sızmaz. */
export const gizliSayfa = (title: string): Metadata => ({ title, robots: { index: false, follow: false }, referrer: "no-referrer" });

const sinir = createRateLimiter({ limit: 60, windowMs: 10 * 60_000 });

export function Mesaj({ baslik, metin }: { baslik: string; metin: string }) {
  return (
    <div className={`rounded-xl px-5 py-6 ${YUZEY}`}>
      <h1 className="text-lg font-semibold">{baslik}</h1>
      <p className="mt-2 text-[15px]">{metin}</p>
    </div>
  );
}

export const ACILAMIYOR = <Mesaj baslik="Şu an açılamıyor" metin="Sistem bu sayfayı şu an gösteremiyor. Biraz sonra tekrar deneyin." />;

/** Geçerli jetonun firması; değilse gösterilecek mesaj (bilinmeyen, iptal ve süresi dolmuş jeton: bulunamadı). */
export async function kapi(params: Promise<{ jeton: string }>): Promise<{ jeton: string; firma: string } | ReactNode> {
  await connection();
  const { jeton } = await params;
  if (!allowRequest(sinir, istemciIp(await headers()))) return <Mesaj baslik="Çok fazla istek" metin="Birkaç dakika sonra tekrar deneyin." />;
  const e = await erisim(jeton);
  if (e.durum === "yok") notFound();
  return e.durum === "hata" ? ACILAMIYOR : { jeton, firma: e.firma };
}
export const izinli = (k: Awaited<ReturnType<typeof kapi>>): k is { jeton: string; firma: string } => typeof k === "object" && k !== null && "firma" in k;

export async function donemSec(arama: Arama): Promise<{ istenen: Donem; donem: Donem; bugun: string }> {
  const ay = (await arama).ay;
  const bugun = istanbulBugun(new Date());
  const istenen = donemOku({ ay: typeof ay === "string" ? ay : "" }, bugun).donem;
  return { istenen, donem: kirpilmisDonem(istenen, bugun), bugun };
}

/** Rapor dışındaki sayfaların üstü: geri bağlantısı, istenirse yazdırma. */
export function Geri({ jeton, children }: { jeton: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <Link href={`/musteri/${jeton}`} className={`${BAGLANTI} ${VURGU} inline-flex min-h-11 items-center text-sm`}>
        ← Ürünlerim
      </Link>
      {children}
    </div>
  );
}

/** Son 12 ay (yeniden eskiye). */
function aylar(bugun: string): { ay: string; ad: string }[] {
  const [y, a] = bugun.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const ay = new Date(Date.UTC(y, a - 1 - i, 1)).toISOString().slice(0, 7);
    return { ay, ad: ayDonemi(ay)?.etiket ?? ay };
  });
}

export function Ust({ jeton, ekran, istenen, bugun }: { jeton: string; ekran: "rapor" | "karne"; istenen: Donem; bugun: string }) {
  const oteki = ekran === "rapor" ? "karne" : "rapor";
  const ay = istenen.bas.slice(0, 7);
  return (
    <div className="mb-6 flex flex-col gap-4 print:hidden">
      <p className="flex flex-wrap gap-x-5 text-sm">
        <Link href={`/musteri/${jeton}`} className={`${BAGLANTI} ${VURGU} inline-flex min-h-11 items-center`}>
          ← Ürünlerim
        </Link>
        <Link href={`/musteri/${jeton}/${oteki}?ay=${ay}`} className={`${BAGLANTI} ${VURGU} inline-flex min-h-11 items-center`}>
          {oteki === "karne" ? "Yönetim karnesi" : "Aylık rapor"}
        </Link>
      </p>
      <div className={`flex flex-wrap items-end gap-3 rounded-xl px-5 py-4 ${YUZEY}`}>
        <form action={`/musteri/${jeton}/${ekran}`} className="flex flex-wrap items-end gap-2">
          <label className={`flex flex-col gap-1 text-xs ${SOLUK}`}>
            Ay
            <select name="ay" defaultValue={ay} className="min-h-11 rounded-md border border-[#d5dbe1] bg-white px-3 text-sm text-[#1a2430] dark:border-[#33404c] dark:bg-[#12171c] dark:text-[#e6eaee]">
              {aylar(bugun).map((x) => (
                <option key={x.ay} value={x.ay}>
                  {x.ad}
                </option>
              ))}
            </select>
          </label>
          <button className="min-h-11 rounded-md border border-[#d5dbe1] bg-white px-4 text-sm font-medium dark:border-[#33404c] dark:bg-transparent">Göster</button>
        </form>
        <Yazdir />
      </div>
    </div>
  );
}
