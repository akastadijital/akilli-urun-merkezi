// Sahip: A/B. Aylık rapor ve yönetim karnesinin ortak parçaları: dönem seçimi, uyarı kutusu.
import Link from "next/link";
import type { ReactNode } from "react";
import { sonGun, type Donem } from "@/modules/olcum/rapor";
import { BAGLANTI, ODAK, SOLUK, VURGU, YUZEY } from "../_panel/stil";
import { Yazdir } from "./Yazdir";

const YOL = { rapor: "/admin/rapor", karne: "/admin/rapor/karne" } as const;

/** Dönem seçimi, rapor ile karne arasında geçiş (dönem korunur) ve yazdırma. `donem`: kırpılmamış (istenen) dönem. */
export function Kontroller({ ekran, firma, donem, bugun }: { ekran: keyof typeof YOL; firma: string; donem: Donem; bugun: string }) {
  const donemSorgusu: Record<string, string> = donem.tur === "ay" ? { ay: donem.bas.slice(0, 7) } : { bas: donem.bas, son: sonGun(donem) };
  const oteki = ekran === "rapor" ? "karne" : "rapor";
  const giris = `${ODAK} min-h-11 rounded-md border border-[#d5dbe1] bg-white px-3 text-sm dark:border-[#33404c] dark:bg-[#12171c]`;
  const dugme = `${ODAK} min-h-11 rounded-md bg-white px-4 text-sm font-medium shadow-[inset_0_0_0_1px_#d5dbe1] hover:bg-[#f3f5f7] dark:bg-transparent dark:shadow-[inset_0_0_0_1px_#33404c] dark:hover:bg-[#1a2128]`;
  return (
    <div className="flex flex-col gap-4 print:hidden">
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link href="/admin/rapor" className={`${BAGLANTI} ${VURGU}`}>
          Tüm firmalar
        </Link>
        <Link href={`${YOL[oteki]}?${new URLSearchParams({ firma, ...donemSorgusu })}`} className={`${BAGLANTI} ${VURGU}`}>
          {oteki === "karne" ? "Yönetim karnesi" : "Ayrıntılı rapor"}
        </Link>
      </p>
      <div className={`flex flex-wrap items-end gap-x-6 gap-y-4 rounded-xl px-5 py-4 ${YUZEY}`}>
        <form className="flex items-end gap-2" action={YOL[ekran]}>
          <input type="hidden" name="firma" value={firma} />
          <label className={`flex flex-col gap-1 text-xs ${SOLUK}`}>
            Ay
            <input
              type="month"
              name="ay"
              max={bugun.slice(0, 7)}
              defaultValue={donem.tur === "ay" ? donem.bas.slice(0, 7) : bugun.slice(0, 7)}
              className={giris}
            />
          </label>
          <button className={dugme}>Ayı göster</button>
        </form>
        <form className="flex flex-wrap items-end gap-2" action={YOL[ekran]}>
          <input type="hidden" name="firma" value={firma} />
          <label className={`flex flex-col gap-1 text-xs ${SOLUK}`}>
            Pilot başlangıç
            <input type="date" name="bas" required defaultValue={donem.tur === "pilot" ? donem.bas : undefined} className={giris} />
          </label>
          <label className={`flex flex-col gap-1 text-xs ${SOLUK}`}>
            Pilot bitiş
            <input type="date" name="son" required defaultValue={donem.tur === "pilot" ? sonGun(donem) : undefined} className={giris} />
          </label>
          <button className={dugme}>Pilotu göster</button>
        </form>
        <Yazdir />
      </div>
    </div>
  );
}

export function Uyari({ baslik, children }: { baslik: string; children: ReactNode }) {
  return (
    <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
      <p className="font-semibold">{baslik}</p>
      <p className="mt-1">{children}</p>
    </div>
  );
}
