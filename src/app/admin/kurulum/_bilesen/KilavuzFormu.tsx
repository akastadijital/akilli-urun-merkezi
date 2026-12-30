"use client";
// Sahip: B. Sihirbaz adım 3 (ürün başına): kılavuz dili, revizyonu, yayın tarihi ve PDF'i (Word de seçilebilir, KilavuzDosyasi).
import Link from "next/link";
import { useState } from "react";
import { DILLER, DIL_ADI } from "@/modules/kurulum/form";
import { Uyari } from "../../_panel/Parcalar";
import { BAGLANTI } from "../../_panel/stil";
import { kilavuzKaydet } from "../eylemler";
import { Alan, Dugmeler, GIRDI, GenelHata, alanAria, useFormGonder } from "./alanlar";
import { KilavuzDosyasi } from "./KilavuzDosyasi";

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
  aktarildi = false,
  geri,
  ileri,
}: {
  firma: string;
  urun: string;
  guncelleme: string;
  mevcut?: KilavuzMevcut;
  /** Taslak veritabanında: PDF ve tarih düzeltilebilir, dil ve revizyon değişmez. */
  aktarildi?: boolean;
  geri: string;
  ileri: string;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(kilavuzKaydet);
  const [ceviriyor, setCeviriyor] = useState(false);
  const h = durum.hatalar;
  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 flex max-w-xl flex-col gap-6">
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <input type="hidden" name="guncelleme" value={guncelleme} />
      <GenelHata durum={durum} />
      {aktarildi && (
        <Uyari baslik="Bu kılavuz aktarıldı, henüz yayında değil">
          PDF&apos;i ya da tarihi değiştirirseniz üreticiye gönderdiğiniz onay bağlantısı kapanır; işleme ve kontrol yeniden yapılır,
          elle eklediğiniz uyarılar silinir.
          <Link href={ileri} className={`mt-2 flex min-h-11 items-center underline ${BAGLANTI}`}>
            Değiştirmeden işleme adımına geç
          </Link>
        </Uyari>
      )}

      <Alan ad="dil" etiket="Kılavuz dili" hata={h.dil}>
        <select {...alanAria("dil", h.dil)} defaultValue={mevcut?.dil ?? "tr"} className={GIRDI}>
          {(aktarildi && mevcut ? DILLER.filter((d) => d === mevcut.dil) : DILLER).map((d) => (
            <option key={d} value={d}>
              {DIL_ADI[d]}
            </option>
          ))}
        </select>
      </Alan>
      <Alan ad="revizyon" etiket="Revizyon" ipucu="Kılavuzda yazdığı gibi (ör. Rev. 3)." hata={h.revizyon}>
        <input {...alanAria("revizyon", h.revizyon, true)} type="text" readOnly={aktarildi} defaultValue={mevcut?.revizyon ?? ""} className={GIRDI} />
      </Alan>
      <Alan ad="tarih" etiket="Yayın tarihi" hata={h.tarih}>
        <input {...alanAria("tarih", h.tarih)} type="date" defaultValue={mevcut?.tarih ?? ""} className={GIRDI} />
      </Alan>
      <Alan
        ad="pdf"
        etiket="Kılavuz (PDF ya da Word)"
        ipucu={mevcut?.pdf ? "Yüklü PDF kalır; yenisini seçerseniz değişir. En çok 50 MB." : "En çok 50 MB. Word belgesi (.docx) PDF'e çevrilir."}
        hata={h.pdf}
        ek={
          mevcut?.pdf ? (
            <a href={`/admin/kurulum/pdf?adres=${encodeURIComponent(mevcut.pdf)}`} target="_blank" rel="noreferrer" className={`${BAGLANTI} text-xs underline`}>
              Yüklü PDF&apos;i aç
            </a>
          ) : undefined
        }
      >
        <KilavuzDosyasi hata={h.pdf} mesgul={setCeviriyor} />
      </Alan>

      <Dugmeler geri={geri} bekliyor={bekliyor || ceviriyor} />
    </form>
  );
}
