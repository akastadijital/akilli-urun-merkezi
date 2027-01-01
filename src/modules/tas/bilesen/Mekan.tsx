"use client";
import { useEffect, useRef, useState } from "react";
import type { Harita, MekanResimleri } from "../cizim";
import { boya, haritaCikar } from "../cizim";
import { MEKANLAR, type MekanAdi } from "../mekan";
import { METIN } from "../metin";
import type { Dizilim, Plaka, TasDili } from "../tip";
import { dokuAl, resimOku, sakla } from "./resim";

type Hazir = { resimler: MekanResimleri; harita: Harita };
const mekanlar = new Map<string, Promise<Hazir>>();
const mekanAl = (ad: MekanAdi) =>
  sakla(mekanlar, ad, async () => {
    const [sahne, isik, parlak] = await Promise.all(["sahne", "isik", "parlak"].map((k) => resimOku(`/tas/mekan/${ad}-${k}.webp`)));
    return { resimler: { sahne, isik, parlak }, harita: haritaCikar(sahne, MEKANLAR[ad]) };
  });

const PARLAKLIK = { cilali: 1, honlu: 0.3, dolgulu: 0.3 } as const;

export function Mekan({ mekan, plaka, dizilim, dil }: { mekan: MekanAdi; plaka: Plaka; dizilim: Dizilim; dil: TasDili }) {
  const t = METIN[dil];
  const tuval = useRef<HTMLCanvasElement>(null);
  const anahtar = `${mekan}|${plaka.id}|${dizilim}`;
  const [cizilen, setCizilen] = useState<{ anahtar: string; hata: boolean } | null>(null);
  const hata = cizilen?.anahtar === anahtar && cizilen.hata;
  const hazir = cizilen?.anahtar === anahtar && !cizilen.hata;

  useEffect(() => {
    let gecerli = true;
    Promise.all([mekanAl(mekan), dokuAl(plaka.doku.buyuk, 1200)])
      .then(([m, katlar]) => {
        const x = gecerli && tuval.current?.getContext("2d");
        if (!x) return;
        const { width, height } = m.resimler.sahne;
        x.canvas.width = width;
        x.canvas.height = height;
        const kare = x.createImageData(width, height);
        boya(kare.data, m.resimler, m.harita, MEKANLAR[mekan], katlar, plaka, dizilim, PARLAKLIK[plaka.yuzey]);
        x.putImageData(kare, 0, 0);
        setCizilen({ anahtar, hata: false });
      })
      .catch(() => gecerli && setCizilen({ anahtar, hata: true }));
    return () => {
      gecerli = false;
    };
  }, [anahtar, mekan, plaka, dizilim]);

  return (
    <div className="relative h-full w-full" aria-busy={!hazir && !hata}>
      <canvas
        ref={tuval}
        role="img"
        aria-label={t.mekanAciklama(t.mekan[mekan], plaka.ad[dil], t.dizilim[dizilim])}
        data-testid="tas-mekan"
        data-hazir={hazir ? anahtar : undefined}
        className={`h-full w-full object-cover transition-opacity duration-200 ${hazir ? "" : "opacity-40"}`}
      />
      {!hazir && (
        <p role="status" className="absolute inset-0 grid place-items-center p-6 text-center text-white">
          {hata ? t.mekanHata : t.yukleniyor}
        </p>
      )}
    </div>
  );
}
