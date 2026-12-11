import { cache, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getCompany, getCompanyProducts } from "@/lib/data";
import { dict, pickLocale } from "@/lib/i18n";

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
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Suspense fallback={<p className="text-neutral-500">…</p>}>
        <CompanyContent params={props.params} />
      </Suspense>
    </main>
  );
}

async function CompanyContent({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const locale = pickLocale((await headers()).get("accept-language"));
  const t = dict[locale];

  // Birbirinden bağımsız: paralel (firma yoksa ürün listesi zaten boş döner).
  const [company, products] = await Promise.all([firmaOku(firma), getCompanyProducts(firma)]);
  if (!company) notFound();
  // Yayında ürünü olmayan firma (panelde kurulumu süren taslak) dışarıya görünmez.
  if (products.length === 0) notFound();

  return (
    <div lang={locale} className="flex flex-col gap-4">
      <header>
        <p className="text-sm text-neutral-500">{company.name}</p>
        <h1 className="break-words text-2xl font-semibold">{t.chooseProduct}</h1>
      </header>
      <ul className="flex flex-col gap-2">
        {products.map((p) => (
          <li key={p.slug}>
            <Link
              href={`/p/${p.slug}`}
              className="flex items-center justify-between rounded-lg border border-neutral-200 px-4 py-3 dark:border-neutral-800"
            >
              <span className="font-medium">{p.name}</span>
              <span className="text-sm text-neutral-500">{p.model}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
