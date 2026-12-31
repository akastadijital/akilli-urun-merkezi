import type { Company, Locale, Product } from "./types";

// Supabase bağlanana kadar kullanılan örnek veri. Gerçek müşteri verisi değildir.
export const demoCompanies: Company[] = [
  {
    slug: "ornek-makine",
    name: "Örnek Makine A.Ş.",
    logoUrl: null,
    serviceWhatsapp: null,
    serviceEmail: "servis@example.com",
  },
];

export const demoProducts: Product[] = [
  {
    slug: "pk-200",
    companySlug: "ornek-makine",
    name: "Paketleme Makinesi",
    model: "PK-200",
    serialRange: "2026-0001 – 2026-9999",
    imageUrl: null,
    model3dUrl: "/3d/ornek-pk-200.glb",
    declarationUrl: "#",
    manuals: [
      {
        locale: "tr",
        revision: "Rev. 1.0",
        publishedAt: "2026-12-07",
        pdfUrl: "#",
      },
      {
        locale: "en",
        revision: "Rev. 1.0",
        publishedAt: "2026-12-07",
        pdfUrl: "#",
      },
      {
        locale: "de",
        revision: "Rev. 1.0",
        publishedAt: "2026-12-07",
        pdfUrl: "#",
      },
    ],
    previousManuals: (["tr", "en", "de"] as const).map((locale) => ({
      locale,
      revision: "Rev. 0.9",
      publishedAt: "2026-06-01",
      pdfUrl: "#",
    })),
  },
];

// Kılavuzu olmayan, yalnız 3D/AR ürün sayfası: Supabase'siz ortamda (geliştirme, e2e) yalnızca adresiyle açılır, listelere girmez.
export const demoYalniz3d: Product = { ...demoProducts[0], slug: "pk-200-3d", manuals: [], previousManuals: [], declarationUrl: null };

// Örnek kılavuz parçaları (supabase/seed.sql ile aynı). Yalnızca Supabase hiç ayarlı değilken kullanılır.
// Gerçek müşteri verisi değildir. Yapı: ürün slug -> kılavuz dili -> parçalar.
export const demoChunks: Record<
  string,
  Partial<
    Record<
      Locale,
      {
        id: string;
        pageStart: number;
        sectionTitle: string;
        partTag: string | null;
        isRisk: boolean;
        content: string;
      }[]
    >
  >
> = {
  "pk-200": {
    tr: [
      {
        id: "demo-pk200-tr-12",
        pageStart: 12,
        sectionTitle: "ÖRNEK: Basınç sensörü bakımı",
        partTag: "basinc_sensoru",
        isRisk: true,
        content:
          "ÖRNEK METİN. Basınç sensörüne dokunmadan önce makineyi kilitleyin (LOTO), hat basıncını boşaltın ve yetkili teknisyen çağırın. Sensörü kendiniz sökmeyin.",
      },
    ],
  },
};
