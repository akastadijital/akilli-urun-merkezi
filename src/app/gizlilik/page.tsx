// Gizlilik (7 sayfa dili): ürün sayfasında ve sitede bağlantısı var. Dil, ürün sayfası gibi tarayıcının dil başlığından seçilir.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { ISLETICI, MARKA } from "@/app/(site)/site";
import { gizlilik } from "@/lib/gizlilik";
import { sayfaDiliSec, yon } from "@/lib/i18n";

export const metadata: Metadata = { title: `Gizlilik · Privacy · Datenschutz · ${MARKA}`, alternates: { canonical: "/gizlilik" } };

export default function GizlilikSayfasi(props: PageProps<"/gizlilik">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Suspense fallback={null}>
        <Icerik searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Icerik({ searchParams }: Pick<PageProps<"/gizlilik">, "searchParams">) {
  const { dil: locale } = sayfaDiliSec((await searchParams).dil, (await headers()).get("accept-language"));
  const t = gizlilik[locale];
  return (
    <article lang={locale} dir={yon(locale)} className="flex flex-col gap-5" data-testid="gizlilik">
      <header className="flex flex-col gap-2">
        <p className="text-sm text-neutral-500">{MARKA}</p>
        <h1 className="text-2xl font-semibold">{t.baslik}</h1>
        <p>{t.giris}</p>
      </header>
      {t.bolumler.map((b) => (
        <section key={b.baslik} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{b.baslik}</h2>
          <ul className="flex list-disc flex-col gap-1.5 ps-5">
            {b.maddeler.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </section>
      ))}
      <footer className="flex flex-col gap-1 border-t border-neutral-200 pt-4 text-sm text-neutral-500 dark:border-neutral-800">
        {ISLETICI && (
          <p>
            {t.isletici}: {ISLETICI.ad}, {ISLETICI.adres}
          </p>
        )}
        <p data-isletici={ISLETICI ? "var" : "yok"}>{ISLETICI ? t.iletisim(ISLETICI.eposta) : t.iletisimYok}</p>
        <p>{t.guncelleme}</p>
      </footer>
    </article>
  );
}
