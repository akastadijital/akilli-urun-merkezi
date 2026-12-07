"use client";
// Sahip: B. Sihirbaz formlarının ortak parçaları: alan (etiket + ipucu + hata), düğmeler, gönderim kancası.
import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { CIZGI, MUREKKEP, ODAK, SOLUK, ZEMIN } from "../../_panel/stil";
import { BOS_DURUM, type FormDurumu } from "./durum";

export const GIRDI = `block w-full min-w-0 min-h-11 rounded-md border px-3 py-2 text-[15px] ${CIZGI} ${ZEMIN} ${MUREKKEP} ${ODAK} read-only:bg-[#f3f5f7] read-only:text-[#5a6672] dark:read-only:bg-[#1a2128] dark:read-only:text-[#9aa6b2] aria-invalid:border-[#b3261e] dark:aria-invalid:border-[#f2b8b5]`;
export const DOSYA = `block w-full min-w-0 text-sm ${SOLUK} file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:bg-[#e9edf1] file:px-4 file:text-[#1a2430] dark:file:bg-[#26303a] dark:file:text-[#e6eaee]`;
const HATA = "mt-1.5 text-sm text-[#b3261e] dark:text-[#f2b8b5]";

/**
 * Sunucu eylemini useActionState ile bağlar. Form <form action> yerine onSubmit ile gönderilir:
 * böylece hata dönünce React formu sıfırlamaz (seçilen dosyalar ve yazılanlar kalır).
 */
export function useFormGonder(eylem: (d: FormDurumu, fd: FormData) => Promise<FormDurumu>) {
  const [durum, gonder, bekliyor] = useActionState(eylem, BOS_DURUM);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Basılan düğmenin name/value'su da gitsin (ör. 5. adımda islem=kaydet|devam).
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => gonder(fd));
  };
  return { durum, bekliyor, onSubmit };
}

export function Alan({
  ad,
  etiket,
  ipucu,
  hata,
  ek,
  children,
}: {
  ad: string;
  etiket: string;
  ipucu?: string;
  hata?: string;
  ek?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={ad} className={`text-sm font-medium ${MUREKKEP}`}>
          {etiket}
        </label>
        {ek}
      </div>
      <div className="mt-1.5">{children}</div>
      {ipucu && (
        <p id={`${ad}-ipucu`} className={`mt-1.5 text-xs ${SOLUK}`}>
          {ipucu}
        </p>
      )}
      {hata && (
        <p id={`${ad}-hata`} className={HATA}>
          {hata}
        </p>
      )}
    </div>
  );
}

/** Girdiye bağlanacak erişilebilirlik öznitelikleri. */
export const alanAria = (ad: string, hata?: string, ipucu?: boolean) => ({
  id: ad,
  name: ad,
  "aria-invalid": hata ? true : undefined,
  "aria-describedby": [ipucu ? `${ad}-ipucu` : "", hata ? `${ad}-hata` : ""].filter(Boolean).join(" ") || undefined,
});

export function GenelHata({ durum }: { durum: FormDurumu }) {
  if (!durum.genel) return null;
  return (
    <div role="alert" className="rounded-lg border-l-[3px] border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-sm text-[#5c1410] dark:bg-[#2a1614] dark:text-[#f2b8b5]">
      {durum.genel}
      {durum.liste && durum.liste.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 break-words">
          {durum.liste.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const ANA_DUGME = `min-h-11 rounded-md bg-[#2b5a86] px-5 text-[15px] font-medium text-white hover:bg-[#244d73] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#8db4dc] dark:text-[#12171c] ${ODAK}`;
export const IKINCIL_DUGME = `flex min-h-11 items-center rounded-md px-4 text-[15px] ${MUREKKEP} hover:bg-[#e9edf1] disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-[#212a33] ${ODAK}`;

export function Dugmeler({
  geri,
  bekliyor,
  kapali,
  etiket = "Kaydet ve devam",
  bekleyenEtiket = "Kaydediliyor…",
}: {
  geri: string;
  bekliyor: boolean;
  kapali?: boolean;
  etiket?: string;
  bekleyenEtiket?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <button type="submit" disabled={bekliyor || kapali} className={ANA_DUGME}>
        {bekliyor ? bekleyenEtiket : etiket}
      </button>
      <Link href={geri} className={IKINCIL_DUGME}>
        Geri
      </Link>
    </div>
  );
}

export function Kilitli() {
  return <span className={`text-xs ${SOLUK}`}>kilitli</span>;
}
