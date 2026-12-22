import { cache, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { TEMA, YUZEY } from "@/app/_tema/tema";
import { getCompany, getCompanyProducts } from "@/lib/data";
import { safeHttpUrl } from "@/lib/export/html";
import { dict, sayfaDiliSec, yon } from "@/lib/i18n";
import { BAYI_METNI, bayiKodu, bayiTeklifi } from "@/modules/bayi/metin";
import { bayiGetir } from "@/modules/bayi/veri";

const firmaOku = cache(getCompany);

// Sekme ve paylaşım önizlemesinde firma adı. Veritabanı hatasında boş (hatayı içerik gösterir).
export async function generateMetadata({ params }: PageProps<"/c/[firma]">): Promise<Metadata> {
  const { firma } = await params;
  const company = await firmaOku(firma).catch(() => null);
  return company ? { title: company.name, openGraph: { title: company.name } } : {};
}

// Firma QR'ı: /c/<firma>. Ürün seçici; seçilen ürün /p/<slug> sayfasını açar.
export default function CompanyPage(props: PageProps<"/c/[firma]">) {
  return (
    <main className={TEMA}>
      <div className={YUZEY}>
        <Suspense fallback={<p className="p-4 text-fg-muted">…</p>}>
          <CompanyContent params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function CompanyContent({ params, searchParams }: Pick<PageProps<"/c/[firma]">, "params" | "searchParams">) {
  const [{ firma }, q, h] = await Promise.all([params, searchParams, headers()]);
  const { dil, elle } = sayfaDiliSec(q.dil, h.get("accept-language"));
  const t = dict[dil];

  // Birbirinden bağımsız: paralel (firma yoksa ürün listesi zaten boş döner).
  const [company, products, bayi] = await Promise.all([firmaOku(firma), getCompanyProducts(firma), bayiGetir(firma, bayiKodu(q.bayi)).catch(() => null)]);
  if (!company) notFound();
  // Yayında ürünü olmayan firma (panelde kurulumu süren taslak) dışarıya görünmez.
  if (products.length === 0) notFound();
  const logo = safeHttpUrl(company.logoUrl);
  const ek = new URLSearchParams({ ...(elle ? { dil } : {}), ...(bayi ? { bayi: bayi.kod } : {}) }).toString();
  const teklif = bayi && bayiTeklifi(bayi, dil, null);

  return (
    <div lang={dil} dir={yon(dil)} className="flex flex-col gap-4 px-4 py-5">
      <header>
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element -- üretici logosu; alan adı firmaya göre değişir
          <img src={logo} alt="" className="mb-3 h-8 max-w-40 object-contain" />
        )}
        <p className="text-sm text-fg-muted">{company.name}</p>
        {bayi && (
          <p className="mt-1 text-sm break-words" data-testid="bayi">
            <span className="text-fg-muted">{BAYI_METNI[dil].bayi}: </span>
            <bdi className="font-semibold">{bayi.ad}</bdi>
          </p>
        )}
        <h1 className="mt-1 text-xl font-semibold break-words">{t.chooseProduct}</h1>
      </header>
      <ul className="divide-y divide-line border-y border-line">
        {products.map((p) => {
          const gorsel = safeHttpUrl(p.imageUrl);
          return (
            <li key={p.slug}>
              <Link href={`/p/${p.slug}${ek && `?${ek}`}`} className="flex min-h-16 items-center gap-3 py-2">
                {gorsel && (
                  // eslint-disable-next-line @next/next/no-img-element -- üreticinin deposundaki görsel
                  <img src={gorsel} alt="" width={48} height={48} className="size-12 shrink-0 rounded-md border border-line object-contain" />
                )}
                <span className="min-w-0 flex-1 font-semibold break-words">{p.name}</span>
                {p.model3dUrl && <span className="etiket shrink-0 rounded-[4px] border border-line px-1.5 py-0.5 text-fg-muted">3D</span>}
                <span dir="ltr" className="etiket shrink-0 text-fg-muted">
                  {p.model}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {teklif && (
        <a href={teklif} className="flex min-h-12 items-center justify-center rounded-md bg-fg px-4 text-sm font-semibold text-white">
          {BAYI_METNI[dil].teklif}
        </a>
      )}
    </div>
  );
}
