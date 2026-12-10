"use client";
// Sahip: B. Sihirbaz adım 3 (ürün başına): kılavuz dili, revizyonu, yayın tarihi ve PDF'i.
import { DILLER, DIL_ADI } from "@/modules/kurulum/form";
import { BAGLANTI } from "../../_panel/stil";
import { kilavuzKaydet } from "../eylemler";
import { Alan, DOSYA, Dugmeler, GIRDI, GenelHata, alanAria, useFormGonder } from "./alanlar";

export interface KilavuzMevcut {
  dil: string;
  revizyon: string;
  tarih: string;
  pdf?: string;
}

export function KilavuzFormu({
  firma,
  urun,
  guncelleme,
  mevcut,
  geri,
}: {
  firma: string;
  urun: string;
  guncelleme: string;
  mevcut?: KilavuzMevcut;
  geri: string;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(kilavuzKaydet);
  const h = durum.hatalar;
  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 flex max-w-xl flex-col gap-6">
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <input type="hidden" name="guncelleme" value={guncelleme} />
      <GenelHata durum={durum} />

      <Alan ad="dil" etiket="Kılavuz dili" hata={h.dil}>
        <select {...alanAria("dil", h.dil)} defaultValue={mevcut?.dil ?? "tr"} className={GIRDI}>
          {DILLER.map((d) => (
            <option key={d} value={d}>
              {DIL_ADI[d]}
            </option>
          ))}
        </select>
      </Alan>
      <Alan ad="revizyon" etiket="Revizyon" ipucu="Kılavuzda yazdığı gibi (ör. Rev. 3)." hata={h.revizyon}>
        <input {...alanAria("revizyon", h.revizyon, true)} type="text" defaultValue={mevcut?.revizyon ?? ""} className={GIRDI} />
      </Alan>
      <Alan ad="tarih" etiket="Yayın tarihi" hata={h.tarih}>
        <input {...alanAria("tarih", h.tarih)} type="date" defaultValue={mevcut?.tarih ?? ""} className={GIRDI} />
      </Alan>
      <Alan
        ad="pdf"
        etiket="Kılavuz PDF'i"
        ipucu={mevcut?.pdf ? "Yüklü PDF kalır; yenisini seçerseniz değişir. En çok 50 MB." : "En çok 50 MB."}
        hata={h.pdf}
        ek={
          mevcut?.pdf ? (
            <a href={`/admin/kurulum/pdf?adres=${encodeURIComponent(mevcut.pdf)}`} target="_blank" rel="noreferrer" className={`${BAGLANTI} text-xs underline`}>
              Yüklü PDF&apos;i aç
            </a>
          ) : undefined
        }
      >
        <input {...alanAria("pdf", h.pdf, true)} type="file" accept="application/pdf" className={DOSYA} />
      </Alan>

      <Dugmeler geri={geri} bekliyor={bekliyor} />
    </form>
  );
}
