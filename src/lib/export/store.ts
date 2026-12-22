// Sahip: A. Dışa aktarma verisi. YALNIZCA yayınlanmış VE onay kaydı olan kılavuz döner (onay kilidi, uygulama katmanı).
import type { SupabaseClient } from "@supabase/supabase-js";
import { demoChunks, demoCompanies, demoProducts } from "@/lib/demo-data";
import { kaynakDiliMi } from "@/lib/i18n";
import type { SayfaDili } from "@/lib/types";
import type { ExportManual } from "./html";

export interface ExportStore {
  /** Ürün/dil yayında değil ya da onaysızsa null. Dil yedeklemesi yapılmaz: istenen dilin kılavuzu ya da null. */
  load(productSlug: string, locale: SayfaDili, revision?: string): Promise<ExportManual | null>;
}

export function createDemoExportStore(): ExportStore {
  return {
    async load(slug, locale, revision) {
      const product = demoProducts.find((p) => p.slug === slug);
      const manual = [...(product?.manuals ?? []), ...(product?.previousManuals ?? [])].find(
        (m) => m.locale === locale && (revision === undefined || m.revision === revision),
      );
      if (!product || !manual) return null;
      const company = demoCompanies.find((c) => c.slug === product.companySlug);
      const chunks = ((kaynakDiliMi(locale) && demoChunks[slug]?.[locale]) || []).map((c) => ({
        pageStart: c.pageStart,
        sectionTitle: c.sectionTitle,
        isRisk: c.isRisk,
        content: c.content,
      }));
      return {
        productName: product.name,
        model: product.model,
        companyName: company?.name ?? "",
        locale,
        revision: manual.revision,
        publishedAt: manual.publishedAt,
        pdfUrl: manual.pdfUrl,
        approvedBy: "Örnek veri",
        approvedAt: null,
        superseded: Boolean(
          product.previousManuals?.some((m) => m.locale === locale && m.revision === manual.revision),
        ),
        chunks,
        errorCodes: [],
      };
    },
  };
}

/** Servis rolü istemcisi gerekir (manual_chunks, error_codes, approvals anon'a kapalı). */
export function createSupabaseExportStore(db: SupabaseClient): ExportStore {
  return {
    async load(slug, locale, revision) {
      const { data: product, error } = await db
        .from("products")
        .select("id, name, model, companies(name), manuals(id, locale, revision, published_at, pdf_url, status, source_locale, source_revision)")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();
      if (error) throw new Error(`products sorgusu başarısız: ${error.message}`);
      if (!product) return null;

      const manual = (
        (product.manuals ?? []) as {
          id: string;
          locale: SayfaDili;
          revision: string;
          published_at: string | null;
          pdf_url: string | null;
          status: string;
          source_locale: string | null;
          source_revision: string | null;
        }[]
      ).find(
        (m) =>
          m.locale === locale &&
          // revizyon verilmezse güncel (yayında); verilirse o revizyon: yayında ya da yerini yenisine bırakmış. Taslak asla.
          (revision === undefined
            ? m.status === "published"
            : m.revision === revision && (m.status === "published" || m.status === "superseded")),
      );
      if (!manual) return null;

      const { data: approval, error: aErr } = await db
        .from("approvals")
        .select("approved_by, approved_at")
        .eq("manual_id", manual.id)
        .order("approved_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (aErr) throw new Error(`approvals sorgusu başarısız: ${aErr.message}`);
      if (!approval) return null; // onaysız kılavuz dışa aktarılmaz

      // Sayfalı okuma (PostgREST 1000 satır sınırı): kılavuz kesilirse dışa aktarılan belge eksik olurdu. Sıra: sayfa, sonra özgün sıra (ord).
      const chunkRows: Record<string, unknown>[] = [];
      for (let from = 0; ; from += 1000) {
        const c = await db
          .from("manual_chunks")
          .select("page_start, section_title, is_risk, content")
          .eq("manual_id", manual.id)
          .order("page_start", { ascending: true })
          .order("ord", { ascending: true })
          .range(from, from + 999);
        if (c.error) throw new Error(`manual_chunks sorgusu başarısız: ${c.error.message}`);
        chunkRows.push(...((c.data ?? []) as Record<string, unknown>[]));
        if ((c.data ?? []).length < 1000) break;
      }
      const chunks = { data: chunkRows, error: null as null };
      const codes = await db.from("error_codes").select("code, meaning, cause, solution_steps, page").eq("manual_id", manual.id).order("code");
      if (codes.error) throw new Error(`error_codes sorgusu başarısız: ${codes.error.message}`);

      const company = product.companies as unknown as { name: string } | null;
      return {
        productName: product.name as string,
        model: product.model as string,
        companyName: company?.name ?? "",
        locale,
        revision: manual.revision,
        publishedAt: manual.published_at,
        pdfUrl: manual.pdf_url,
        approvedBy: approval.approved_by as string,
        approvedAt: approval.approved_at as string | null,
        superseded: manual.status === "superseded",
        source: manual.source_locale ? { locale: manual.source_locale, revision: manual.source_revision ?? "" } : null,
        chunks: (chunks.data ?? []).map((c) => ({
          pageStart: (c.page_start as number | null) ?? 0,
          sectionTitle: (c.section_title as string | null) ?? "",
          isRisk: Boolean(c.is_risk),
          content: c.content as string,
        })),
        errorCodes: (codes.data ?? []).map((e) => ({
          code: e.code as string,
          meaning: (e.meaning as string | null) ?? null,
          page: (e.page as number | null) ?? null,
          cause: (e.cause as string | null) ?? null,
          remedy: (e.solution_steps as string | null) ?? null,
        })),
      };
    },
  };
}
