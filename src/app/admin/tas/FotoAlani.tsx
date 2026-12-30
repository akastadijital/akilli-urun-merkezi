"use client";
// Sahip: A. Plaka fotoğrafı: seç, plakanın dört köşesini işaretle. Fotoğraf bu bilgisayarda düzleştirilir; yalnızca
// plakanın kendisi yüklenir (arkadaki depo, kişi ya da plaka numarası gitmez).
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Resim } from "@/modules/tas/cizim";
import { dondur, duzelt, koselerGecerli, type Kose, type Koseler } from "@/modules/tas/duzelt";
import { DOSYA, IKINCIL_DUGME } from "../kurulum/_bilesen/alanlar";
import { CIZGI, SOLUK } from "../_panel/stil";

const UZUN_KENAR = 2000;
const KOSE_ADI = ["Sol üst", "Sağ üst", "Sağ alt", "Sol alt"];

export interface FotoKolu {
  /** Düzleştirilmiş dosya; fotoğraf seçilmediyse null. Köşeler hatalıysa atar. */
  dosya: (enCm: number, boyCm: number) => Promise<File | null>;
}

const tuvalYap = (g: number, y: number) => {
  const c = document.createElement("canvas");
  c.width = g;
  c.height = y;
  return c;
};
function ciz(kaynak: Resim, k: Koseler, g: number, y: number) {
  const c = tuvalYap(g, y);
  c.getContext("2d")!.putImageData(new ImageData(duzelt(kaynak, k, g, y), g, y), 0, 0);
  return c;
}

/** `oran`: formdaki en/boy; önizleme plakanın gerçek oranıyla çizilir. */
export function FotoAlani({ kol, mevcut, oran }: { kol: React.Ref<FotoKolu>; mevcut: string | null; oran: number | null }) {
  const [foto, setFoto] = useState<{ resim: Resim; adres: string } | null>(null);
  const [koseler, setKoseler] = useState<Koseler | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const kutu = useRef<HTMLDivElement>(null);
  const onizleme = useRef<HTMLCanvasElement>(null);
  const tasinan = useRef<number | null>(null);
  const gecerli = koseler !== null && koselerGecerli(koseler);

  useImperativeHandle(kol, () => ({
    dosya: async (enCm, boyCm) => {
      if (!foto || !koseler) return null;
      if (!koselerGecerli(koseler)) throw new Error("Köşeler çapraz ya da üst üste; plakanın dört köşesine yerleştirin.");
      const olcek = UZUN_KENAR / Math.max(enCm, boyCm);
      const c = ciz(foto.resim, koseler, Math.round(enCm * olcek), Math.round(boyCm * olcek));
      const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.92));
      if (!b) throw new Error("Fotoğraf hazırlanamadı.");
      return new File([b], "plaka.jpg", { type: "image/jpeg" });
    },
  }));

  useEffect(() => {
    const x = onizleme.current?.getContext("2d");
    if (!x || !foto || !koseler || !gecerli) return;
    const o = oran ?? 1.6;
    const [g, y] = o >= 1 ? [320, Math.round(320 / o)] : [Math.round(320 * o), 320];
    x.canvas.width = g;
    x.canvas.height = y;
    x.drawImage(ciz(foto.resim, koseler, g, y), 0, 0);
  }, [foto, koseler, gecerli, oran]);
  useEffect(() => () => void (foto && URL.revokeObjectURL(foto.adres)), [foto]);

  const sec = async (d: File | undefined) => {
    setHata(null);
    if (!d) return;
    try {
      const b = await createImageBitmap(d);
      const k = Math.min(1, 3000 / Math.max(b.width, b.height));
      const c = tuvalYap(Math.round(b.width * k), Math.round(b.height * k));
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.imageSmoothingQuality = "high";
      x.drawImage(b, 0, 0, c.width, c.height);
      b.close();
      const [G, Y] = [c.width, c.height];
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
      setFoto({ resim: { data: x.getImageData(0, 0, G, Y).data, width: G, height: Y }, adres: URL.createObjectURL(blob!) });
      const [a, e] = [G * 0.05, Y * 0.05];
      setKoseler([[a, e], [G - a, e], [G - a, Y - e], [a, Y - e]]);
    } catch {
      setHata("Fotoğraf açılamadı. JPG, PNG ya da WebP seçin (iPhone'da HEIC ise JPG olarak kaydedin).");
    }
  };
  const tasi = (i: number, [x, y]: Kose) =>
    foto && setKoseler((o) => o && (o.map((k, j) => (j === i ? [Math.min(foto.resim.width, Math.max(0, x)), Math.min(foto.resim.height, Math.max(0, y))] : k)) as Koseler));
  const imlec = (e: React.PointerEvent) => {
    if (tasinan.current === null || !foto || !kutu.current) return;
    const r = kutu.current.getBoundingClientRect();
    tasi(tasinan.current, [((e.clientX - r.left) / r.width) * foto.resim.width, ((e.clientY - r.top) / r.height) * foto.resim.height]);
  };
  const [G, Y] = foto ? [foto.resim.width, foto.resim.height] : [1, 1];

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="text-sm font-medium">Plakanın fotoğrafı</legend>
      {!foto && mevcut && (
        // eslint-disable-next-line @next/next/no-img-element -- Storage'daki hazır WebP
        <img src={mevcut} alt="Yayındaki plaka fotoğrafı" className={`max-h-56 w-fit max-w-full border ${CIZGI}`} />
      )}
      <input type="file" aria-label={mevcut ? "Fotoğrafı değiştir" : "Fotoğraf seç"} accept="image/jpeg,image/png,image/webp" onChange={(e) => sec(e.target.files?.[0])} className={DOSYA} />
      <p className={`text-xs ${SOLUK}`}>Plakanın tamamı görünsün, gün ışığında ve flaşsız çekilsin. Eğik çekilmiş olabilir: köşeleri işaretleyince düzelir.</p>
      {hata && (
        <p role="alert" className="text-sm text-[#b3261e] dark:text-[#f2b8b5]">
          {hata}
        </p>
      )}
      {foto && koseler && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div>
            <p className="mb-2 text-sm">Dört noktayı plakanın köşelerine sürükleyin (ya da seçip ok tuşlarıyla).</p>
            <div ref={kutu} onPointerMove={imlec} onPointerUp={() => (tasinan.current = null)} onPointerCancel={() => (tasinan.current = null)} className="relative touch-none select-none">
              {/* eslint-disable-next-line @next/next/no-img-element -- seçilen yerel dosya */}
              <img src={foto.adres} alt="Seçilen fotoğraf" draggable={false} className="block w-full" />
              <svg viewBox={`0 0 ${G} ${Y}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
                <polygon points={koseler.map((k) => k.join()).join(" ")} fill="rgb(43 90 134 / .18)" stroke={gecerli ? "#fff" : "#ff5a4d"} strokeWidth={3} vectorEffect="non-scaling-stroke" />
              </svg>
              {koseler.map(([x, y], i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${i + 1}, ${KOSE_ADI[i]} köşe`}
                  onPointerDown={(e) => {
                    tasinan.current = i;
                    kutu.current?.setPointerCapture(e.pointerId);
                  }}
                  onKeyDown={(e) => {
                    const yon = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
                    if (!yon) return;
                    e.preventDefault();
                    const adim = (e.shiftKey ? 0.02 : 0.003) * G;
                    tasi(i, [x + yon[0] * adim, y + yon[1] * adim]);
                  }}
                  className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-move place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-white"
                  style={{ left: `${(x / G) * 100}%`, top: `${(y / Y) * 100}%` }}
                >
                  <span className="grid size-6 place-items-center rounded-full border-2 border-white bg-[#2b5a86] text-xs font-semibold text-white">{i + 1}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm">Müşterinin göreceği plaka</p>
            {gecerli ? (
              <canvas ref={onizleme} role="img" aria-label="Düzeltilmiş plaka önizlemesi" className="max-w-full" />
            ) : (
              <p role="alert" className="text-sm text-[#b3261e] dark:text-[#f2b8b5]">
                Köşeler çapraz ya da üst üste. 1 sol üst, 2 sağ üst, 3 sağ alt, 4 sol alt olmalı.
              </p>
            )}
            <button type="button" onClick={() => setKoseler((o) => o && dondur(o))} className={`${IKINCIL_DUGME} mt-3 border`}>
              Çeyrek tur döndür
            </button>
            {oran === null && <p className={`mt-2 text-xs ${SOLUK}`}>En ve boyu yazınca önizleme gerçek orana gelir.</p>}
          </div>
        </div>
      )}
    </fieldset>
  );
}
