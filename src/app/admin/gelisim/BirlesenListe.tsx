"use client";
// Sahip: B. Son birleşen işler; son açılıştan beri birleşenlere "yeni" etiketi. İlk 5 görünür, kalanı "Tümünü göster".
// Son görüntüleme zamanı yalnızca bu bilgisayarın localStorage'ında (görünüm durumu; sunucuya gitmez).
import { useEffect, useSyncExternalStore } from "react";
import type { PrSatiri } from "@/modules/gelisim/github";
import { BAGLANTI, BASLIK_YAZISI, ODAK, SOLUK, VURGU } from "../_panel/stil";
import { KulvarEtiketi } from "./Etiketler";

const ANAHTAR = "gelisim-son-goruntuleme";
const ILK = 5;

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
  const ilk = prler.slice(0, ILK);
  const kalan = prler.slice(ILK);

  const satir = (p: BirlesenSatir) => (
    <li key={p.numara} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 py-3">
      <time dateTime={p.tarih} className={`${BASLIK_YAZISI} pt-px text-sm tabular-nums ${SOLUK}`}>
        {p.tarihMetni}
      </time>
      <div className="min-w-0">
        <a href={p.url} target="_blank" rel="noreferrer" className={`${BAGLANTI} text-[15px] leading-snug`}>
          {p.baslik}
        </a>
        <p className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${SOLUK}`}>
          {yeniMi(p) && (
            <span className="rounded-[4px] bg-[#e7eef6] px-1.5 py-px font-medium text-[#1f4a73] dark:bg-[#1f3347] dark:text-[#cfe0f1]">
              yeni
            </span>
          )}
          <KulvarEtiketi kulvar={p.kulvar} />
          <span className="tabular-nums">#{p.numara}</span>
          <span>{p.yazar}</span>
        </p>
      </div>
    </li>
  );

  return (
    <>
      {yeniSayisi > 0 && <p className={`mt-1 text-sm ${SOLUK}`}>Son açılıştan beri {yeniSayisi} iş birleşti.</p>}
      <ol className="mt-3">{ilk.map(satir)}</ol>
      {kalan.length > 0 && (
        <details className="group">
          <summary
            className={`${ODAK} ${VURGU} inline-flex min-h-11 cursor-pointer list-none items-center rounded-[2px] text-sm font-medium [&::-webkit-details-marker]:hidden`}
          >
            <span className="group-open:hidden">Tümünü göster ({kalan.length} daha)</span>
            <span className="hidden group-open:inline">Daha az göster</span>
          </summary>
          <ol>{kalan.map(satir)}</ol>
        </details>
      )}
    </>
  );
}
