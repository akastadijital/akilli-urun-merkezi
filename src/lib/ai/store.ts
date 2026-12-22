// Sahip: A. Kılavuz parçası deposu ve sohbet kaydı. Veritabanı ayrıntısı burada kalır;
// arama/cevap mantığı (retrieve.ts, answer.ts) yalnızca bu arayüzlere bağlıdır.
import { bugunTr } from "@/lib/tarih";
import type { SupabaseClient } from "@supabase/supabase-js";
import { demoChunks, demoProducts } from "@/lib/demo-data";
import { defaultLocale, kaynakDiliMi } from "@/lib/i18n";
import { ornekDemoKilavuzu } from "@/lib/ornek-demo";
import type { Locale } from "@/lib/types";
import type { LlmToplam } from "./kullanim";

export interface ChunkRecord {
  id: string;
  pageStart: number;
  /** Parça birden çok sayfaya yayılıyorsa son sayfası (pageStart'tan büyükse); kaynak "sayfa 59–60" diye gösterilir. */
  pageEnd?: number;
  sectionTitle: string;
  partTag: string | null;
  isRisk: boolean;
  content: string;
}

export interface LoadedManual {
  productId: string | null;
  chunks: ChunkRecord[];
  /** Parçaların geldiği kılavuz dili (istenen dil yoksa başka bir yayınlanmış dil) */
  manualLocale: Locale;
}

export interface ChunkStore {
  /** Ürün yok/yayında değilse null. Yalnızca YAYINLANMIŞ (onaylı) kılavuzun parçaları gelir. */
  load(productSlug: string, locale: Locale, opts?: { demo?: boolean }): Promise<LoadedManual | null>;
}

export interface ChatLogEntry {
  productId: string | null;
  sessionId: string;
  /** Kullanıcının yazdığı dil (ISO 639-1; sayfa dilleri dışında da olabilir: "pl") */
  locale: string;
  /** Konu özeti (kılavuz bölüm başlığı); soru metni ASLA yazılmaz */
  topic: string | null;
  grounded: boolean;
  risk: boolean;
  handoff: boolean;
  /** Uyarı verildi ama kılavuzda gösterilecek uyarı cümlesi yoktu (genel uyarı): panelde "kılavuzda eksik uyarı". */
  missingWarning?: boolean;
  /** Bu cevap için yapılan LLM çağrılarının jeton toplamı (maliyet ölçümü); çağrı yoksa yok. Kişisel veri değildir. */
  llm?: LlmToplam;
}

export type ChatLogger = (entry: ChatLogEntry) => Promise<void>;

/** Son sayfa yalnızca ilk sayfadan büyükse taşınır (tek sayfalık parçada alan yok; eski kayıtlarda page_end boş olabilir). */
export function sayfaSonu(bas: number | null | undefined, son: number | null | undefined): { pageEnd?: number } {
  return typeof bas === "number" && typeof son === "number" && son > bas ? { pageEnd: son } : {};
}

/** Örnek veri modu (Supabase hiç ayarlı değilken): src/lib/demo-data.ts. */
export function createDemoStore(): ChunkStore {
  return {
    async load(productSlug, locale, opts) {
      const ornek = opts?.demo === true ? ornekDemoKilavuzu(productSlug, locale) : null;
      if (ornek) return ornek;
      const product = demoProducts.find((p) => p.slug === productSlug);
      if (!product) return null;
      const available = product.manuals.map((m) => m.locale).filter(kaynakDiliMi);
      const manualLocale = available.includes(locale) ? locale : available.includes(defaultLocale) ? defaultLocale : (available[0] ?? locale);
      const chunks = (demoChunks[productSlug]?.[manualLocale] ?? []).map((c) => ({ ...c }));
      return { productId: null, chunks, manualLocale };
    },
  };
}

/** Gerçek veritabanı; SERVİS ROLÜ istemcisi gerekir (manual_chunks anon'a kapalıdır). */
export function createSupabaseStore(db: SupabaseClient): ChunkStore {
  return {
    async load(productSlug, locale, opts) {
      const { data: product, error } = await db
        .from("products")
        .select("id, status, demo_until, manuals(id, locale, status, source_locale)")
        .eq("slug", productSlug)
        .maybeSingle();
      if (error) throw new Error(`products sorgusu başarısız: ${error.message}`);
      // Kurgusal örnek ürün (tanıtım sitesi): veritabanında kaydı yoksa yalnızca demo isteğinde dosyadaki örnek kılavuz.
      if (!product) return opts?.demo === true ? ornekDemoKilavuzu(productSlug, locale) : null;

      // Demo istisnası: yalnızca açıkça istenirse VE ürün yayında değilse VE demo süresi dolmamışsa taslak kılavuz okunur.
      // Yayında olmayan ve demosu olmayan ürün (ya da demo bayrağı olmayan istek) her zaman 404/boş: onay kilidi korunur.
      const demoAcik =
        opts?.demo === true &&
        product.status !== "published" &&
        typeof product.demo_until === "string" &&
        product.demo_until >= bugunTr();
      if (product.status !== "published" && !demoAcik) return null;
      const okunabilir = demoAcik ? "draft" : "published";

      const published = ((product.manuals ?? []) as { id: string; locale: Locale; status: string; source_locale: string | null }[]).filter(
        // Çeviri kılavuz (tr/en/de olsa da) yalnızca okunur: asistanın cevabı ve uyarıları üreticinin özgün metninden gelir.
        (m) => m.status === okunabilir && kaynakDiliMi(m.locale) && !m.source_locale,
      );
      // Ürün sayfasıyla aynı sıra (src/app/p/[slug]/page.tsx): istenen dil, yoksa varsayılan dil (en), o da yoksa ilk kılavuz.
      // Önce ilk kılavuza düşülüyordu: asistan sayfada gösterilenden başka dildeki kılavuzdan cevap verebilirdi (A'nın denetimi
      // 2026-12-15).
      const manual =
        published.find((m) => m.locale === locale) ?? published.find((m) => m.locale === defaultLocale) ?? published[0];
      if (!manual) return { productId: product.id, chunks: [], manualLocale: locale };

      // Sayfalı okuma: PostgREST varsayılan 1000 satır sınırı büyük kılavuzu sessizce keserdi (eksik risk parçası).
      const rows: Record<string, unknown>[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error: chunkError } = await db
          .from("manual_chunks")
          .select("id, page_start, page_end, section_title, part_tag, is_risk, content")
          .eq("manual_id", manual.id)
          .order("page_start", { ascending: true })
          .order("ord", { ascending: true })
          .range(from, from + 999);
        if (chunkError) throw new Error(`manual_chunks sorgusu başarısız: ${chunkError.message}`);
        rows.push(...((data ?? []) as Record<string, unknown>[]));
        if (!data || data.length < 1000) break;
      }

      const chunks = rows
        .filter((c) => typeof c.content === "string" && (c.content as string).trim() !== "")
        .map((c) => ({
          id: c.id as string,
          pageStart: (c.page_start as number | null) ?? 0,
          ...sayfaSonu(c.page_start as number | null, c.page_end as number | null),
          sectionTitle: (c.section_title as string | null) ?? "",
          partTag: (c.part_tag as string | null) ?? null,
          isRisk: Boolean(c.is_risk),
          content: c.content as string,
        }));
      return { productId: product.id, chunks, manualLocale: manual.locale };
    },
  };
}

/** chat_logs yazıcısı (servis rolü). Hata cevabı bozmaz; yalnızca günlüğe düşer. */
export function createSupabaseLogger(db: SupabaseClient): ChatLogger {
  return async (e) => {
    const satir: Record<string, unknown> = {
      product_id: e.productId,
      session_id: e.sessionId,
      locale: e.locale,
      topic: e.topic,
      grounded: e.grounded,
      risk: e.risk,
      handoff: e.handoff,
    };
    // İsteğe bağlı sütunlar yalnızca doluyken gönderilir: migration'ı uygulanmamış ortamda (missing_warning 20261216090000,
    // jeton sütunları 20261218090000) sütun hatası alınırsa o alanlar atılıp normal kayıt yine yazılır.
    const uyari = e.missingWarning ? { missing_warning: true } : {};
    const jeton = e.llm
      ? {
          llm_model: e.llm.model,
          llm_calls: e.llm.calls,
          input_tokens: e.llm.input,
          output_tokens: e.llm.output,
          cache_read_tokens: e.llm.cacheRead,
          cache_write_tokens: e.llm.cacheWrite,
        }
      : {};
    let { error } = await db.from("chat_logs").insert({ ...satir, ...uyari, ...jeton });
    if (error && e.llm && /llm_|_tokens/.test(error.message)) ({ error } = await db.from("chat_logs").insert({ ...satir, ...uyari }));
    if (error && e.missingWarning && /missing_warning/.test(error.message)) ({ error } = await db.from("chat_logs").insert(satir));
    if (error) console.error("chat_logs yazılamadı:", error.message);
  };
}
