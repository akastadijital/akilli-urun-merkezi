"use client";
import { useState } from "react";
import { METIN } from "../metin";
import type { TasDili } from "../tip";
import { BIRINCIL, IKINCIL } from "./ortak";

export function TeklifDugmeleri({ dil, whatsapp, eposta, adres }: { dil: TasDili; whatsapp: string; eposta: string; adres: string }) {
  const t = METIN[dil];
  const [kopyalandi, setKopyalandi] = useState(false);
  const paylas = async () => {
    if (navigator.share) {
      // Kullanıcı paylaşımdan vazgeçerse hata sayılmaz.
      await navigator.share({ url: adres, title: document.title }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(adres).then(() => setKopyalandi(true), () => {});
  };
  return (
    <div className="yazdirma flex flex-col gap-3">
      <button type="button" onClick={() => window.print()} className={BIRINCIL}>
        {t.yazdir}
      </button>
      <div className="grid gap-3 sm:grid-cols-3">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={IKINCIL}>
          {t.whatsapp}
        </a>
        <a href={eposta} className={IKINCIL}>
          {t.eposta}
        </a>
        <button type="button" onClick={paylas} className={IKINCIL}>
          <span aria-live="polite">{kopyalandi ? t.kopyalandi : t.paylas}</span>
        </button>
      </div>
      <p className="text-sm text-(--soluk)">{t.yazdirNotu}</p>
    </div>
  );
}
