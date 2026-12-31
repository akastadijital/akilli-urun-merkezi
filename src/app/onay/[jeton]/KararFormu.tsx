"use client";
// Sahip: A. Üretici onay bağlantısı formu: onay ya da değişiklik isteği. 375px'te tek sütun, 44px dokunma hedefi.
// Form <form action> yerine onSubmit + startTransition ile gönderilir: React 19 <form action> her gönderimden sonra
// denetimsiz alanları sıfırlar; doğrulama hatasında üreticinin yazdığı ad, unvan ve en çok 2000 karakterlik not
// silinir, seçili karar DOM'da "onay"a döner (panel formlarıyla aynı desen: admin/kurulum/_bilesen/alanlar.tsx).
import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { kararGonder, type KararDurumu } from "./eylemler";

const GIRDI =
  "block w-full min-h-11 rounded-md border border-[#c9d1d9] bg-white px-3 py-2 text-base text-[#1a2430] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2b5a86] aria-invalid:border-[#b3261e] dark:border-[#3a4652] dark:bg-[#12171c] dark:text-[#e6eaee] dark:focus-visible:outline-[#8db4dc]";
const HATA = "mt-1.5 text-sm text-[#b3261e] dark:text-[#f2b8b5]";

export function KararFormu({ jeton, ortamTest }: { jeton: string; ortamTest: boolean }) {
  const [durum, gonder, bekliyor] = useActionState<KararDurumu, FormData>(kararGonder, {});
  const [karar, setKarar] = useState<"onay" | "red" | null>(null);
  const alanHata = (a: KararDurumu["alan"]) => (durum.alan === a ? durum.hata : undefined);
  const aciklama = (a: NonNullable<KararDurumu["alan"]>) => (alanHata(a) ? `${a}-hata` : undefined);
  const saklama = `onay-notu:${jeton.slice(0, 12)}`;
  // Uzun kılavuz bir oturuşta okunmaz: yazılan not bu cihazda kalır (her bağlantının notu ayrı).
  useEffect(() => {
    try {
      const eski = localStorage.getItem(saklama);
      const alan = document.getElementById("not");
      if (eski && alan instanceof HTMLTextAreaElement && !alan.value) alan.value = eski;
    } catch {
      // depolama kapalı: not yalnızca sayfada durur
    }
  }, [saklama]);
  const notuSakla = (metin: string) => {
    try {
      if (metin) localStorage.setItem(saklama, metin);
      else localStorage.removeItem(saklama);
    } catch {
      // depolama kapalı
    }
  };
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => gonder(fd));
  };
  // Hata dönünce odak hatalı alana gider: ekran okuyucu alanı ve aria-describedby ile nedeni okur.
  useEffect(() => {
    if (durum.alan) document.getElementById(durum.alan)?.focus();
  }, [durum]);
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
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
        <input id="ad" name="ad" autoComplete="name" maxLength={120} aria-invalid={alanHata("ad") ? true : undefined} aria-describedby={aciklama("ad")} className={`${GIRDI} mt-1.5`} />
        {alanHata("ad") && <p id="ad-hata" className={HATA}>{alanHata("ad")}</p>}
      </div>
      <div>
        <label htmlFor="unvan" className="text-sm font-medium">Unvanınız</label>
        <input id="unvan" name="unvan" autoComplete="organization-title" maxLength={120} aria-invalid={alanHata("unvan") ? true : undefined} aria-describedby={aciklama("unvan")} className={`${GIRDI} mt-1.5`} />
        {alanHata("unvan") && <p id="unvan-hata" className={HATA}>{alanHata("unvan")}</p>}
      </div>
      <div>
        <label htmlFor="not" className="text-sm font-medium">
          {karar === "red" ? "Değişiklik isteğiniz" : "Not (isteğe bağlı)"}
        </label>
        {karar === "red" && <p className="mt-1 text-sm text-[#5a6672] dark:text-[#9aa6b2]">Her düzeltme için sayfa numarasını, yanlış ve doğru metni yazın.</p>}
        <textarea id="not" name="not" rows={4} onChange={(e) => notuSakla(e.target.value)} maxLength={2000} aria-invalid={alanHata("not") ? true : undefined} aria-describedby={aciklama("not")} className={`${GIRDI} mt-1.5`} />
        {alanHata("not") && <p id="not-hata" className={HATA}>{alanHata("not")}</p>}
      </div>
      {karar === "onay" && (
        <div>
          <label className="flex min-h-11 items-start gap-3 text-[15px]">
            <input id="okudum" type="checkbox" name="okudum" className="mt-1 size-5" aria-invalid={alanHata("okudum") ? true : undefined} aria-describedby={aciklama("okudum")} />
            <span>Yukarıdaki içeriği, özellikle riskli işaretli bölümleri okudum; asistan yalnızca bu içerikten cevap verecek.</span>
          </label>
          {alanHata("okudum") && <p id="okudum-hata" className={HATA}>{alanHata("okudum")}</p>}
        </div>
      )}
      <p className="text-sm text-[#5a6672] dark:text-[#9aa6b2]">
        Adınız, unvanınız, kararınız, notunuz ve zamanı, kılavuzu kimin onayladığını kanıtlamak için kaydedilir. Onaylarsanız adınız ve unvanınız
        kılavuzun HTML kopyasında ve güvenlik föyünde herkese görünür. Kayıt kendiliğinden silinmez.{" "}
        <a href="/gizlilik?dil=tr" target="_blank" className="inline-flex min-h-11 items-center underline underline-offset-4">
          Gizlilik
        </a>
        <br />
        Onaydan sonra bu revizyon değiştirilemez; düzeltme yeni revizyonla yapılır.
      </p>
      <button
        type="submit"
        disabled={bekliyor || karar === null}
        className="min-h-12 rounded-md bg-[#2b5a86] px-5 text-[15px] font-medium text-white hover:bg-[#244d73] disabled:opacity-50 dark:bg-[#8db4dc] dark:text-[#12171c]"
      >
        {bekliyor ? "Gönderiliyor…" : karar === "onay" ? "Onayla ve yayınla" : karar === "red" ? "Değişiklik isteğini gönder" : "Önce kararınızı seçin"}
      </button>
    </form>
  );
}
