import { cache, Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { TEMA, YUZEY } from "@/app/_tema/tema";
import { FIRMA_BASLIGI } from "@/lib/alan-adi";
import { getProductPage } from "@/lib/data";
import { sayfaDiliSec } from "@/lib/i18n";
import { sayfaBasligi } from "@/lib/sayfa-basligi";
import { bayiKodu } from "@/modules/bayi/metin";
import { bayiGetir } from "@/modules/bayi/veri";
import { TrackOnMount } from "@/modules/olcum";
import { modelGetir } from "@/modules/viewer3d/katalog";
import { sekmeAdi, UrunEkrani, UrunIskeleti } from "../_components/UrunEkrani";

// Ürün + firma, istek başına tek sorgu: sayfa başlığı (generateMetadata) ve içerik aynı sonucu paylaşır.
const urunSayfasi = cache(getProductPage);

// Sekme, yer imi ve paylaşım önizlemesi ürünü ve firmayı göstersin (geçici çalışma adı değil).
// Veritabanı hatasında boş: hatayı içerik (hata sayfası) gösterir.
export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const s = await urunSayfasi(slug).catch(() => null);
  if (!s) return {};
  const baslik = sayfaBasligi(s.product.name, s.product.model, s.company?.name ?? null);
  return { title: baslik, openGraph: { title: baslik } };
}

// Kalıcı QR adresi: /p/<slug>. Bu yol asla değiştirilmez. `?dil=` dil seçicinin, `?sekme=` doğrudan bağlantıların parametresidir.
export default function ProductPage(props: PageProps<"/p/[slug]">) {
  return (
    <main className={TEMA}>
      <div className={YUZEY}>
        <Suspense fallback={<UrunIskeleti />}>
          <ProductContent params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function ProductContent({ params, searchParams }: Pick<PageProps<"/p/[slug]">, "params" | "searchParams">) {
  const [{ slug }, q, h] = await Promise.all([params, searchParams, headers()]);
  const { dil, elle } = sayfaDiliSec(q.dil, h.get("accept-language"));
  const sayfa = await urunSayfasi(slug);
  if (!sayfa) notFound();
  const { product, company } = sayfa;
  // Müşterinin alan adında (qr.firma.com) yalnızca o firmanın ürünü açılır.
  const alanFirmasi = h.get(FIRMA_BASLIGI);
  if (alanFirmasi && alanFirmasi !== product.companySlug) notFound();
  // 3D isteğe bağlı: okunamazsa sekme çıkmaz, kılavuz ve asistan çalışır.
  const [model, bayi] = await Promise.all([
    product.model3dUrl ? modelGetir(slug, dil).catch(() => null) : null,
    bayiGetir(product.companySlug, bayiKodu(q.bayi)).catch(() => null),
  ]);

  return (
    <>
      <TrackOnMount event="open" productSlug={product.slug} locale={dil} />
      <UrunEkrani product={product} company={company} dil={dil} dilElle={elle} sekme={sekmeAdi(q.sekme) ?? (bayi && model ? "3d" : "kilavuz")} model={model} bayi={bayi} />
    </>
  );
}
