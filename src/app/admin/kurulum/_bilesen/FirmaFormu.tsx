"use client";
// Sahip: B. Sihirbaz adım 1: firma unvanı, kalıcı adres (/c/<slug>, unvandan önerilir), logo, servis kanalları.
// İstemci yalnızca adres önerir; tüm denetim sunucu eyleminde (firmaKaydet).
import Link from "next/link";
import { useState } from "react";
import { slugOner } from "@/modules/kurulum/adres";
import { BAGLANTI, SOLUK } from "../../_panel/stil";
import { firmaKaydet } from "../eylemler";
import { Alan, DOSYA, Dugmeler, GIRDI, GenelHata, Kilitli, alanAria, useFormGonder } from "./alanlar";

export interface FirmaFormuMevcut {
  slug: string;
  ad: string;
  logo?: string;
  whatsapp?: string;
  eposta?: string;
  kilitli: boolean;
  guncelleme: string;
}

export function FirmaFormu({ canli, kapali, mevcut }: { canli: boolean; kapali?: boolean; mevcut?: FirmaFormuMevcut }) {
  const { durum, bekliyor, onSubmit } = useFormGonder(firmaKaydet);
  const [ad, setAd] = useState(mevcut?.ad ?? "");
  const [slug, setSlug] = useState(mevcut?.slug ?? "");
  // Adres elle değiştirilince öneri durur; yeni kurulumda boşsa öneri yeniden başlar.
  const [elle, setElle] = useState(!!mevcut);
  const kilitli = !!mevcut?.kilitli;
  const h = durum.hatalar;

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 flex max-w-xl flex-col gap-6">
      {mevcut && (
        <>
          <input type="hidden" name="onceki" value={mevcut.slug} />
          <input type="hidden" name="guncelleme" value={mevcut.guncelleme} />
        </>
      )}
      <GenelHata durum={durum} />

      <Alan
        ad="ad"
        etiket="Firma unvanı"
        ipucu={kilitli ? "İlk ürün aktarıldı; unvan artık değişmez." : undefined}
        hata={h.ad}
        ek={kilitli ? <Kilitli /> : undefined}
      >
        <input
          {...alanAria("ad", h.ad, kilitli)}
          type="text"
          autoComplete="organization"
          readOnly={kilitli}
          value={ad}
          onChange={(e) => {
            setAd(e.target.value);
            if (!elle && !kilitli) setSlug(slugOner(e.target.value));
          }}
          className={GIRDI}
        />
      </Alan>

      <Alan
        ad="slug"
        etiket="Kalıcı adres"
        ipucu={kilitli ? "İlk ürün aktarıldı; adres artık değişmez." : "QR'daki firma adresi. İlk ürün aktarılınca kilitlenir."}
        hata={h.slug}
        ek={kilitli ? <Kilitli /> : undefined}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden className={`shrink-0 text-[15px] ${SOLUK}`}>
            /c/
          </span>
          <input
            {...alanAria("slug", h.slug, true)}
            type="text"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            readOnly={kilitli}
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setElle(e.target.value !== "");
            }}
            className={GIRDI}
          />
        </div>
      </Alan>
      {durum.varOlan && (
        <p className="-mt-3 text-sm">
          Bu firma zaten var —{" "}
          <Link href={`/admin/kurulum/${durum.varOlan}`} className={`${BAGLANTI} underline`}>
            ürün ekle
          </Link>
        </p>
      )}

      <Alan
        ad="logo"
        etiket="Logo"
        ipucu={mevcut?.logo ? "Yüklü logo kalır; yenisini seçerseniz değişir. PNG, JPG, WebP ya da SVG, en çok 5 MB." : "Gerekli. PNG, JPG, WebP ya da SVG, en çok 5 MB."}
        hata={h.logo}
      >
        <div className="flex min-w-0 items-center gap-4">
          {mevcut?.logo && (
            // SVG de olabilir: yalnızca <img> ile gösterilir (betik çalışmaz).
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mevcut.logo} alt="Yüklü logo" className="size-12 shrink-0 rounded-md object-contain" />
          )}
          <input
            {...alanAria("logo", h.logo, true)}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className={DOSYA}
          />
        </div>
      </Alan>

      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className="text-sm font-medium">Servis kanalı</legend>
        <p className={`text-xs ${SOLUK}`}>
          {canli ? "Canlıda en az biri gerekli." : "Test ortamında boş bırakılabilir."} Son kullanıcı servise buradan ulaşır.
        </p>
        <Alan ad="whatsapp" etiket="WhatsApp" ipucu="Ülke koduyla, yalnızca rakam (ör. 905321234567)." hata={h.whatsapp}>
          <input
            {...alanAria("whatsapp", h.whatsapp, true)}
            type="text"
            inputMode="numeric"
            defaultValue={mevcut?.whatsapp ?? ""}
            className={GIRDI}
          />
        </Alan>
        <Alan ad="eposta" etiket="E-posta" hata={h.eposta}>
          <input {...alanAria("eposta", h.eposta)} type="email" defaultValue={mevcut?.eposta ?? ""} className={GIRDI} />
        </Alan>
      </fieldset>

      <Dugmeler geri="/admin/firmalar" bekliyor={bekliyor} kapali={kapali} />
    </form>
  );
}
