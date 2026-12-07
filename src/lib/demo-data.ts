import type { Company, Product } from "./types";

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
    model3dUrl: null,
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
  },
];
