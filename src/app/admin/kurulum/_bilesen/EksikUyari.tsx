"use client";
// Sahip: B. Sihirbaz adım 5: uyarısız tehlikeli adımlar (yayın öncesi eksik uyarı denetimi, kararlar.md 2026-12-10).
// Her adım için ya uyarı kılavuza eklenir ("⚠ EK UYARI:" satırı; üretici onay sayfasında ayrıca görür) ya da
// "Gerek yok" işaretlenir. İşaret kutusu ana kontrol formuna (form özniteliğiyle) bağlıdır: Devam her adımı ister.
import type { KontrolMaddesi } from "@/modules/kurulum/akis";
import { MUREKKEP, ODAK, SOLUK } from "../../_panel/stil";
import { eksikUyariEkle, eksikUyariOner } from "../eylemler";
import { GenelHata, GIRDI, IKINCIL_DUGME, useFormGonder } from "./alanlar";

const TUR_ADI: Record<string, string> = {
  sicak: "sıcak yüzey",
  elektrik: "elektrik",
  hareketli: "hareketli parça",
  basinc: "basınç",
  kimyasal: "kimyasal",
  emniyet: "emniyet donanımı",
};

type Ortak = { firma: string; urun: string; guncelleme: string };

/** Tüm adımlar için yapay zekâdan öneri (kılavuza bir şey eklemez; öneri kutulara dolar). */
export function OneriAl({ firma, urun, guncelleme, var: oneriVar }: Ortak & { var: boolean }) {
  const { durum, bekliyor, onSubmit } = useFormGonder(eksikUyariOner);
  return (
    <form onSubmit={onSubmit} noValidate className="mt-3 flex flex-col gap-2">
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <input type="hidden" name="guncelleme" value={guncelleme} />
      <GenelHata durum={durum} />
      <div>
        <button type="submit" disabled={bekliyor} className={IKINCIL_DUGME}>
          {bekliyor ? "Yapay zekâ değerlendiriyor…" : oneriVar ? "Önerileri yenile" : "Yapay zekâdan uyarı önerisi al"}
        </button>
      </div>
    </form>
  );
}

/** Bir uyarısız adım: talimat, (varsa) öneri, uyarı metni + "Uyarıyı kılavuza ekle", ana formdaki "Gerek yok" kutusu. */
export function EksikUyariMaddesi({
  firma,
  urun,
  guncelleme,
  madde,
  formId,
  secili,
  degistir,
}: Ortak & {
  madde: KontrolMaddesi;
  formId: string;
  secili: boolean;
  degistir: (acik: boolean) => void;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(eksikUyariEkle);
  const oneri = madde.eksik?.oneri;
  const alan = `uyari-${madde.anahtar}`;
  const turler = (madde.eksik?.turler ?? []).map((t) => TUR_ADI[t] ?? t).join(", ");
  return (
    <li className="min-w-0 py-4">
      <p className={`font-medium break-words ${MUREKKEP}`}>
        <span className="mr-2 rounded bg-[#8a5a00] px-1.5 py-0.5 text-xs font-semibold text-white">UYARISIZ</span>
        {madde.baslik}
        {madde.sayfa && <span className={`ml-2 text-sm font-normal ${SOLUK}`}>s. {madde.sayfa}</span>}
      </p>
      <p className={`mt-1 text-sm break-words ${MUREKKEP}`}>
        <span className={SOLUK}>Talimat: </span>“{madde.ayrinti}”
      </p>
      {turler && <p className={`mt-1 text-sm ${SOLUK}`}>Olası tehlike: {turler}</p>}
      {oneri && (
        <p className={`mt-2 text-sm break-words ${SOLUK}`}>
          Yapay zekâ: {oneri.gerekli ? "uyarı gerekli" : "uyarı gerekmez"}
          {oneri.gerekce ? ` (${oneri.gerekce})` : ""}
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-3 flex flex-col gap-2">
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <input type="hidden" name="guncelleme" value={guncelleme} />
        <input type="hidden" name="anahtar" value={madde.anahtar} />
        <GenelHata durum={durum} />
        <label htmlFor={alan} className={`text-sm font-medium ${MUREKKEP}`}>
          Eklenecek uyarı (kılavuz dilinde)
        </label>
        <textarea
          id={alan}
          name="uyari"
          rows={2}
          maxLength={300}
          defaultValue={oneri?.gerekli ? oneri.uyari : ""}
          aria-invalid={durum.hatalar?.uyari ? true : undefined}
          className={GIRDI}
        />
        <div>
          <button type="submit" disabled={bekliyor} className={IKINCIL_DUGME}>
            {bekliyor ? "Ekleniyor…" : "Uyarıyı kılavuza ekle"}
          </button>
        </div>
      </form>
      <label className={`mt-2 inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm ${MUREKKEP}`}>
        <input
          type="checkbox"
          form={formId}
          name="kontrol"
          value={madde.anahtar}
          checked={secili}
          onChange={(e) => degistir(e.target.checked)}
          className={`size-5 shrink-0 accent-[#2b5a86] ${ODAK}`}
        />
        Gerek yok (gözden geçirildi)
      </label>
    </li>
  );
}
