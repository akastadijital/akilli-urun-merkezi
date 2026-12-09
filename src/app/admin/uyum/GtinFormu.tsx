"use client";
// GS1 GTIN (barkod no): kaydedince GS1 Digital Link adresi (/01/<GTIN14>) ürün sayfasına yönlendirir. Baskıda gizli.
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { ANA_DUGME, GIRDI } from "../kurulum/_bilesen/alanlar";
import { SOLUK } from "../_panel/stil";
import { gtinKaydet, type GtinKayitDurumu } from "./eylemler";

const BOS: GtinKayitDurumu = { adim: "bos" };

export function GtinFormu({ urun, mevcut }: { urun: string; mevcut: string | null }) {
  const [durum, gonder, bekliyor] = useActionState(gtinKaydet, BOS);
  const id = useId();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => gonder(fd));
  };
  const gtin = durum.adim === "tamam" ? durum.gtin : mevcut;
  return (
    <form onSubmit={onSubmit} className="mt-3 print:hidden" aria-busy={bekliyor} data-testid="gtin-formu">
      <input type="hidden" name="urun" value={urun} />
      <label htmlFor={id} className="text-sm font-medium">
        GTIN (GS1 barkod numarası)
      </label>
      <div className="mt-1 flex flex-wrap gap-2">
        <input
          id={id}
          name="gtin"
          defaultValue={mevcut ?? ""}
          placeholder="4006381333931"
          inputMode="numeric"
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
          : gtin
            ? `GS1 Digital Link: <alan adı>/01/${gtin.padStart(14, "0")} (alan adı kararı sonrası kullanılır). Boş bırakıp kaydedersen silinir.`
            : "8, 12, 13 ya da 14 rakam. Barkodu olmayan ürün için boş bırak."}
      </p>
    </form>
  );
}
