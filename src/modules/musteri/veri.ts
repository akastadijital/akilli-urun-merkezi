// Sahip: A. Müşteri sayfası (/musteri/<jeton>): bağlantı ve üreticinin göreceği kılavuz durumu (servis rolü, yalnızca sunucu).
import { getServiceSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import type { UyumGirdisi } from "@/lib/uyum/denetim";
import { ornekUyumGirdileri, supabaseUyumGirdileri } from "@/lib/uyum/store";
import { degisiklikler, type DegisiklikAlani } from "@/modules/panel/degisiklikler";
import { jetonGecerliMi, jetonOzeti } from "@/modules/onay/jeton";

export const musteriAdresi = (site: string | null, jeton: string): string => `${site ?? ""}/musteri/${jeton}`;

/** Veritabanı olmayan geliştirme/e2e ortamında örnek firmayı açan jeton. Veritabanı varken hiçbir şey açmaz. */
export const ORNEK_JETON = "ornek".padEnd(43, "-");
export const ORNEK_FIRMA = "ornek-makine";
const ornekOrtam = () => !process.env.NEXT_PUBLIC_SUPABASE_URL;

export type Erisim = { durum: "tamam"; firma: string } | { durum: "yok" } | { durum: "hata" };

/** Jeton hangi firmanın? İptal, süre ve bilinmeyen jeton aynı cevabı alır. */
export async function erisim(jeton: string): Promise<Erisim> {
  if (!jetonGecerliMi(jeton)) return { durum: "yok" };
  if (ornekOrtam()) return jeton === ORNEK_JETON ? { durum: "tamam", firma: ORNEK_FIRMA } : { durum: "hata" };
  const sb = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!sb) return { durum: "hata" };
  try {
    const r = await sb.rpc("musteri_baglantisi_oku", { jeton_ozeti: jetonOzeti(jeton) });
    if (r.error) return { durum: "hata" };
    return typeof r.data === "string" && r.data ? { durum: "tamam", firma: r.data } : { durum: "yok" };
  } catch {
    return { durum: "hata" };
  }
}

export interface BaglantiOzeti {
  olusturma: string;
  bitis: string;
  sonAcilis: string | null;
}

/** Panel: firmanın açık bağlantısı (jeton bilinmez). null = yok; "eksik" = tablo yok ya da okunamadı. */
export async function acikBaglanti(firma: string): Promise<BaglantiOzeti | null | "eksik"> {
  const sb = getServiceSupabase();
  if (!sb) return "eksik";
  const r = await sb
    .from("customer_links")
    .select("created_at, expires_at, last_opened_at, companies!inner(slug)")
    .eq("companies.slug", firma)
    .is("revoked_at", null)
    .maybeSingle<{ created_at: string; expires_at: string; last_opened_at: string | null }>();
  if (r.error) return "eksik";
  // Süresi dolan bağlantı açılmaz: açık görünmesin.
  if (!r.data || Date.parse(r.data.expires_at) <= Date.now()) return null;
  return { olusturma: r.data.created_at, bitis: r.data.expires_at, sonAcilis: r.data.last_opened_at };
}

export interface MusteriKilavuzu {
  dil: string;
  revizyon: string;
  durum: "yayında" | "hazırlanıyor" | "önceki revizyon";
  onay: { kim: string; zaman: string } | null;
}
export interface MusteriUrunu {
  slug: string;
  ad: string;
  model: string;
  yayinda: boolean;
  kilavuzlar: MusteriKilavuzu[];
}
export interface MusteriVerisi {
  ad: string;
  /** Doğrulanmış kendi alan adı (qr.firma.com) */
  alanAdi: string | null;
  urunler: MusteriUrunu[];
}

interface HamKilavuz {
  locale: string;
  revision: string;
  status: string;
  created_at: string;
  approvals: { approved_by: string; approved_at: string }[];
}
export interface HamFirma {
  name: string;
  custom_domain: string | null;
  domain_verified_at: string | null;
  products: { slug: string; name: string; model: string | null; status: string; demo_until: string | null; manuals: HamKilavuz[] }[];
}

const DURUM: Record<string, MusteriKilavuzu["durum"]> = { published: "yayında", draft: "hazırlanıyor", superseded: "önceki revizyon" };
const SIRA: MusteriKilavuzu["durum"][] = ["yayında", "hazırlanıyor", "önceki revizyon"];

/** Satış demosu ve arşivlenen ürün müşteriye gösterilmez. */
export function musteriEsle(f: HamFirma): MusteriVerisi {
  return {
    ad: f.name,
    alanAdi: f.domain_verified_at ? f.custom_domain : null,
    urunler: f.products
      .filter((u) => u.status === "published" || (u.status === "draft" && !u.demo_until))
      .map((u) => ({
        slug: u.slug,
        ad: u.name,
        model: u.model ?? "",
        yayinda: u.status === "published",
        kilavuzlar: [...u.manuals]
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((k) => {
            const onay = [...k.approvals].sort((a, b) => b.approved_at.localeCompare(a.approved_at))[0];
            return { dil: k.locale, revizyon: k.revision, durum: DURUM[k.status] ?? "hazırlanıyor", onay: onay ? { kim: onay.approved_by, zaman: onay.approved_at } : null };
          })
          .sort((a, b) => SIRA.indexOf(a.durum) - SIRA.indexOf(b.durum) || a.dil.localeCompare(b.dil)),
      }))
      .sort((a, b) => Number(b.yayinda) - Number(a.yayinda) || a.ad.localeCompare(b.ad, "tr")),
  };
}

const ORNEK: HamFirma = {
  name: "Örnek Makine A.Ş.",
  custom_domain: null,
  domain_verified_at: null,
  products: [
    {
      slug: "pk-200",
      name: "Paketleme Makinesi",
      model: "PK-200",
      status: "published",
      demo_until: null,
      manuals: [
        { locale: "tr", revision: "Rev. 1.1", status: "published", created_at: "2026-12-01", approvals: [{ approved_by: "ÖRNEK onay", approved_at: "2026-12-02T09:00:00Z" }] },
        { locale: "tr", revision: "Rev. 1.0", status: "superseded", created_at: "2026-11-01", approvals: [{ approved_by: "ÖRNEK onay", approved_at: "2026-11-02T09:00:00Z" }] },
        { locale: "de", revision: "Rev. 1.1", status: "draft", created_at: "2026-12-03", approvals: [] },
      ],
    },
  ],
};

/** null: okunamadı. */
export async function musteriVerisi(firma: string): Promise<MusteriVerisi | null> {
  if (ornekOrtam()) return musteriEsle(ORNEK);
  const sb = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!sb) return null;
  try {
    const r = await sb
      .from("companies")
      .select(
        "name, custom_domain, domain_verified_at, products(slug, name, model, status, demo_until, manuals(locale, revision, status, created_at, approvals(approved_by, approved_at)))",
      )
      .eq("slug", firma)
      .maybeSingle<HamFirma>();
    return r.error || !r.data ? null : musteriEsle(r.data);
  } catch {
    return null;
  }
}

/** Müşterinin görebileceği ürünün uyum girdisi; demo ve başka firmanın ürünü null. Okuma hatasında atar. */
export async function musteriUyumu(firma: string, urun: string): Promise<UyumGirdisi | null> {
  if (ornekOrtam()) return ornekUyumGirdileri().find((g) => g.firma.slug === firma && g.urun.slug === urun) ?? null;
  const sb = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!sb) throw new Error("sunucu anahtarı yok");
  return (await supabaseUyumGirdileri(sb, { slug: urun, firma })).find((g) => g.urun.durum !== "archived") ?? null;
}

export interface MusteriDegisikligi {
  id: number;
  zaman: string;
  ne: string;
  kayit: string;
  urun: string | null;
  alanlar: DegisiklikAlani[];
}

/** Firmanın değişiklik geçmişi. Panelde kimin yaptığı (bizim çalışanın adı) ve satış demosu ürünleri gösterilmez. */
export async function musteriGecmisi(firma: string): Promise<MusteriDegisikligi[] | null> {
  if (ornekOrtam())
    return [{ id: 1, zaman: "2 Ara 2026 12:00", ne: "Kılavuz değişti", kayit: "tr Rev. 1.1", urun: "Paketleme Makinesi PK-200", alanlar: [{ ad: "Durum", once: "taslak", sonra: "yayında" }] }];
  const [v, d] = await Promise.all([musteriVerisi(firma), degisiklikler(firma)]);
  if (!v || d.durum === "yok") return null;
  const urunler = new Set(v.urunler.map((u) => u.slug));
  return d.veri.satirlar
    .filter((x) => x.urunAdresi === null || urunler.has(x.urunAdresi))
    .map(({ id, zaman, ne, kayit, urun, alanlar }) => ({ id, zaman, ne, kayit, urun, alanlar }));
}
