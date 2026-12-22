"use client";
// Sahip: A. Firmanın bayileri: ekle, düzenle, kapat; bağlantı ve QR. Üreticinin satış bildirimi adresi.
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { dilAdi, sayfaDilleri } from "@/lib/i18n";
import type { BayiSatiri } from "@/modules/bayi/panel";
import { ANA_DUGME, GIRDI, IKINCIL_DUGME } from "../../kurulum/_bilesen/alanlar";
import { AYRAC, CIZGI, MUREKKEP, ODAK, SOLUK, VURGU } from "../../_panel/stil";
import { bayiKaydet, satisAdresiKaydet, type BayiDurumu } from "./bayi-eylemleri";

const BOS: BayiDurumu = { adim: "bos" };
const HATA = "text-[#b3261e] dark:text-[#f2b8b5]";

const Mesaj = ({ d }: { d: BayiDurumu }) =>
  d.adim === "bos" ? null : (
    <p role={d.adim === "hata" ? "alert" : "status"} className={`text-sm ${d.adim === "hata" ? HATA : SOLUK}`}>
      {d.adim === "hata" ? d.neden : d.metin}
    </p>
  );

const gonder = (f: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  startTransition(() => f(fd));
};

function Alan({ ad, etiket, ...girdi }: { ad: string; etiket: string } & React.ComponentProps<"input">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {etiket}
      </label>
      <input id={id} name={ad} autoComplete="off" className={`${GIRDI} mt-1`} {...girdi} />
    </div>
  );
}

function BayiFormu({ firma, bayi }: { firma: string; bayi?: BayiSatiri }) {
  const [durum, kaydet, bekliyor] = useActionState(bayiKaydet, BOS);
  const dilId = useId();
  return (
    <form onSubmit={gonder(kaydet)} className="mt-3 flex max-w-xl flex-col gap-3" aria-busy={bekliyor}>
      <input type="hidden" name="firma" value={firma} />
      {bayi && <input type="hidden" name="id" value={bayi.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Alan ad="ad" etiket="Bayi adı" defaultValue={bayi?.ad} required maxLength={120} />
        {!bayi && <Alan ad="kod" etiket="Kod (bağlantıda görünür, sonradan değişmez)" placeholder="berlin-nord" required maxLength={40} autoCapitalize="none" spellCheck={false} />}
        <Alan ad="whatsapp" etiket="WhatsApp (ülke koduyla)" defaultValue={bayi?.whatsapp ?? ""} inputMode="tel" />
        <Alan ad="eposta" etiket="E-posta (bildirim buraya gider)" defaultValue={bayi?.eposta ?? ""} inputMode="email" />
        <div>
          <label htmlFor={dilId} className="text-sm font-medium">
            Bildirim dili
          </label>
          <select id={dilId} name="dil" defaultValue={bayi?.dil ?? "tr"} className={`${GIRDI} mt-1`}>
            {sayfaDilleri.map((d) => (
              <option key={d} value={d}>
                {dilAdi(d, "tr")}
              </option>
            ))}
          </select>
        </div>
      </div>
      {bayi && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="acik" value="evet" defaultChecked={bayi.acik} className="size-5" />
          Açık (kapalıyken bağlantısı üreticinin sayfası olarak açılır)
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={bekliyor} className={bayi ? `${IKINCIL_DUGME} border` : ANA_DUGME}>
          {bekliyor ? "Kaydediliyor…" : bayi ? "Kaydet" : "Bayi ekle"}
        </button>
        <Mesaj d={durum} />
      </div>
    </form>
  );
}

export function Bayiler({ firma, kok, bayiler, satisEposta }: { firma: string; kok: string | null; bayiler: BayiSatiri[]; satisEposta: string | null }) {
  const [durum, kaydet, bekliyor] = useActionState(satisAdresiKaydet, BOS);
  return (
    <div className="mt-8 flex flex-col gap-3" data-testid="bayiler">
      <h2 className="text-base font-semibold">Bayiler</h2>
      <p className={`max-w-prose text-sm ${SOLUK}`}>
        Bayinin bağlantısı firmanın bütün ürünlerini gösterir; teklif isteği o bayiye gider. Servis ve emniyet soruları üreticide kalır.
      </p>
      {bayiler.length > 0 && (
        <ul className={`divide-y border-y ${AYRAC} ${CIZGI}`}>
          {bayiler.map((b) => {
            const yol = `/c/${firma}?bayi=${b.kod}`;
            return (
              <li key={b.id} className="py-3">
                <p className={`text-[15px] font-medium ${MUREKKEP}`}>
                  {b.ad} {!b.acik && <span className={`text-sm font-normal ${SOLUK}`}>· kapalı</span>}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                  <a href={yol} className={`rounded-[2px] break-all underline-offset-4 hover:underline ${VURGU} ${ODAK}`}>
                    {(kok ?? "") + yol}
                  </a>
                  {kok && (
                    <a href={`/admin/firmalar/${firma}/bayi-qr/${b.kod}`} download={`${firma}-${b.kod}-qr.png`} className={`rounded-[2px] underline-offset-4 hover:underline ${VURGU} ${ODAK}`}>
                      QR indir
                    </a>
                  )}
                </p>
                <details className="mt-1">
                  <summary className={`flex min-h-11 cursor-pointer items-center text-sm ${SOLUK}`}>Düzenle</summary>
                  <BayiFormu firma={firma} bayi={b} />
                </details>
              </li>
            );
          })}
        </ul>
      )}
      <details open={bayiler.length === 0}>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Yeni bayi</summary>
        {/* Eklenince form boşalsın */}
        <BayiFormu key={bayiler.length} firma={firma} />
      </details>
      <form onSubmit={gonder(kaydet)} className="mt-3 flex max-w-xl flex-col gap-3" aria-busy={bekliyor}>
        <input type="hidden" name="firma" value={firma} />
        <Alan ad="eposta" etiket="Üreticinin satış e-postası (potansiyel müşteri bildirimi; boşsa gitmez)" defaultValue={satisEposta ?? ""} inputMode="email" />
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={bekliyor} className={`${IKINCIL_DUGME} border`}>
            {bekliyor ? "Kaydediliyor…" : "Kaydet"}
          </button>
          <Mesaj d={durum} />
        </div>
      </form>
    </div>
  );
}
