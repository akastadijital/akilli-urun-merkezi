"use client";
// Sahip: A. Üretici onay bağlantısı formu: onay ya da değişiklik isteği. 375px'te tek sütun, 44px dokunma hedefi.
import { useActionState, useState } from "react";
import { kararGonder, type KararDurumu } from "./eylemler";

const GIRDI =
  "block w-full min-h-11 rounded-md border border-[#c9d1d9] bg-white px-3 py-2 text-[15px] text-[#1a2430] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2b5a86] aria-invalid:border-[#b3261e] dark:border-[#3a4652] dark:bg-[#12171c] dark:text-[#e6eaee] dark:focus-visible:outline-[#8db4dc]";
const HATA = "mt-1.5 text-sm text-[#b3261e] dark:text-[#f2b8b5]";

export function KararFormu({ jeton, ortamTest }: { jeton: string; ortamTest: boolean }) {
  const [durum, gonder, bekliyor] = useActionState<KararDurumu, FormData>(kararGonder, {});
  const [karar, setKarar] = useState<"onay" | "red">("onay");
  const alanHata = (a: KararDurumu["alan"]) => (durum.alan === a ? durum.hata : undefined);
  return (
    <form action={gonder} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="jeton" value={jeton} />
      {ortamTest && (
        <p className="rounded-lg bg-[#fff4d6] px-4 py-3 text-sm text-[#4a3500]">
          Test ortamı: bu karar gerçek bir üretici onayı sayılmaz.
        </p>
      )}
      {durum.hata && !durum.alan && (
        <p role="alert" className="rounded-lg border-l-[3px] border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-sm text-[#5c1410]">
          {durum.hata}
        </p>
      )}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Kararınız</legend>
        <label className="flex min-h-11 items-start gap-3 text-[15px]">
          <input type="radio" name="karar" value="onay" checked={karar === "onay"} onChange={() => setKarar("onay")} className="mt-1 size-5" />
          <span>Kılavuzu onaylıyorum; yayınlansın.</span>
        </label>
        <label className="flex min-h-11 items-start gap-3 text-[15px]">
          <input type="radio" name="karar" value="red" checked={karar === "red"} onChange={() => setKarar("red")} className="mt-1 size-5" />
          <span>Değişiklik istiyorum; yayınlanmasın.</span>
        </label>
      </fieldset>
      <div>
        <label htmlFor="ad" className="text-sm font-medium">Adınız soyadınız</label>
        <input id="ad" name="ad" autoComplete="name" maxLength={120} aria-invalid={alanHata("ad") ? true : undefined} className={`${GIRDI} mt-1.5`} />
        {alanHata("ad") && <p className={HATA}>{alanHata("ad")}</p>}
      </div>
      <div>
        <label htmlFor="unvan" className="text-sm font-medium">Unvanınız</label>
        <input id="unvan" name="unvan" autoComplete="organization-title" maxLength={120} aria-invalid={alanHata("unvan") ? true : undefined} className={`${GIRDI} mt-1.5`} />
        {alanHata("unvan") && <p className={HATA}>{alanHata("unvan")}</p>}
      </div>
      <div>
        <label htmlFor="not" className="text-sm font-medium">
          {karar === "red" ? "Değişiklik isteğiniz" : "Not (isteğe bağlı)"}
        </label>
        <textarea id="not" name="not" rows={4} maxLength={2000} aria-invalid={alanHata("not") ? true : undefined} className={`${GIRDI} mt-1.5`} />
        {alanHata("not") && <p className={HATA}>{alanHata("not")}</p>}
      </div>
      {karar === "onay" && (
        <div>
          <label className="flex min-h-11 items-start gap-3 text-[15px]">
            <input type="checkbox" name="okudum" className="mt-1 size-5" aria-invalid={alanHata("okudum") ? true : undefined} />
            <span>Yukarıdaki içeriği, özellikle riskli işaretli bölümleri okudum; asistan yalnızca bu içerikten cevap verecek.</span>
          </label>
          {alanHata("okudum") && <p className={HATA}>{alanHata("okudum")}</p>}
        </div>
      )}
      <button
        type="submit"
        disabled={bekliyor}
        className="min-h-12 rounded-md bg-[#2b5a86] px-5 text-[15px] font-medium text-white hover:bg-[#244d73] disabled:opacity-50 dark:bg-[#8db4dc] dark:text-[#12171c]"
      >
        {bekliyor ? "Gönderiliyor…" : karar === "onay" ? "Onayla ve yayınla" : "Değişiklik isteğini gönder"}
      </button>
      <p className="text-xs text-[#5a6672] dark:text-[#9aa6b2]">
        Kararınız adınız ve unvanınızla birlikte kayda geçer. Onaydan sonra bu revizyon değiştirilemez; düzeltme yeni revizyonla yapılır.
      </p>
    </form>
  );
}
