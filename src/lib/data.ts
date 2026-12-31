import { bugunTr } from "./tarih";
import { demoCompanies, demoProducts, demoYalniz3d } from "./demo-data";
import { ornekDemoSayfasi } from "./ornek-demo";
import { getServiceSupabase, getSupabase as supabase } from "./supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "./zaman-asimi";
import type { Company, Locale, ManualVersion, Product, SayfaDili } from "./types";

// Supabase ortam değişkenleri yoksa (src/lib/supabase.ts) örnek veriyle çalışır.
// Veritabanı HATASI "ürün yok" sayılmaz: kalıcı QR sayfası 404 yerine hata sayfası gösterir.
function check(error: { message: string } | null, what: string) {
  if (error) throw new Error(`${what} sorgusu başarısız: ${error.message}`);
}

const FIRMA_ALANLARI = "slug, name, logo_url, service_whatsapp, service_email";

interface FirmaSatiri {
  slug: string;
  name: string;
  logo_url: string | null;
  service_whatsapp: string | null;
  service_email: string | null;
}

const firmaEsle = (data: FirmaSatiri): Company => ({
  slug: data.slug,
  name: data.name,
  logoUrl: data.logo_url,
  serviceWhatsapp: data.service_whatsapp,
  serviceEmail: data.service_email,
});

export async function getCompany(slug: string): Promise<Company | null> {
  const db = supabase();
  if (!db) return demoCompanies.find((c) => c.slug === slug) ?? null;

  const { data, error } = await db.from("companies").select(FIRMA_ALANLARI).eq("slug", slug).maybeSingle<FirmaSatiri>();
  check(error, "companies");
  return data ? firmaEsle(data) : null;
}

interface UrunSatiri {
  slug: string;
  name: string;
  model: string;
  serial_range: string | null;
  image_url: string | null;
  model_3d_url: string | null;
  declaration_url?: string | null;
  companies: unknown;
  manuals: unknown[] | null;
}

export async function getProduct(slug: string): Promise<Product | null> {
  return (await getProductPage(slug))?.product ?? null;
}

/**
 * Ürün sayfası (/p/<slug>) için ürün + firması TEK sorguda: QR'dan açılışta veritabanına bir gidiş (önce ürün, sonra
 * firma sırayla iki gidişti). Firma alanları getCompany ile aynı (anon'a açık sütunlar).
 */
export async function getProductPage(slug: string): Promise<{ product: Product; company: Company | null } | null> {
  const db = supabase();
  if (!db) {
    const product = [...demoProducts, demoYalniz3d].find((p) => p.slug === slug);
    return product ? { product, company: demoCompanies.find((c) => c.slug === product.companySlug) ?? null } : null;
  }

  const ALANLAR = `slug, name, model, serial_range, image_url, model_3d_url, companies(${FIRMA_ALANLARI}), manuals(locale, revision, published_at, pdf_url, status, source_locale)`;
  const sorgu = (alanlar: string) =>
    db.from("products").select(alanlar).eq("slug", slug).eq("status", "published").maybeSingle<UrunSatiri>();
  let { data, error } = await sorgu(`${ALANLAR}, declaration_url`);
  // Migration (core_uygunluk_beyani) uygulanmamış ortamda kalıcı QR sayfası bozulmasın: alan olmadan oku.
  if (error && /declaration_url/.test(error.message)) ({ data, error } = await sorgu(ALANLAR));
  check(error, "products");
  if (!data) return null;

  const company = data.companies as unknown as FirmaSatiri | null;
  const manuals = (data.manuals ?? []) as {
    locale: SayfaDili;
    source_locale: Locale | null;
    revision: string;
    published_at: string;
    pdf_url: string;
    status: string;
  }[];

  const product: Product = {
    slug: data.slug,
    companySlug: company?.slug ?? "",
    name: data.name,
    model: data.model,
    serialRange: data.serial_range,
    imageUrl: data.image_url,
    model3dUrl: data.model_3d_url,
    declarationUrl: data.declaration_url ?? null,
    manuals: manuals
      .filter((m) => m.status === "published")
      .map<ManualVersion>((m) => ({
        locale: m.locale,
        sourceLocale: m.source_locale,
        revision: m.revision,
        publishedAt: m.published_at,
        pdfUrl: m.pdf_url,
      })),
    previousManuals: manuals
      .filter((m) => m.status === "superseded")
      .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
      .map<ManualVersion>((m) => ({
        locale: m.locale,
        sourceLocale: m.source_locale,
        revision: m.revision,
        publishedAt: m.published_at,
        pdfUrl: m.pdf_url,
      })),
  };
  return { product, company: company ? firmaEsle(company) : null };
}

/**
 * /demo sayfası için ürün: yayındaysa getProduct ile aynı; değilse süresi dolmamış satış demosu (products.demo_until).
 * Taslak ürün anon'a kapalı olduğundan servis rolü gerekir; yoksa null (demo açılmaz). /p ve /c bunu KULLANMAZ.
 */
export async function getDemoProduct(slug: string): Promise<Product | null> {
  return (await getDemoPage(slug))?.product ?? null;
}

/**
 * Demo sayfası (/demo/<firma>/<model>): ürün + firması. Satış demosu taslak üründür; aday firmanın yayında ürünü
 * olmadığından firması anon'a görünmez (RLS). Bu yüzden demo ürünün firması da servis rolüyle, aynı sorguda okunur
 * (yalnızca süresi dolmamış demo ürün için; anon'a açık firma sütunlarıyla aynı alanlar).
 */
export async function getDemoPage(slug: string): Promise<{ product: Product; company: Company | null } | null> {
  const yayinda = await getProductPage(slug);
  if (yayinda) return yayinda;
  // Kurgusal örnek ürün: CANLI veritabanında kaydı yok, tanıtım sitesinin örneği yine açılır.
  const ornek = ornekDemoSayfasi(slug);
  if (ornek) return ornek;
  const db = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!db) return null;
  const { data, error } = await db
    .from("products")
    .select(`slug, name, model, serial_range, image_url, model_3d_url, demo_until, status, companies(${FIRMA_ALANLARI})`)
    .eq("slug", slug)
    .maybeSingle();
  check(error, "products");
  if (!data || data.status === "published") return null;
  if (typeof data.demo_until !== "string" || data.demo_until < bugunTr()) return null;
  const firma = data.companies as unknown as FirmaSatiri | null;
  return {
    product: {
      slug: data.slug,
      companySlug: firma?.slug ?? "",
      name: data.name,
      model: data.model,
      serialRange: data.serial_range,
      imageUrl: data.image_url,
      model3dUrl: data.model_3d_url,
      manuals: [],
    },
    company: firma?.name ? firmaEsle(firma) : null,
  };
}

export async function getCompanyProducts(companySlug: string): Promise<Product[]> {
  const db = supabase();
  if (!db) return demoProducts.filter((p) => p.companySlug === companySlug);

  const { data, error } = await db
    .from("products")
    .select("slug, name, model, image_url, model_3d_url, companies!inner(slug)")
    .eq("companies.slug", companySlug)
    .eq("status", "published")
    .order("name");
  check(error, "products");

  return (data ?? []).map((p) => ({
    slug: p.slug,
    companySlug,
    name: p.name,
    model: p.model,
    serialRange: null,
    imageUrl: p.image_url,
    model3dUrl: p.model_3d_url,
    manuals: [],
  }));
}

/** Örnek veri (Supabase yokken): GS1 Digital Link denemesi için pk-200'e atanmış geçerli GTIN-13. */
const DEMO_GTIN: Record<string, string> = { "04006381333931": "pk-200" };

/** GTIN-14 → yayındaki ürünün slug'ı (GS1 Digital Link yönlendirmesi). Yayında değilse ya da yoksa null. */
export async function getSlugByGtin(gtin14: string): Promise<string | null> {
  const db = supabase();
  if (!db) return DEMO_GTIN[gtin14] ?? null;
  const { data, error } = await db.from("products").select("slug").eq("gtin", gtin14).eq("status", "published").maybeSingle();
  // Migration (core_gtin) uygulanmamış ortamda adres 404 olur, hata fırlatmaz.
  if (error && /gtin/.test(error.message)) return null;
  check(error, "products");
  return data?.slug ?? null;
}
