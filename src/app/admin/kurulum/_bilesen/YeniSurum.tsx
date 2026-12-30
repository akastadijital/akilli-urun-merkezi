"use client";
// Sahip: A. Yayındaki ürüne yeni kılavuz sürümü: başlat (firma sayfası) ve süren sürümün notu + vazgeçme (sihirbaz).
import { SOLUK, VURGU, ODAK, YUZEY } from "../../_panel/stil";
import { yeniRevizyonAc, yeniRevizyonVazgec } from "../eylemler";
import { GenelHata, IKINCIL_DUGME, useFormGonder } from "./alanlar";

export function YeniSurumDugmesi({ firma, urun, etiket }: { firma: string; urun: string; etiket: string }) {
  const { durum, bekliyor, onSubmit } = useFormGonder(yeniRevizyonAc);
  return (
    <form onSubmit={onSubmit} className="contents">
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <button type="submit" disabled={bekliyor} className={`rounded-[2px] text-left underline-offset-4 hover:underline disabled:opacity-50 ${VURGU} ${ODAK}`}>
        {bekliyor ? "Açılıyor…" : etiket}
      </button>
      {durum.genel && <div className="basis-full"><GenelHata durum={durum} /></div>}
    </form>
  );
}

export function YeniSurumNotu({ firma, urun, guncelleme }: { firma: string; urun: string; guncelleme: string }) {
  const { durum, bekliyor, onSubmit } = useFormGonder(yeniRevizyonVazgec);
  return (
    <form onSubmit={onSubmit} className={`mt-4 flex max-w-3xl flex-col gap-2 rounded-lg px-5 py-3 text-sm print:hidden ${YUZEY}`}>
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <input type="hidden" name="guncelleme" value={guncelleme} />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <p className={`min-w-0 flex-1 basis-72 ${SOLUK}`}>
          Yeni kılavuz sürümü. QR ve adres aynı kalır; yayındaki sürüm üretici yenisini onaylayana kadar açık. Yenisi yayınlanınca aynı dildeki eski sürümün
          çevirileri yayından düşer, yeniden çevrilir.
        </p>
        <button type="submit" disabled={bekliyor} className={IKINCIL_DUGME}>
          {bekliyor ? "Kapatılıyor…" : "Vazgeç"}
        </button>
      </div>
      <GenelHata durum={durum} />
    </form>
  );
}
