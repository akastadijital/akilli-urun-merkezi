"use client";
// AB uygunluk beyanı PDF'i: yükle (varsa değiştirir) ya da kaldır. Ürün sayfasında "AB uygunluk beyanı" bağlantısı olur. Baskıda gizli.
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { ANA_DUGME, DOSYA, IKINCIL_DUGME } from "../kurulum/_bilesen/alanlar";
import { SOLUK } from "../_panel/stil";
import { beyanKaydet, type BeyanKayitDurumu } from "./eylemler";

const BOS: BeyanKayitDurumu = { adim: "bos" };

export function BeyanFormu({ urun, mevcut }: { urun: string; mevcut: string | null }) {
  const [durum, gonder, bekliyor] = useActionState(beyanKaydet, BOS);
  const id = useId();
  const adres = durum.adim === "tamam" ? durum.adres : mevcut;
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const gonderen = (e.nativeEvent as SubmitEvent).submitter;
    if (gonderen?.getAttribute("value") === "1") fd.set("kaldir", "1");
    startTransition(() => gonder(fd));
  };
  return (
    <form onSubmit={onSubmit} className="mt-3 print:hidden" aria-busy={bekliyor} data-testid="beyan-formu">
      <input type="hidden" name="urun" value={urun} />
      <label htmlFor={id} className="text-sm font-medium">
        AB uygunluk beyanı (PDF)
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input id={id} name="beyan" type="file" accept="application/pdf" aria-describedby={`${id}-i`} className={`${DOSYA} max-w-xs flex-1`} />
        <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
          {bekliyor ? "Yükleniyor…" : adres ? "Değiştir" : "Yükle"}
        </button>
        {adres && (
          <button type="submit" name="kaldir" value="1" disabled={bekliyor} className={IKINCIL_DUGME}>
            Kaldır
          </button>
        )}
      </div>
      <p id={`${id}-i`} className={`mt-1 text-xs ${SOLUK}`} role={durum.adim === "bos" ? undefined : "status"}>
        {durum.adim === "hata" ? (
          durum.neden
        ) : adres ? (
          <>
            {durum.adim === "tamam" ? "Kaydedildi. " : ""}
            <a href={adres} target="_blank" rel="noopener" className="underline">
              Yüklü beyanı aç
            </a>
            ; ürün sayfasında bağlantı görünür.
          </>
        ) : durum.adim === "tamam" ? (
          "Kaldırıldı; ürün sayfasında bağlantı görünmez."
        ) : (
          "Üreticinin imzalı beyanı, PDF, en çok 50 MB."
        )}
      </p>
    </form>
  );
}
