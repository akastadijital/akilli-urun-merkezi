"use client";
// Sahip: A. Firmanın kendi alan adı: kaydet, DNS yönergesi, bağlantı denetimi.
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { ANA_DUGME, GIRDI, IKINCIL_DUGME } from "../../kurulum/_bilesen/alanlar";
import { MUREKKEP, SOLUK } from "../../_panel/stil";
import { alanAdiDogrula, alanAdiKaydet, type AlanAdiDurumu } from "./alan-adi-eylemleri";

const BOS: AlanAdiDurumu = { adim: "bos" };
const HATA = "text-[#b3261e] dark:text-[#f2b8b5]";

const Mesaj = ({ d }: { d: AlanAdiDurumu }) =>
  d.adim === "bos" ? null : (
    <p role={d.adim === "hata" ? "alert" : "status"} className={`text-sm ${d.adim === "hata" ? HATA : SOLUK}`}>
      {d.adim === "hata" ? d.neden : d.metin}
    </p>
  );

export function AlanAdiFormu({ firma, alan, dogrulandi, siteAlani }: { firma: string; alan: string | null; dogrulandi: boolean; siteAlani: string | null }) {
  const [kayit, kaydet, kaydediliyor] = useActionState(alanAdiKaydet, BOS);
  const [denetim, dogrula, denetleniyor] = useActionState(alanAdiDogrula, BOS);
  const id = useId();
  const gonder = (f: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => f(fd));
  };
  return (
    <div className="mt-6 flex flex-col gap-3" data-testid="alan-adi">
      <h2 className="text-base font-semibold">Müşterinin alan adı</h2>
      <form onSubmit={gonder(kaydet)} className="flex flex-col gap-3" aria-busy={kaydediliyor}>
        <input type="hidden" name="firma" value={firma} />
        <div>
          <label htmlFor={id} className="text-sm font-medium">
            Alan adı (isteğe bağlı)
          </label>
          <input id={id} name="alan" defaultValue={alan ?? ""} placeholder="qr.firma.com" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${GIRDI} mt-1 max-w-sm`} />
        </div>
        {kayit.adim === "hata" && kayit.onayGerek && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" name="degistir" value="evet" className="size-5" />
            Basılı etiketlerin açılmayacağını biliyorum
          </label>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={kaydediliyor} className={ANA_DUGME}>
            {kaydediliyor ? "Kaydediliyor…" : "Kaydet"}
          </button>
          <Mesaj d={kayit} />
        </div>
      </form>
      {alan && (
        <form onSubmit={gonder(dogrula)} className="flex flex-col gap-3" aria-busy={denetleniyor}>
          <input type="hidden" name="firma" value={firma} />
          <p className={`max-w-prose text-sm ${MUREKKEP}`}>
            {dogrulandi
              ? `Çalışıyor: https://${alan}. Yeni QR etiketleri bu adresi taşır.`
              : `Denetlenmedi: QR etiketleri hâlâ ${siteAlani ?? "site"} adresini taşır.`}
          </p>
          {!dogrulandi && (
            <ol className={`max-w-prose list-decimal pl-5 text-sm ${SOLUK}`}>
              <li>Barındırma panelinde siteye {alan} alan adını ekleyin (sertifika orada verilir).</li>
              <li>
                Müşterinin DNS panelinde CNAME kaydı: {alan} → {siteAlani ?? "sitenin adresi (SITE_URL tanımlı değil)"}.
              </li>
              <li>Bağlantıyı denetleyin.</li>
            </ol>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={denetleniyor} className={`${IKINCIL_DUGME} border`}>
              {denetleniyor ? "Denetleniyor…" : "Bağlantıyı denetle"}
            </button>
            <Mesaj d={denetim} />
          </div>
        </form>
      )}
    </div>
  );
}
