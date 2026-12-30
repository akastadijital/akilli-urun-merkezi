"use client";
import { startTransition, useActionState } from "react";
import { ANA_DUGME } from "../_panel/stil";
import { BOS } from "./durum";
import { tasFirmaKaydet } from "./eylemler";
import { Alan, Mesaj, Secim } from "./ortak";
import type { PanelFirmasi } from "./veri";

export function FirmaFormu({ firma }: { firma?: Omit<PanelFirmasi, "stone_slabs"> }) {
  const [durum, kaydet, bekliyor] = useActionState(tasFirmaKaydet, BOS);
  return (
    <form
      className="mt-4 flex max-w-xl flex-col gap-4"
      aria-busy={bekliyor}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => kaydet(fd));
      }}
    >
      {firma && <input type="hidden" name="firma" value={firma.slug} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Alan ad="ad" etiket="Firma adı" defaultValue={firma?.name} required maxLength={120} />
        {firma ? (
          <Alan ad="adres" etiket="Adres (QR'da, değişmez)" value={`/tas/${firma.slug}`} readOnly />
        ) : (
          <Alan ad="adres" etiket="Adres (sonradan değişmez)" placeholder="ege-mermer" maxLength={80} autoCapitalize="none" spellCheck={false} ipucu="Boş bırakırsanız firma adından yapılır." />
        )}
        <Alan ad="whatsapp" etiket="WhatsApp (ülke koduyla)" defaultValue={firma?.whatsapp ?? ""} inputMode="tel" ipucu="Teklif istekleri buraya gider." />
        <Alan ad="eposta" etiket="E-posta" defaultValue={firma?.email ?? ""} inputMode="email" />
        <Secim ad="para" etiket="Fiyatların para birimi" defaultValue={firma?.currency ?? "USD"} secenekler={[["USD", "USD"], ["EUR", "EUR"]]} />
      </div>
      {firma && (
        <label className="flex min-h-11 items-center gap-3 text-[15px]">
          <input type="checkbox" name="yayinda" value="evet" defaultChecked={firma.published} className="size-5" />
          Showroom yayında (kapalıyken hiçbir plaka sayfası açılmaz)
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
          {bekliyor ? "Kaydediliyor…" : firma ? "Kaydet" : "Firmayı ekle"}
        </button>
        <Mesaj d={durum} />
      </div>
    </form>
  );
}
