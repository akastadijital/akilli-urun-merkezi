"use client";
import { useEffect, useRef, useState } from "react";
import type { Harita, MekanResimleri } from "../cizim";
import { boya, haritaCikar } from "../cizim";
import { MEKANLAR, type MekanAdi } from "../mekan";
import { METIN } from "../metin";
import type { Dizilim, Plaka, TasDili, Yuzey } from "../tip";
import { dokuAl, resimOku, sakla } from "./resim";

type Hazir = { resimler: MekanResimleri; harita: Harita };
const mekanlar = new Map<string, Promise<Hazir>>();
// Cilalı taş odayı net, honlu taş bulanık yansıtır: ikisi ayrı çizilmiş yansımadır, yalnız gereken iner.
const mekanAl = (ad: MekanAdi, yuzey: Yuzey) => {
  const yansima = yuzey === "cilali" ? "parlak" : "honlu";
  return sakla(mekanlar, `${ad}-${yansima}`, async () => {
    const [sahne, isik, parlak] = await Promise.all(["sahne", "isik", yansima].map((k) => resimOku(`/tas/mekan/${ad}-${k}.webp`)));
    return { resimler: { sahne, isik, parlak }, harita: haritaCikar(sahne, MEKANLAR[ad]) };
  });
};

export function Mekan({ mekan, plaka, dizilim, dil }: { mekan: MekanAdi; plaka: Plaka; dizilim: Dizilim; dil: TasDili }) {
  const t = METIN[dil];
  const tuval = useRef<HTMLCanvasElement>(null);
  const anahtar = `${mekan}|${plaka.id}|${dizilim}`;
  const [cizilen, setCizilen] = useState<{ anahtar: string; hata: boolean } | null>(null);
  const hata = cizilen?.anahtar === anahtar && cizilen.hata;
  const hazir = cizilen?.anahtar === anahtar && !cizilen.hata;

  useEffect(() => {
    let gecerli = true;
    Promise.all([mekanAl(mekan, plaka.yuzey), dokuAl(plaka.doku.buyuk, 1600)])
      .then(([m, katlar]) => {
        const x = gecerli && tuval.current?.getContext("2d");
        if (!x) return;
        const { width, height } = m.resimler.sahne;
        x.canvas.width = width;
        x.canvas.height = height;
        const kare = x.createImageData(width, height);
        boya(kare.data, m.resimler, m.harita, MEKANLAR[mekan], katlar, plaka, dizilim);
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
