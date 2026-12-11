"use client";
// Firmanın servis kanalları: WhatsApp ("Servise ulaşın", konuşma özetiyle) ve e-posta ("basılı kopya iste").
import { startTransition, useActionState, useEffect, useId, useRef, type FormEvent } from "react";
import { ANA_DUGME, GIRDI } from "../../kurulum/_bilesen/alanlar";
import { SOLUK } from "../../_panel/stil";
import { iletisimKaydet, type IletisimKayitDurumu } from "./eylemler";
import { kayitliDegerler } from "./kayitliDegerler";

const BOS: IletisimKayitDurumu = { adim: "bos" };
const HATA = "text-[#b3261e] dark:text-[#f2b8b5]";

export function IletisimFormu({ firma, whatsapp, eposta }: { firma: string; whatsapp: string | null; eposta: string | null }) {
  const [durum, gonder, bekliyor] = useActionState(iletisimKaydet, BOS);
  const id = useId();
  const wRef = useRef<HTMLInputElement>(null);
  const eRef = useRef<HTMLInputElement>(null);
  // Alanlar denetimsiz (hatada yazılan kalsın); kayıttan sonra veritabanına yazılan sade biçimi göster
  // ("+90 500 …" → "905…"), yoksa sayfa yenilenene kadar kaydedilenle görünen farklı olur.
  useEffect(() => {
    const k = kayitliDegerler(durum);
    if (!k) return;
    if (wRef.current) wRef.current.value = k.whatsapp;
    if (eRef.current) eRef.current.value = k.eposta;
  }, [durum]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => gonder(fd));
  };
  const hatalar = durum.adim === "hata" ? (durum.hatalar ?? {}) : {};
  return (
    <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-3" aria-busy={bekliyor} data-testid="iletisim-formu">
      <input type="hidden" name="firma" value={firma} />
      <h2 className="text-base font-semibold">Servis iletişimi</h2>
      <div>
        <label htmlFor={`${id}-w`} className="text-sm font-medium">
          WhatsApp (ülke koduyla)
        </label>
        <input
          ref={wRef}
          id={`${id}-w`}
          name="whatsapp"
          defaultValue={whatsapp ?? ""}
          placeholder="905321234567"
          inputMode="tel"
          autoComplete="off"
          aria-invalid={!!hatalar.whatsapp || undefined}
          aria-describedby={hatalar.whatsapp ? `${id}-wh` : undefined}
          className={`${GIRDI} mt-1 max-w-xs`}
        />
        {hatalar.whatsapp && (
          <p id={`${id}-wh`} className={`mt-1 text-xs ${HATA}`}>
            {hatalar.whatsapp}
          </p>
        )}
      </div>
      <div>
        <label htmlFor={`${id}-e`} className="text-sm font-medium">
          Servis e-postası
        </label>
        <input
          ref={eRef}
          id={`${id}-e`}
          name="eposta"
          type="email"
          defaultValue={eposta ?? ""}
          placeholder="servis@firma.com"
          autoComplete="off"
          aria-invalid={!!hatalar.eposta || undefined}
          aria-describedby={hatalar.eposta ? `${id}-eh` : undefined}
          className={`${GIRDI} mt-1 max-w-sm`}
        />
        {hatalar.eposta && (
          <p id={`${id}-eh`} className={`mt-1 text-xs ${HATA}`}>
            {hatalar.eposta}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
          {bekliyor ? "Kaydediliyor…" : "Kaydet"}
        </button>
        <p className={`text-xs ${durum.adim === "hata" && durum.neden ? HATA : SOLUK}`} role="status">
          {durum.adim === "tamam"
            ? "Kaydedildi. Ürün sayfalarındaki servis bağlantıları güncellendi."
            : durum.adim === "hata" && durum.neden
              ? durum.neden
              : "WhatsApp: ürün sayfasında \"Servise ulaşın\" (konuşma özetiyle). E-posta: basılı kopya isteği ve uyum denetimi."}
        </p>
      </div>
    </form>
  );
}
