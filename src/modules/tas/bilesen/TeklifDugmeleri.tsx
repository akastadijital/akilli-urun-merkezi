"use client";
import { useState } from "react";
import { METIN } from "../metin";
import type { OlcumHedefi } from "../olcum";
import type { Kanallar } from "../teklif";
import type { TasDili } from "../tip";
import { AcilisOlcumu, KanalDugmeleri } from "./Olcum";
import { BIRINCIL, GizlilikBaglantisi, IKINCIL } from "./ortak";

export function TeklifDugmeleri({ dil, kanal, hedef, adres }: { dil: TasDili; kanal: Kanallar; hedef: OlcumHedefi; adres: string }) {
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
      <AcilisOlcumu hedef={hedef} olay="summary" />
      <button type="button" onClick={() => window.print()} className={BIRINCIL}>
        {t.yazdir}
      </button>
      <div className="grid gap-3 sm:auto-cols-fr sm:grid-flow-col">
        <KanalDugmeleri dil={dil} kanal={kanal} hedef={hedef} />
        <button type="button" onClick={paylas} className={IKINCIL}>
          <span aria-live="polite">{kopyalandi ? t.kopyalandi : t.paylas}</span>
        </button>
      </div>
      {!hedef && <p className="text-sm font-semibold">{t.ornekAlici}</p>}
      <p className="text-sm text-(--soluk)">{t.yazdirNotu}</p>
      <GizlilikBaglantisi dil={dil} />
    </div>
  );
}
