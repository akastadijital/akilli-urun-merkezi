import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { answerQuestion } from "./ai/answer";
import { createSupabaseStore } from "./ai/store";
import { ORNEK_SLUG, ORNEK_YOL, ornekDemoSayfasi } from "./ornek-demo";

/** products sorgusu verilen satırı döndürür (CANLI: örnek ürünün kaydı yok = null). */
const db = (urun: unknown) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: urun, error: null }) }) }) }) }) as unknown as SupabaseClient;

describe("tanıtım sitesinin örnek ürünü (CANLI veritabanında kaydı yok)", () => {
  it("site bağlantısı örnek sayfayı gösterir; başka ürün için örnek dönmez", () => {
    expect(ORNEK_YOL).toBe(`/demo/${ornekDemoSayfasi(ORNEK_SLUG)?.product.companySlug}/${ORNEK_SLUG}`);
    expect(ornekDemoSayfasi("baska-urun")).toBeNull();
  });

  it("yalnızca demo isteğinde ve yalnızca kayıt yoksa dosyadaki örnek kılavuz okunur", async () => {
    const canli = createSupabaseStore(db(null));
    expect((await canli.load(ORNEK_SLUG, "de", { demo: true }))?.chunks).toHaveLength(6);
    expect(await canli.load(ORNEK_SLUG, "de")).toBeNull();
    expect(await canli.load("baska-urun", "de", { demo: true })).toBeNull();
    // Kaydı olan ama yayında olmayan ürün: onay kilidi korunur, örneğe düşülmez.
    const taslak = createSupabaseStore(db({ id: "u", status: "draft", demo_until: null, manuals: [] }));
    expect(await taslak.load(ORNEK_SLUG, "de", { demo: true })).toBeNull();
  });

  it("sitede gösterilen E-12 sorusu üç dilde sayfa 20'den, uyarıyla cevaplanır", async () => {
    for (const locale of ["tr", "en", "de"] as const) {
      const a = await answerQuestion({ productSlug: ORNEK_SLUG, locale, sessionId: "s", question: "E-12", demo: true }, { store: createSupabaseStore(db(null)) });
      expect(a?.handoff, locale).toBe(false);
      expect(a?.sources[0].pageStart, locale).toBe(20);
      expect(a?.risk, locale).toBe(true);
    }
  });
});
