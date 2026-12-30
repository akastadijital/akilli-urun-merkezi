"use client";
// Makinenin en, boy ve yükseklik çizgileri: uçlar modele bağlı noktalardır, kamera döndükçe çizgiler izler.
import { useEffect, useRef, type RefObject } from "react";
import type { SayfaDili } from "../../lib/types";
import { KONTROL_METNI } from "./kontrol-metni";
import { olcuMetni, type Olculer } from "./olcu";

type Sorgu = HTMLElement & { queryHotspot(ad: string): { canvasPosition: { x: number; y: number } } | null };
const KENARLAR = [
  ["a", "b", "en"],
  ["b", "c", "derinlik"],
  ["c", "d", "yukseklik"],
] as const;
/** Bu kadar pikselden kısa görünen çizginin (ör. önden bakınca derinlik) yazısı gizlenir: üst üste binmesin. */
const ASGARI_PX = 26;

export function OlcuCizgileri({ mv, olculer, dil }: { mv: RefObject<HTMLElement | null>; olculer: Olculer; dil: SayfaDili }) {
  const kok = useRef<HTMLDivElement>(null);
  const metin = olcuMetni(olculer, dil);
  const t = KONTROL_METNI[dil];

  useEffect(() => {
    let kare = 0;
    const ciz = () => {
      kare = requestAnimationFrame(ciz);
      const el = mv.current as Sorgu | null;
      const k = kok.current;
      if (!el || !k) return;
      KENARLAR.forEach(([bas, son, ad]) => {
        const p = el.queryHotspot(`hotspot-olcu-${bas}`)?.canvasPosition;
        const q = el.queryHotspot(`hotspot-olcu-${son}`)?.canvasPosition;
        const cizgi = k.querySelector<SVGLineElement>(`[data-cizgi="${ad}"]`);
        const yazi = k.querySelector<HTMLElement>(`[data-yazi="${ad}"]`);
        if (!p || !q || !cizgi || !yazi) return;
        for (const [oz, v] of [["x1", p.x], ["y1", p.y], ["x2", q.x], ["y2", q.y]] as const) cizgi.setAttribute(oz, v.toFixed(1));
        // Yazı kutunun içinde kalır.
        const [g, y] = [k.clientWidth, k.clientHeight];
        const pay = yazi.offsetWidth / 2 + 4;
        const x = Math.min(g - pay, Math.max(pay, (p.x + q.x) / 2));
        yazi.style.transform = `translate(${x.toFixed(1)}px, ${Math.min(y - 14, Math.max(14, (p.y + q.y) / 2)).toFixed(1)}px) translate(-50%, -50%)`;
        yazi.style.visibility = Math.hypot(p.x - q.x, p.y - q.y) < ASGARI_PX ? "hidden" : "visible";
      });
    };
    ciz();
    return () => cancelAnimationFrame(kare);
  }, [mv, olculer]);

  return (
    <div ref={kok} dir="ltr" data-testid="3d-olculer" className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg aria-hidden className="absolute inset-0 size-full">
        {KENARLAR.map(([, , ad]) => (
          <line key={ad} data-cizgi={ad} stroke="#2563d9" strokeWidth={1.75} strokeLinecap="round" />
        ))}
      </svg>
      {KENARLAR.map(([, , ad]) => (
        <span
          key={ad}
          aria-hidden
          data-yazi={ad}
          className="absolute top-0 left-0 rounded bg-accent px-1.5 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap text-white"
          style={{ visibility: "hidden" }}
        >
          {metin[ad]}
        </span>
      ))}
      <p role="status" dir={dil === "ar" ? "rtl" : "ltr"} className="absolute inset-x-2 top-2 rounded-md bg-ink/85 px-2 py-1.5 text-center text-xs text-white">
        {KENARLAR.map(([, , ad], i) => (
          <span key={ad} className="whitespace-nowrap">
            {i > 0 && " × "}
            {t[ad]} <strong dir="ltr">{metin[ad]}</strong>
          </span>
        ))}
      </p>
    </div>
  );
}
