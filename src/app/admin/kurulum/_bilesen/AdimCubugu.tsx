// Sahip: B. Sihirbazın adım çubuğu: 8 adım, tamamlananlar işaretli, geçerli adım aria-current="step".
// Telefonda 4×2 ızgara (sayfa yatay taşmaz), geniş ekranda tek satır.
import Link from "next/link";
import { BASLIK_YAZISI, CIZGI, MUREKKEP, ODAK, SOLUK } from "../../_panel/stil";

export const ADIMLAR = ["Firma", "Ürünler", "Kılavuz", "İşleme", "Kontrol", "Önizleme", "Onay", "QR"] as const;

/**
 * etkin: geçerli adım (yoksa null). ulasilan: ulaşılan en ileri adım (ondan küçükler tamamlandı sayılır).
 * baglanti: adıma gidilebiliyorsa adresi (yalnızca ulaşılan adımlar bağlantı olur).
 */
export function AdimCubugu({
  etkin,
  ulasilan,
  baglanti,
}: {
  etkin: number | null;
  ulasilan: number;
  baglanti?: (adim: number) => string | null;
}) {
  return (
    <nav aria-label="Kurulum adımları" className="mt-8 print:hidden">
      <ol className={`grid grid-cols-4 gap-x-2 gap-y-3 border-b pb-4 sm:grid-cols-8 ${CIZGI}`}>
        {ADIMLAR.map((ad, i) => {
          const n = i + 1;
          const tamam = n < ulasilan && n !== etkin;
          const simdi = n === etkin;
          const href = n <= ulasilan && !simdi ? (baglanti?.(n) ?? null) : null;
          const ic = (
            <>
              <span
                aria-hidden
                className={`${BASLIK_YAZISI} flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                  simdi
                    ? "bg-[#2b5a86] text-white dark:bg-[#8db4dc] dark:text-[#12171c]"
                    : tamam
                      ? "bg-[#dfe8f1] text-[#2b5a86] dark:bg-[#243444] dark:text-[#8db4dc]"
                      : "border border-current opacity-60"
                }`}
              >
                {tamam ? "✓" : n}
              </span>
              <span className={`min-w-0 truncate text-xs ${simdi ? `font-semibold ${MUREKKEP}` : SOLUK}`}>{ad}</span>
              {tamam && <span className="sr-only">(tamamlandı)</span>}
            </>
          );
          return (
            <li key={ad} aria-current={simdi ? "step" : undefined} className="min-w-0">
              {href ? (
                <Link href={href} className={`flex min-h-11 min-w-0 items-center gap-1.5 rounded-[2px] hover:underline ${ODAK}`}>
                  {ic}
                </Link>
              ) : (
                <span className="flex min-h-11 min-w-0 items-center gap-1.5">{ic}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
