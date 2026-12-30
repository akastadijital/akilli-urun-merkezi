// Sahip: A. İş satırları: ne yapılacak, kaç gündür bekliyor ve işi açan düğme. İşler ekranı ve firma sayfası kullanır.
import Link from "next/link";
import type { Is } from "@/modules/isler/liste";
import { AYRAC, BAGLANTI, MUREKKEP, ODAK, SOLUK, YUZEY } from "./stil";

const sure = (gun: number) => (gun === 0 ? "bugün" : `${gun} gündür`);

export function IsSatirlari({ isler, firmaGoster }: { isler: Is[]; firmaGoster: boolean }) {
  return (
    <ul className={`mt-3 divide-y rounded-xl px-5 ${AYRAC} ${YUZEY}`}>
      {isler.map((i) => (
        <li key={i.anahtar} className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-1 py-2.5" data-testid="is">
          <div className="min-w-0 flex-1 basis-60">
            <p className={`text-[15px] font-medium break-words ${MUREKKEP}`}>{i.ne}</p>
            {i.ayrinti && <p className={`text-sm break-words ${SOLUK}`}>{i.ayrinti}</p>}
          </div>
          {(firmaGoster || i.urunAd) && (
            <p className={`min-w-0 text-sm break-words lg:w-72 ${SOLUK}`}>
              {firmaGoster && (
                <Link href={`/admin/firmalar/${i.firma}`} className={`${BAGLANTI} underline`}>
                  {i.firmaAd}
                </Link>
              )}
              {firmaGoster && i.urunAd && " · "}
              {i.urunAd}
            </p>
          )}
          <p className={`text-sm whitespace-nowrap tabular-nums lg:w-20 ${SOLUK}`}>{i.gun !== null && sure(i.gun)}</p>
          <Link
            href={i.href}
            aria-label={`${i.dugme}: ${i.firmaAd}${i.urunAd ? ` ${i.urunAd}` : ""}, ${i.ne}`}
            className={`flex min-h-11 items-center justify-center rounded-md border border-[#2b5a86] px-4 text-sm font-medium text-[#2b5a86] hover:bg-[#e9edf1] lg:min-h-9 lg:w-36 dark:border-[#8db4dc] dark:text-[#8db4dc] dark:hover:bg-[#212a33] ${ODAK}`}
          >
            {i.dugme}
          </Link>
        </li>
      ))}
    </ul>
  );
}
