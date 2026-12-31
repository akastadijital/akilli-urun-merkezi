import Link from "next/link";
import { METIN, TAS_DILLERI, yon } from "../metin";
import type { TasDili } from "../tip";

/** Dil seçici. Yumuşak geçiş: girilen ölçüler ve seçim korunur. */
export function DilSecici({ dil, sorgu = "", koyu = false }: { dil: TasDili; sorgu?: string; koyu?: boolean }) {
  return (
    <nav aria-label={METIN[dil].dilSecimi} className="yazdirma flex shrink-0 text-sm">
      {TAS_DILLERI.map((d) => (
        <Link
          key={d.kod}
          href={`?${sorgu ? `${sorgu}&` : ""}dil=${d.kod}`}
          scroll={false}
          replace
          lang={d.kod}
          dir={yon(d.kod)}
          hrefLang={d.kod}
          aria-label={`${d.kod === "ar" ? "ع" : d.kod.toUpperCase()}, ${d.ad}`}
          aria-current={d.kod === dil ? "true" : undefined}
          className={`grid min-h-11 min-w-11 place-items-center px-1.5 ${
            d.kod === dil ? "font-semibold underline decoration-2 underline-offset-8" : koyu ? "text-(--islak-soluk)" : "text-(--soluk)"
          }`}
        >
          {d.kod === "ar" ? "ع" : d.kod.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}

export function OrnekUyarisi({ dil }: { dil: TasDili }) {
  return (
    <p role="note" data-testid="tas-ornek" className="border-s-4 border-(--boya) bg-(--yuz) px-3 py-2 text-sm text-(--murekkep)">
      {METIN[dil].ornekUyari}
    </p>
  );
}

/** Uygulamanın gizlilik sayfası (sayılan işlemler orada yazar). */
export const GizlilikBaglantisi = ({ dil }: { dil: TasDili }) => (
  <a href={`/gizlilik?dil=${dil}`} className="yazdirma inline-flex min-h-11 min-w-11 items-center self-start text-sm underline underline-offset-4">
    {METIN[dil].gizlilikSayfasi}
  </a>
);

/** Ölçü ve sayı: Arapça satırda da soldan sağa okunur. */
export function Olcu({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={className}>
      {children}
    </bdi>
  );
}

export const BIRINCIL =
  "inline-flex min-h-12 items-center justify-center bg-(--murekkep) px-5 py-3 text-center font-semibold text-white hover:bg-(--islak-2)";
export const IKINCIL =
  "inline-flex min-h-12 items-center justify-center border border-(--murekkep)/40 bg-(--yuz) px-5 py-3 text-center font-semibold hover:border-(--murekkep)";
