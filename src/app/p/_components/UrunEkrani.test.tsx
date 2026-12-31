// @vitest-environment node
// Ürün ekranı: hangi kılavuz gösterilir, asistan hangisini kaynak alır, uyarılar sayfanın dilinde mi.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getDict, sayfaDilleri } from "@/lib/i18n";
import type { ManualVersion, Product, SayfaDili } from "@/lib/types";
import { KilavuzOkuyucu } from "./KilavuzOkuyucu";
import { kaynakDiliSec, kilavuzSec, UrunEkrani } from "./UrunEkrani";

const m = (locale: SayfaDili): ManualVersion => ({ locale, revision: "Rev. 2", publishedAt: "2026-12-01", pdfUrl: `https://ornek.example/${locale}.pdf` });
const urun = (...diller: SayfaDili[]) =>
  ({ slug: "x-1", companySlug: "x", name: "Makine", model: "X-1", serialRange: null, imageUrl: null, model3dUrl: null, manuals: diller.map(m) }) as unknown as Product;
const ciz = (p: Product, dil: SayfaDili) =>
  renderToStaticMarkup(createElement(UrunEkrani, { product: p, company: null, dil, dilElle: true, sekme: "asistan", model: null }));

describe("kılavuz ve kaynak dili seçimi", () => {
  it("çeviri kılavuz sayfada gösterilir ama asistanın kaynağı olmaz", () => {
    const k = [m("fr"), m("de"), m("tr")];
    expect(kilavuzSec(k, "fr")?.locale).toBe("fr");
    expect(kaynakDiliSec(k, "fr")).toBe("de");
    expect(kaynakDiliSec([...k, m("en")], "fr")).toBe("en");
    expect(kaynakDiliSec(k, "tr")).toBe("tr");
  });
  it("çevirinin kaynağı, yayındaki başka özgün kılavuza yeğlenir; tr/en/de çeviri de kaynak olmaz", () => {
    const k = [{ ...m("fr"), sourceLocale: "tr" as const }, m("en"), m("tr"), { ...m("de"), sourceLocale: "tr" as const }];
    expect(kaynakDiliSec(k, "fr")).toBe("tr");
    expect(kaynakDiliSec(k, "de")).toBe("tr");
    expect(kaynakDiliSec(k, "it")).toBe("en");
  });
});

describe("asistanın sayfa numaraları hangi belgeye ait", () => {
  it("fr kılavuz gösterilirken asistan en kılavuzdan cevap verir: not ve o belgenin bağlantısı", () => {
    const h = ciz(urun("fr", "en"), "fr");
    expect(h).toContain('data-testid="asistan-kaynak-notu"');
    expect(h).toContain("notice en anglais");
    expect(h).toContain("slug=x-1&amp;locale=en&amp;format=pdf");
  });
  it("sayfa ve asistan aynı kılavuzu kullanıyorsa not yok", () => {
    expect(ciz(urun("en"), "fr")).not.toContain("asistan-kaynak-notu");
    expect(ciz(urun("tr", "en"), "tr")).not.toContain("asistan-kaynak-notu");
  });
  it.each(sayfaDilleri)("%s: emniyet kutusu her dilde dolu, sayfa kendi dili ve yönüyle", (dil) => {
    const h = ciz(urun("en"), dil);
    expect(h).toContain(`<div lang="${dil}" dir="${dil === "ar" ? "rtl" : "ltr"}"`);
    expect(h).toContain("LOTO");
    expect(h).not.toContain("undefined");
  });
});

it("kılavuzu olmayan ürün: yalnızca 3D sekmesi; 3D de yoksa kılavuz ve asistan durur", () => {
  const model = { glbUrl: "/3d/a.glb", boyut: null, parts: [], urun: { name: "M", model: "1" }, iletisim: null } as unknown as Parameters<typeof UrunEkrani>[0]["model"];
  const h = (mod: typeof model, p: Product) => renderToStaticMarkup(createElement(UrunEkrani, { product: p, company: null, dil: "tr", dilElle: true, sekme: "kilavuz", model: mod }));
  expect(h(model, urun())).toContain('id="sekme-3d"');
  expect(h(model, urun())).not.toMatch(/sekme-kilavuz|sekme-asistan/);
  for (const x of [h(null, urun()), h(model, urun("tr"))]) expect(x).toMatch(/id="sekme-kilavuz"[\s\S]*id="sekme-asistan"/);
});

describe("kılavuzu olmayan ürün: sayfada kılavuz yok notu, istek bağlantısı ve genel güvenlik kutusu", () => {
  const model = { glbUrl: "/3d/a.glb", boyut: null, parts: [], urun: { name: "M", model: "1" }, iletisim: null } as unknown as Parameters<typeof UrunEkrani>[0]["model"];
  const firma = (ek: object) => ({ slug: "x", name: "Firma", logoUrl: null, serviceWhatsapp: null, serviceEmail: null, ...ek }) as unknown as Parameters<typeof UrunEkrani>[0]["company"];
  const h = (dil: SayfaDili, company: ReturnType<typeof firma> | null, mod = model) => renderToStaticMarkup(createElement(UrunEkrani, { product: urun(), company, dil, dilElle: true, sekme: "3d", model: mod }));
  it.each(sayfaDilleri)("%s", (dil) => {
    const s = h(dil, firma({ serviceWhatsapp: "+90 500 000 00 00" }));
    const t = getDict(dil);
    expect(s).toContain(t.noManual);
    expect(s).toContain(t.safetyGeneral);
    expect(s).toContain(`https://wa.me/905000000000?text=${encodeURIComponent(t.requestManualMessage("Makine", "X-1"))}`);
    expect(s).not.toContain(t.safetySheet);
    // Not ve kutu sekmelerin dışındadır: 3D sekmesindeyken de görünür.
    expect(s.indexOf('data-testid="kilavuz-yok"')).toBeLessThan(s.indexOf('id="sekme-3d"'));
  });
  it("yalnız e-posta: e-posta bağlantısı; kanal yoksa bağlantı yok, not durur; 3D'siz üründe tek kez", () => {
    expect(h("tr", firma({ serviceEmail: "s@a.co" }))).toContain("mailto:s@a.co?subject=K%C4%B1lavuzu%20isteyin");
    const s = h("tr", firma({}));
    expect(s).toContain(getDict("tr").noManual);
    expect(s).not.toMatch(/wa\.me|mailto:/);
    expect(h("tr", firma({}), null).match(/data-testid="kilavuz-yok"/g)).toHaveLength(1);
  });
});

it("okuyucu: Arapça sayfada İngilizce kılavuz; uyarı Arapça ve sağdan sola, metin İngilizce", () => {
  const t = { icindekiler: "i", sayfa: "صفحة", hataKodlari: "h", risk: "خطر", yukleniyor: "", yuklenemedi: "", tekrar: "" };
  const hazir = { revizyon: "", hataKodlari: [], bolumler: [{ no: 1, baslik: "Blade", sayfa: 3, parcalar: [{ sayfa: 3, risk: true, metin: "" }] }] };
  const h = renderToStaticMarkup(createElement(KilavuzOkuyucu, { hazir, revizyon: "", dil: "en", yon: "ltr", sayfaDili: "ar", sayfaYon: "rtl", t }));
  expect(h).toContain('<ol lang="en" dir="ltr"');
  // Metni olmayan (demo içindekiler) riskli bölüm de ekran okuyucuya söylenir.
  expect(h).toContain('<span lang="ar" dir="rtl" class="sr-only">خطر</span>');
});
