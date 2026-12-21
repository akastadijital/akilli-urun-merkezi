// Sahip: A. Tanıtım sitesinin örnek ürünü (kurgusal PK-200), veritabanından bağımsız: CANLI veritabanında örnek veri yoktur ve
// olmamalıdır (duman testi /p/pk-200'ün görünmediğini denetler), ama sitedeki "örneği aç" düğmesi ve QR'ı çalışmalıdır.
// Yalnızca /demo/ornek-makine/pk-200 ve oradan gelen sohbet (demo: true) kullanır; /p, /c ve dışa aktarma bunu görmez.
import trPaket from "../../musteriler/ornek-makine/pk-200/islenmis/paket.tr.json";
import enPaket from "../../musteriler/ornek-makine/pk-200/islenmis/paket.en.json";
import dePaket from "../../musteriler/ornek-makine/pk-200/islenmis/paket.de.json";
import type { LoadedManual } from "./ai/store";
import { demoCompanies, demoProducts } from "./demo-data";
import type { Company, Locale, Product } from "./types";

export const ORNEK_SLUG = "pk-200";
/** Tanıtım sitesindeki bütün örnek bağlantıları ve QR. */
export const ORNEK_YOL = "/demo/ornek-makine/pk-200";

const PAKETLER = { tr: trPaket, en: enPaket, de: dePaket };

export function ornekDemoSayfasi(slug: string): { product: Product; company: Company | null } | null {
  if (slug !== ORNEK_SLUG) return null;
  const product = demoProducts.find((p) => p.slug === slug);
  return product ? { product, company: demoCompanies.find((c) => c.slug === product.companySlug) ?? null } : null;
}

export function ornekDemoKilavuzu(slug: string, locale: Locale): LoadedManual | null {
  if (slug !== ORNEK_SLUG) return null;
  return {
    productId: null,
    manualLocale: locale,
    chunks: PAKETLER[locale].parcalar.map((c, i) => ({
      id: `ornek-${locale}-${i}`,
      pageStart: c.sayfaBaslangic,
      ...(c.sayfaBitis > c.sayfaBaslangic ? { pageEnd: c.sayfaBitis } : {}),
      sectionTitle: c.baslik,
      partTag: c.parcaEtiketi ?? null,
      isRisk: c.risk,
      content: c.metin,
    })),
  };
}
