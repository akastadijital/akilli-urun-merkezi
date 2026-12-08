"use client";
// Ürünün satıldığı pazarların dilleri: "tr, de, fr". Kaydedince uyum denetimi yeniden hesaplanır. Baskıda gizli.
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { ANA_DUGME, GIRDI } from "../kurulum/_bilesen/alanlar";
import { SOLUK } from "../_panel/stil";
import { hedefDilleriKaydet, type DilKayitDurumu } from "./eylemler";

const BOS: DilKayitDurumu = { adim: "bos" };

export function HedefDilFormu({ urun, mevcut }: { urun: string; mevcut: string[] }) {
  const [durum, gonder, bekliyor] = useActionState(hedefDilleriKaydet, BOS);
  const id = useId();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => gonder(fd));
  };
  return (
    <form onSubmit={onSubmit} className="mt-3 print:hidden" aria-busy={bekliyor} data-testid="hedef-dil-formu">
      <input type="hidden" name="urun" value={urun} />
      <label htmlFor={id} className="text-sm font-medium">
        Satıldığı pazarların dilleri
      </label>
      <div className="mt-1 flex flex-wrap gap-2">
        <input
          id={id}
          name="diller"
          defaultValue={mevcut.join(", ")}
          placeholder="tr, de, fr"
          autoComplete="off"
          aria-invalid={durum.adim === "hata" || undefined}
          aria-describedby={`${id}-i`}
          className={`${GIRDI} max-w-xs flex-1`}
        />
        <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
          {bekliyor ? "Kaydediliyor…" : "Kaydet"}
        </button>
      </div>
      <p id={`${id}-i`} className={`mt-1 text-xs ${SOLUK}`} role={durum.adim === "bos" ? undefined : "status"}>
        {durum.adim === "hata"
          ? durum.neden
          : durum.adim === "tamam"
            ? durum.diller.length > 0
              ? `Kaydedildi: ${durum.diller.join(", ")}.`
              : "Kaydedildi: hedef pazar bilinmiyor."
            : "İki harfli ISO kodları (tr, en, de, fr…). Boş bırakılırsa hedef pazar bilinmiyor sayılır."}
      </p>
    </form>
  );
}
