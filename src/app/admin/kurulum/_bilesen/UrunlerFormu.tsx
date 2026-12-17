"use client";
// Sahip: B. Sihirbaz adım 2: firmanın ürünleri (ad, model zorunlu; seri aralığı, fotoğraf isteğe bağlı; /p/<slug>).
// Alan adları sıraya göre "urunler.<i>.<alan>"; "onceki" satırın taslaktaki adresi (verisi korunur).
import { useState } from "react";
import { slugOner } from "@/modules/kurulum/adres";
import { CIZGI, H2, ODAK, SOLUK, VURGU } from "../../_panel/stil";
import { urunleriKaydet } from "../eylemler";
import { Alan, DOSYA, Dugmeler, GIRDI, GenelHata, Kilitli, alanAria, useFormGonder } from "./alanlar";

export interface UrunSatiriMevcut {
  slug: string;
  ad: string;
  model: string;
  seri?: string;
  foto?: string;
  kilitli: boolean;
}

interface Satir extends UrunSatiriMevcut {
  id: number;
  onceki: string;
  elle: boolean;
}

let sayac = 0;
const yeniSatir = (): Satir => ({ id: ++sayac, onceki: "", slug: "", ad: "", model: "", kilitli: false, elle: false });

export function UrunlerFormu({
  firma,
  guncelleme,
  urunler,
  geri,
}: {
  firma: string;
  guncelleme: string;
  urunler: UrunSatiriMevcut[];
  geri: string;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(urunleriKaydet);
  const [satirlar, setSatirlar] = useState<Satir[]>(() =>
    urunler.length ? urunler.map((u) => ({ ...u, id: ++sayac, onceki: u.slug, elle: true })) : [yeniSatir()],
  );
  const h = durum.hatalar;
  const degistir = (id: number, d: Partial<Satir>) =>
    setSatirlar((l) =>
      l.map((s) => {
        if (s.id !== id) return s;
        const y = { ...s, ...d };
        // Adres modelden (yoksa addan) önerilir; elle yazılınca öneri durur.
        if (!y.elle && !y.kilitli && ("ad" in d || "model" in d)) y.slug = slugOner(y.model || y.ad);
        return y;
      }),
    );

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 flex max-w-xl flex-col gap-6">
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="guncelleme" value={guncelleme} />
      <GenelHata durum={durum} />
      {h.urunler && (
        <p role="alert" className="text-sm text-[#b3261e] dark:text-[#f2b8b5]">
          {h.urunler}
        </p>
      )}

      {satirlar.map((s, i) => {
        const k = (alan: string) => `urunler.${i}.${alan}`;
        return (
          <fieldset key={s.id} className={`flex min-w-0 flex-col gap-4 border-t pt-6 first-of-type:border-t-0 first-of-type:pt-0 ${CIZGI}`}>
            <legend className="sr-only">Ürün {i + 1}</legend>
            <div className="flex items-baseline justify-between gap-3">
              <p aria-hidden className={H2}>
                Ürün {i + 1}
              </p>
              {!s.kilitli && (
                <button
                  type="button"
                  onClick={() => setSatirlar((l) => l.filter((x) => x.id !== s.id))}
                  className={`min-h-11 rounded-md px-2 text-sm ${SOLUK} hover:underline ${ODAK}`}
                >
                  Ürünü çıkar
                </button>
              )}
            </div>
            <input type="hidden" name={k("onceki")} value={s.onceki} />
            <Alan
              ad={k("ad")}
              etiket="Ürün adı"
              ipucu={s.kilitli ? "Ürün aktarıldı; ad, model ve seri aralığı artık buradan değişmez." : undefined}
              hata={h[k("ad")]}
            >
              <input
                {...alanAria(k("ad"), h[k("ad")], s.kilitli)}
                type="text"
                readOnly={s.kilitli}
                value={s.ad}
                onChange={(e) => degistir(s.id, { ad: e.target.value })}
                className={GIRDI}
              />
            </Alan>
            <Alan ad={k("model")} etiket="Model" hata={h[k("model")]}>
              <input
                {...alanAria(k("model"), h[k("model")])}
                type="text"
                readOnly={s.kilitli}
                value={s.model}
                onChange={(e) => degistir(s.id, { model: e.target.value })}
                className={GIRDI}
              />
            </Alan>
            <Alan ad={k("seri")} etiket="Seri numarası aralığı (isteğe bağlı)" hata={h[k("seri")]}>
              <input
                {...alanAria(k("seri"), h[k("seri")])}
                type="text"
                readOnly={s.kilitli}
                value={s.seri ?? ""}
                onChange={(e) => degistir(s.id, { seri: e.target.value })}
                className={GIRDI}
              />
            </Alan>
            <Alan
              ad={k("slug")}
              etiket="Kalıcı adres"
              ipucu={s.kilitli ? "Ürün aktarıldı; adres artık değişmez." : "QR'daki ürün adresi. Ürün aktarılınca kilitlenir."}
              hata={h[k("slug")]}
              ek={s.kilitli ? <Kilitli /> : undefined}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden className={`shrink-0 text-[15px] ${SOLUK}`}>
                  /p/
                </span>
                <input
                  {...alanAria(k("slug"), h[k("slug")], true)}
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  readOnly={s.kilitli}
                  value={s.slug}
                  onChange={(e) => degistir(s.id, { slug: e.target.value, elle: e.target.value !== "" })}
                  className={GIRDI}
                />
              </div>
            </Alan>
            <Alan
              ad={k("foto")}
              etiket="Fotoğraf (isteğe bağlı)"
              ipucu={s.foto ? "Yüklü fotoğraf kalır; yenisini seçerseniz değişir." : "PNG, JPG, WebP ya da SVG, en çok 5 MB."}
              hata={h[k("foto")]}
            >
              <div className="flex min-w-0 items-center gap-4">
                {s.foto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.foto} alt="Yüklü fotoğraf" className="size-12 shrink-0 rounded-md object-cover" />
                )}
                <input
                  {...alanAria(k("foto"), h[k("foto")], true)}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className={DOSYA}
                />
              </div>
            </Alan>
          </fieldset>
        );
      })}

      <button
        type="button"
        onClick={() => setSatirlar((l) => [...l, yeniSatir()])}
        className={`min-h-11 self-start rounded-md px-2 text-[15px] font-medium ${VURGU} hover:underline ${ODAK}`}
      >
        + Ürün ekle
      </button>

      <Dugmeler geri={geri} bekliyor={bekliyor} />
    </form>
  );
}
