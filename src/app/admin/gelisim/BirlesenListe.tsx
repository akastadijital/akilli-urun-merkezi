"use client";
// Sahip: B. Son birleşen işler; son açılıştan beri birleşenlere "yeni" etiketi.
// Son görüntüleme zamanı yalnızca bu bilgisayarın localStorage'ında (görünüm durumu; sunucuya gitmez).
import { useEffect, useSyncExternalStore } from "react";
import type { PrSatiri } from "@/modules/gelisim/github";
import { BASLIK_YAZISI } from "../_panel/stil";
import { KulvarEtiketi } from "./Etiketler";

const ANAHTAR = "gelisim-son-goruntuleme";

// İlk okuma sayfa ömrü boyunca sabit kalır: hemen ardından şimdiki zaman yazılsa da etiketler kaybolmaz.
let ilkOkuma: string | null | undefined;
function oncekiGoruntuleme(): string | null {
  if (ilkOkuma === undefined) {
    try {
      ilkOkuma = window.localStorage.getItem(ANAHTAR);
    } catch {
      ilkOkuma = null;
    }
  }
  return ilkOkuma;
}
const abone = () => () => {};

export type BirlesenSatir = PrSatiri & { tarihMetni: string };

export function BirlesenListe({ prler }: { prler: BirlesenSatir[] }) {
  const onceki = useSyncExternalStore(abone, oncekiGoruntuleme, () => null);
  useEffect(() => {
    try {
      window.localStorage.setItem(ANAHTAR, new Date().toISOString());
    } catch {
      /* özel kip vb.: etiket gösterilmez, sorun değil */
    }
  }, []);

  const sinir = onceki ? Date.parse(onceki) : NaN;
  const yeniMi = (p: PrSatiri) => !Number.isNaN(sinir) && Date.parse(p.tarih) > sinir;
  const yeniSayisi = prler.filter(yeniMi).length;

  return (
    <>
      {yeniSayisi > 0 && (
        <p className="mt-1 text-sm text-[#5c6b79] dark:text-[#93a1ae]">Son açılıştan beri {yeniSayisi} iş birleşti.</p>
      )}
      <ol className="mt-4 border-l-2 border-[#d3dae1] dark:border-[#2a3540]">
        {prler.map((p) => {
          const yeni = yeniMi(p);
          return (
            <li key={p.numara} className="relative pb-4 pl-5 last:pb-0">
              <span
                aria-hidden
                className={`absolute top-[0.4rem] -left-[7px] size-3 rounded-full border-2 border-white dark:border-[#10161c] ${yeni ? "bg-[#f0b429]" : "bg-[#8a99a7]"}`}
              />
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <time dateTime={p.tarih} className={`${BASLIK_YAZISI} text-sm text-[#5c6b79] tabular-nums dark:text-[#93a1ae]`}>
                  {p.tarihMetni}
                </time>
                {yeni && (
                  <span className="rounded-[3px] bg-[#f0b429] px-1.5 text-xs font-semibold text-[#1b1300]">yeni</span>
                )}
              </div>
              <a
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 block font-medium text-[#18222c] underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f5d8a] dark:text-[#e6ebf0]"
              >
                {p.baslik}
              </a>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5c6b79] dark:text-[#93a1ae]">
                <KulvarEtiketi kulvar={p.kulvar} />
                <span>#{p.numara}</span>
                <span>{p.yazar}</span>
              </p>
            </li>
          );
        })}
      </ol>
    </>
  );
}
