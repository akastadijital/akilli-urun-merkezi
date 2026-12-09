import { bugunTr } from "./tarih";
import { demoCompanies, demoProducts } from "./demo-data";
import { getServiceSupabase, getSupabase as supabase } from "./supabase";
import type { Company, Locale, ManualVersion, Product } from "./types";

// Supabase ortam değişkenleri yoksa (src/lib/supabase.ts) örnek veriyle çalışır.
// Veritabanı HATASI "ürün yok" sayılmaz: kalıcı QR sayfası 404 yerine hata sayfası gösterir.
function check(error: { message: string } | null, what: string) {
  if (error) throw new Error(`${what} sorgusu başarısız: ${error.message}`);
}

export async function getCompany(slug: string): Promise<Company | null> {
  const db = supabase();
  if (!db) return demoCompanies.find((c) => c.slug === slug) ?? null;

  const { data, error } = await db
    .from("companies")
    .select("slug, name, logo_url, service_whatsapp, service_email")
    .eq("slug", slug)
    .maybeSingle();
  check(error, "companies");
  if (!data) return null;
  return {
    slug: data.slug,
    name: data.name,
    logoUrl: data.logo_url,
    serviceWhatsapp: data.service_whatsapp,
    serviceEmail: data.service_email,
  };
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
  const db = supabase();
  if (!db) return demoProducts.find((p) => p.slug === slug) ?? null;

  const ALANLAR =
    "slug, name, model, serial_range, image_url, model_3d_url, companies(slug), manuals(locale, revision, published_at, pdf_url, status)";
  const sorgu = (alanlar: string) =>
    db.from("products").select(alanlar).eq("slug", slug).eq("status", "published").maybeSingle<UrunSatiri>();
  let { data, error } = await sorgu(`${ALANLAR}, declaration_url`);
  // Migration (core_uygunluk_beyani) uygulanmamış ortamda kalıcı QR sayfası bozulmasın: alan olmadan oku.
  if (error && /declaration_url/.test(error.message)) ({ data, error } = await sorgu(ALANLAR));
  check(error, "products");
  if (!data) return null;

  const company = data.companies as unknown as { slug: string } | null;
  const manuals = (data.manuals ?? []) as {
    locale: Locale;
    revision: string;
    published_at: string;
    pdf_url: string;
    status: string;
  }[];

  return {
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
        revision: m.revision,
        publishedAt: m.published_at,
        pdfUrl: m.pdf_url,
      })),
    previousManuals: manuals
      .filter((m) => m.status === "superseded")
      .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
      .map<ManualVersion>((m) => ({
        locale: m.locale,
        revision: m.revision,
        publishedAt: m.published_at,
        pdfUrl: m.pdf_url,
      })),
  };
}

/**
 * /demo sayfası için ürün: yayındaysa getProduct ile aynı; değilse süresi dolmamış satış demosu (products.demo_until).
 * Taslak ürün anon'a kapalı olduğundan servis rolü gerekir; yoksa null (demo açılmaz). /p ve /c bunu KULLANMAZ.
 */
export async function getDemoProduct(slug: string): Promise<Product | null> {
  const yayinda = await getProduct(slug);
  if (yayinda) return yayinda;
  const db = getServiceSupabase();
  if (!db) return null;
  const { data, error } = await db
    .from("products")
    .select("slug, name, model, serial_range, image_url, model_3d_url, demo_until, status, companies(slug)")
    .eq("slug", slug)
    .maybeSingle();
  check(error, "products");
  if (!data || data.status === "published") return null;
  if (typeof data.demo_until !== "string" || data.demo_until < bugunTr()) return null;
  const company = data.companies as unknown as { slug: string } | null;
  return {
    slug: data.slug,
    companySlug: company?.slug ?? "",
    name: data.name,
    model: data.model,
    serialRange: data.serial_range,
    imageUrl: data.image_url,
    model3dUrl: data.model_3d_url,
    manuals: [],
  };
}

export async function getCompanyProducts(companySlug: string): Promise<Product[]> {
  const db = supabase();
  if (!db) return demoProducts.filter((p) => p.companySlug === companySlug);

  const { data, error } = await db
    .from("products")
    .select("slug, name, model, image_url, companies!inner(slug)")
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
    model3dUrl: null,
    manuals: [],
  }));
}
