import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { demoCompanies, demoProducts } from "./demo-data";
import type { Company, Locale, ManualVersion, Product } from "./types";

// Supabase ortam değişkenleri yoksa örnek veriyle çalışır.
function supabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function getCompany(slug: string): Promise<Company | null> {
  const db = supabase();
  if (!db) return demoCompanies.find((c) => c.slug === slug) ?? null;

  const { data } = await db
    .from("companies")
    .select("slug, name, logo_url, service_whatsapp, service_email")
    .eq("slug", slug)
    .maybeSingle();
  if (!data) return null;
  return {
    slug: data.slug,
    name: data.name,
    logoUrl: data.logo_url,
    serviceWhatsapp: data.service_whatsapp,
    serviceEmail: data.service_email,
  };
}

export async function getProduct(slug: string): Promise<Product | null> {
  const db = supabase();
  if (!db) return demoProducts.find((p) => p.slug === slug) ?? null;

  const { data } = await db
    .from("products")
    .select(
      "slug, name, model, serial_range, image_url, model_3d_url, companies(slug), manuals(locale, revision, published_at, pdf_url, status)",
    )
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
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
    manuals: manuals
      .filter((m) => m.status === "published")
      .map<ManualVersion>((m) => ({
        locale: m.locale,
        revision: m.revision,
        publishedAt: m.published_at,
        pdfUrl: m.pdf_url,
      })),
  };
}

export async function getCompanyProducts(companySlug: string): Promise<Product[]> {
  const db = supabase();
  if (!db) return demoProducts.filter((p) => p.companySlug === companySlug);

  const { data } = await db
    .from("products")
    .select("slug, name, model, image_url, companies!inner(slug)")
    .eq("companies.slug", companySlug)
    .eq("status", "published")
    .order("name");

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
