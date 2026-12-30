// Sahip: A. Supabase hiç ayarlı değilken (yerel geliştirme, testler) İşler ve firma dosyası örnek veriyle açılır.
import { demoCompanies, demoProducts } from "@/lib/demo-data";
import type { FirmaDetay } from "@/modules/panel/firma-detay";
import type { UrunTaslagi } from "@/modules/kurulum/taslak";
import type { IsFirmasi, IsKilavuzu, IsVerisi } from "./liste";

const gunOnce = (simdi: Date, n: number) => new Date(simdi.getTime() - n * 86_400_000).toISOString();
const k = (dil: string, revizyon: string, durum: IsKilavuzu["durum"], ek: Partial<IsKilavuzu> = {}): IsKilavuzu => ({ dil, revizyon, durum, kaynak: null, istek: null, kontrol: {}, ...ek });

function kurulumdaki(simdi: Date): IsFirmasi {
  const urun = (slug: string, model: string, adim: UrunTaslagi["adim"], kilitli: boolean): UrunTaslagi => ({
    slug,
    ad: "Dolum Makinesi",
    model,
    adim,
    kilitli,
    ...(adim > 3 ? { kilavuz: { dil: "tr", revizyon: "Rev. 1", tarih: "2026-12-01" } } : {}),
  });
  const istek = (durum: "open" | "rejected", gun: number, not: string | null) => ({ durum, olusturma: gunOnce(simdi, gun), bitis: gunOnce(simdi, gun - 14), zaman: durum === "rejected" ? gunOnce(simdi, 1) : null, not });
  return {
    slug: "ornek-dolum",
    ad: "Örnek Dolum Ltd.",
    taslak: {
      firmaSlug: "ornek-dolum",
      adim: 7,
      guncelleme: gunOnce(simdi, 3),
      veri: {
        firma: { slug: "ornek-dolum", ad: "Örnek Dolum Ltd.", eposta: "servis@example.com" },
        firmaKilitli: true,
        urunEkleme: false,
        urunler: [urun("dl-100", "DL-100", 7, true), urun("dl-200", "DL-200", 7, true), urun("dl-300", "DL-300", 3, false)],
      },
    },
    urunler: [
      { slug: "dl-100", ad: "Dolum Makinesi DL-100", yayinda: false, model3d: null, kilavuzlar: [k("tr", "Rev. 1", "draft", { istek: istek("rejected", 6, "Sayfa 12'deki basınç değeri 6 bar olmalı") })] },
      { slug: "dl-200", ad: "Dolum Makinesi DL-200", yayinda: false, model3d: null, kilavuzlar: [k("tr", "Rev. 1", "draft", { istek: istek("open", 5, null) })] },
    ],
    talep: null,
    teslim: null,
  };
}

export function ornekIsVerisi(simdi: Date): IsVerisi {
  return {
    teslimVar: true,
    firmalar: [
      ...demoCompanies.map((c): IsFirmasi => ({
        slug: c.slug,
        ad: c.name,
        taslak: null,
        talep: { adet: 1, enEski: gunOnce(simdi, 2) },
        teslim: null,
        urunler: demoProducts
          .filter((p) => p.companySlug === c.slug)
          .map((p) => ({ slug: p.slug, ad: `${p.name} ${p.model}`, yayinda: true, model3d: p.model3dUrl, kilavuzlar: p.manuals.map((m) => k(m.locale, m.revision, "published")) })),
      })),
      kurulumdaki(simdi),
    ],
  };
}

export function ornekDetay(slug: string): FirmaDetay | null {
  const c = demoCompanies.find((x) => x.slug === slug);
  if (!c) return null;
  return {
    slug: c.slug,
    ad: c.name,
    whatsapp: c.serviceWhatsapp,
    eposta: c.serviceEmail,
    alanAdi: null,
    alanDogrulandi: false,
    urunler: demoProducts
      .filter((p) => p.companySlug === slug)
      .map((p) => ({
        slug: p.slug,
        ad: p.name,
        model: p.model,
        durum: "yayında" as const,
        demoBitis: null,
        uc3d: Boolean(p.model3dUrl),
        kilavuzlar: p.manuals.map((m) => ({ dil: m.locale, revizyon: m.revision, durum: "yayında" as const, yayin: m.publishedAt, onayli: true })),
      })),
  };
}
