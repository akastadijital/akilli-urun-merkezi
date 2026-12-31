"use client";
// Sahip: A. Eskiyen plakalar ve "Bugün doğrulandı".
import { startTransition, useActionState } from "react";
import { ANA_DUGME, AYRAC, CIZGI, SOLUK } from "../_panel/stil";
import { BOS } from "./durum";
import { tasDogrula } from "./eylemler";
import { Alan, Mesaj, Secim } from "./ortak";

export interface DogrulamaSatiri {
  deger: string;
  ad: string;
  bilgi: string;
  eski: string;
}

export function DogrulamaFormu({ firma, satirlar }: { firma: string; satirlar: DogrulamaSatiri[] }) {
  const [durum, kaydet, bekliyor] = useActionState(tasDogrula, BOS);
  return (
    <form
      className="mt-3 flex max-w-3xl flex-col gap-4"
      aria-busy={bekliyor}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => kaydet(fd));
      }}
    >
      <input type="hidden" name="firma" value={firma} />
      <ul className={`divide-y border-y ${AYRAC} ${CIZGI}`}>
        {satirlar.map((s) => (
          <li key={s.deger}>
            <label className="flex min-h-11 items-start gap-3 py-2.5 text-[15px]">
              <input type="checkbox" name="plaka" value={s.deger} className="mt-0.5 size-5 shrink-0" />
              <span className="min-w-0">
                <span className="font-medium break-words">{s.ad}</span> <span className="block text-sm">{s.bilgi}</span>
                <span className={`block text-sm ${SOLUK}`}>{s.eski}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <Secim ad="ne" etiket="Doğrulanan" defaultValue="ikisi" secenekler={[["ikisi", "Stok ve fiyat"], ["stok", "Yalnız stok"], ["fiyat", "Yalnız fiyat"]]} />
        <Alan ad="kaynak" etiket="Kim, nasıl doğruladı" required maxLength={500} ipucu="Ör. Ali Bey, telefon. Yalnız ihracatçıya bugün sorduysanız kullanın." />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
          {bekliyor ? "Kaydediliyor…" : "Bugün doğrulandı"}
        </button>
        <Mesaj d={durum} />
      </div>
    </form>
  );
}
