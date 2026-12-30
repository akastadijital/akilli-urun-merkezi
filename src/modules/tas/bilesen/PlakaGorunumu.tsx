"use client";
import { useRef } from "react";
import { METIN } from "../metin";
import type { Dizilim, Plaka, TasDili } from "../tip";
import { Olcu } from "./ortak";

const Doku = ({ p, className, style }: { p: Plaka; className?: string; style?: React.CSSProperties }) => (
  // eslint-disable-next-line @next/next/no-img-element -- hazır WebP; aynalanan kopyalar aynı dosyayı kullanır
  <img src={p.doku.buyuk} alt="" className={className} style={style} draggable={false} />
);

/** Plakanın kendisi: düzde tek plaka, 2'lide kitap gibi açılmış iki dik plaka, 4'lüde ortada buluşan dört plaka. */
export function PlakaGorunumu({ plaka: p, dizilim, dil }: { plaka: Plaka; dizilim: Dizilim; dil: TasDili }) {
  const t = METIN[dil];
  const pencere = useRef<HTMLDialogElement>(null);
  const en = dizilim === "ikili" ? p.boyCm * 2 : dizilim === "dortlu" ? p.enCm * 2 : p.enCm;
  const boy = dizilim === "ikili" ? p.enCm : dizilim === "dortlu" ? p.boyCm * 2 : p.boyCm;
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-6 py-5">
      <div className="w-full max-w-md">
        <p className="mb-2 flex items-center gap-2 text-sm text-(--islak-soluk)">
          <span aria-hidden className="h-px flex-1 bg-current" />
          <Olcu>{en} cm</Olcu>
          <span aria-hidden className="h-px flex-1 bg-current" />
        </p>
        {/* Taş her dilde aynı yönde durur */}
        <div
          dir="ltr"
          role="img"
          aria-label={`${p.ad[dil]}, ${t.dizilim[dizilim]}`}
          data-testid="tas-plaka"
          className="relative grid w-full gap-px bg-black shadow-[0_24px_40px_-20px_rgba(0,0,0,.8)]"
          style={{ aspectRatio: `${en} / ${boy}`, gridTemplateColumns: dizilim === "duz" ? "1fr" : "1fr 1fr" }}
        >
          {dizilim === "duz" && <Doku p={p} className="absolute inset-0 h-full w-full" />}
          {dizilim === "ikili" &&
            [1, -1].map((y) => (
              <div key={y} className="relative overflow-hidden" style={{ transform: `scaleX(${y})` }}>
                <Doku
                  p={p}
                  className="absolute top-1/2 left-1/2 max-w-none"
                  style={{ width: `${(p.enCm / p.boyCm) * 100}%`, transform: "translate(-50%, -50%) rotate(90deg)" }}
                />
              </div>
            ))}
          {dizilim === "dortlu" &&
            [
              [1, 1],
              [-1, 1],
              [1, -1],
              [-1, -1],
            ].map(([x, y]) => (
              <div key={`${x}${y}`} className="relative overflow-hidden" style={{ transform: `scale(${x}, ${y})` }}>
                <Doku p={p} className="absolute inset-0 h-full w-full" />
              </div>
            ))}
        </div>
        <p className="mt-2 text-center text-sm text-(--islak-soluk)">
          <Olcu>{boy} cm</Olcu>
        </p>
      </div>
      <button type="button" onClick={() => pencere.current?.showModal()} className="min-h-11 px-3 text-white underline underline-offset-4">
        {t.yakindan}
      </button>
      <dialog
        ref={pencere}
        aria-label={`${t.yakindan}: ${p.ad[dil]}`}
        className="koyu m-0 h-dvh max-h-none w-screen max-w-none bg-(--islak) p-0 backdrop:bg-black"
      >
        {/* Kaydırılabilir gerçek çözünürlük; klavyeyle de gezilir */}
        <div dir="ltr" tabIndex={0} role="group" aria-label={p.ad[dil]} className="h-full w-full overflow-auto overscroll-contain">
          <Doku p={p} className="min-h-full w-[2000px] max-w-none object-cover" />
        </div>
        <button
          type="button"
          autoFocus
          onClick={() => pencere.current?.close()}
          className="fixed inset-x-0 bottom-4 mx-auto min-h-12 w-fit bg-(--islak) px-6 font-semibold text-white"
        >
          {t.kapat}
        </button>
      </dialog>
    </div>
  );
}
