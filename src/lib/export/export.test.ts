import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/export/route";
import { createSupabaseExportStore } from "./store";
import { kaliciKok, renderSafetySheetHtml, riskliBolumSayisi } from "./guvenlik";
import { esc, exportFileName, renderManualHtml, safeHttpUrl, type ExportManual } from "./html";

const base: ExportManual = {
  productName: "Makine <b>",
  model: "X-1",
  companyName: "Firma & Ortakları",
  locale: "tr",
  revision: "Rev. 1.0",
  publishedAt: "2026-12-07",
  pdfUrl: "https://ornek.test/k.pdf",
  approvedBy: "Teknik Sorumlu",
  approvedAt: "2026-12-07T10:00:00Z",
  chunks: [
    { pageStart: 12, sectionTitle: "Basınç", isRisk: true, content: "Satır 1\nSatır 2\n\n<script>alert(1)</script>" },
    { pageStart: 3, sectionTitle: "Giriş", isRisk: false, content: "Merhaba" },
  ],
  errorCodes: [{ code: "E-12", meaning: "Aşırı basınç", page: 12 }],
};

describe("renderManualHtml", () => {
  const html = renderManualHtml(base);
  it("kaçışlar: betik/etiket metin olarak çıkar", () => {
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Makine &lt;b&gt;");
    expect(html).toContain("Firma &amp; Ortakları");
  });
  it("revizyon, onay, sayfa, hata kodu, risk uyarısı var", () => {
    expect(html).toContain("Rev. 1.0");
    expect(html).toContain("Teknik Sorumlu");
    expect(html).toContain("Sayfa 12");
    expect(html).toContain("E-12");
    expect(html).toContain('role="alert"');
    expect(html).toContain('<html lang="tr" dir="ltr">');
  });
  it("dış kaynak ve betik yok", () => {
    expect(html).not.toMatch(/<script|<link |<img |@import/);
  });
  it("uzun kesintisiz dizi (içindekiler noktaları, adres) 375px'te taşmaz: kılavuz ve föy kırılır", () => {
    expect(html).toMatch(/body\{[^}]*overflow-wrap:anywhere/);
    expect(renderSafetySheetHtml(base, "")).toMatch(/body\{[^}]*overflow-wrap:anywhere/);
  });
  it("yalnızca http(s) PDF bağlantısı", () => {
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("#")).toBeNull();
    expect(safeHttpUrl("https://a.test/x.pdf")).toBe("https://a.test/x.pdf");
    expect(renderManualHtml({ ...base, pdfUrl: "javascript:alert(1)" })).not.toContain("javascript:");
  });
  it("dosya adı güvenli", () => {
    expect(exportFileName("pk-200", { locale: "tr", revision: 'Rev. 1.0 "x"/..' })).toBe("pk-200-tr-rev-1-0-x.html");
    expect(esc(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
  });
});

const get = (qs: string) => GET(new Request(`http://localhost/api/export?${qs}`));

describe("GET /api/export (örnek veri modu)", () => {
  it("html: indirilebilir dosya, onaylı kılavuz metni", async () => {
    const res = await get("slug=pk-200&locale=tr&format=html");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="pk-200-tr-.*\.html"$/);
    expect(await res.text()).toContain("Basınç sensörü");
  });
  it("pdf: bağlantı yoksa 404 (örnek veride pdf_url '#')", async () => {
    expect((await get("slug=pk-200&locale=tr&format=pdf")).status).toBe(404);
  });
  it("bilinmeyen ürün 404; geçersiz parametre 400", async () => {
    expect((await get("slug=yok-urun&locale=tr")).status).toBe(404);
    expect((await get("slug=pk-200&locale=xx")).status).toBe(400);
    expect((await get("slug=../etc&locale=tr")).status).toBe(400);
    expect((await get("slug=pk-200&locale=tr&format=zip")).status).toBe(400);
  });
});

describe("eski revizyonlar (2023/1230: erişilebilir kalır, açıkça işaretli)", () => {
  it("superseded kılavuzun dosyasında geçersiz uyarısı var; güncelde yok", () => {
    expect(renderManualHtml({ ...base, superseded: true })).toContain("geçersizdir");
    expect(renderManualHtml(base)).not.toContain("geçersizdir");
  });

  function fakeDb(manuals: { id: string; locale: string; revision: string; status: string }[]) {
    const product = {
      id: "p1",
      name: "M",
      model: "X",
      companies: { name: "F" },
      manuals: manuals.map((m) => ({ ...m, published_at: "2026-01-01", pdf_url: "https://o.test/k.pdf" })),
    };
    const sonuc = (data: unknown) => {
      const p = Promise.resolve({ data, error: null });
      const z: Record<string, unknown> = { order: () => z, range: () => p, then: p.then.bind(p) };
      return z;
    };
    const rows = (data: unknown) => ({ eq: () => sonuc(data) });
    return {
      from(t: string) {
        if (t === "products")
          return {
            select: () => ({
              eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: product, error: null }) }) }),
            }),
          };
        if (t === "approvals")
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({ data: { approved_by: "T", approved_at: null }, error: null }),
                  }),
                }),
              }),
            }),
          };
        return { select: () => rows([]) };
      },
    } as never;
  }
  const manuals = [
    { id: "a", locale: "tr", revision: "Rev. 2", status: "published" },
    { id: "b", locale: "tr", revision: "Rev. 1", status: "superseded" },
    { id: "c", locale: "tr", revision: "Rev. 3", status: "draft" },
  ];

  it("revizyon verilmezse güncel; verilirse eski (superseded işaretli); taslak asla", async () => {
    const store = createSupabaseExportStore(fakeDb(manuals));
    expect((await store.load("x", "tr"))?.revision).toBe("Rev. 2");
    const eski = await store.load("x", "tr", "Rev. 1");
    expect(eski).toMatchObject({ revision: "Rev. 1", superseded: true });
    expect(await store.load("x", "tr", "Rev. 3")).toBeNull();
    expect(await store.load("x", "tr", "Rev. 9")).toBeNull();
  });

  it("route: geçersiz revision 400", async () => {
    const r = await GET(new Request("http://t/api/export?slug=pk-200&locale=tr&revision=%3Cscript%3E"));
    expect(r.status).toBe(400);
  });
});

describe("güvenlik föyü (2023/1230: temel güvenlik bilgisi baskıya hazır)", () => {
  it("yalnızca riskli bölümler, metin kesilmeden ve kaçışlanarak; sayfa ve revizyon var; betik/dış kaynak yok", () => {
    const html = renderSafetySheetHtml(base, "https://qr.ornek.test/p/x-1");
    expect(html).toContain("Basınç");
    expect(html).toContain("Kılavuz sayfası 12");
    expect(html).not.toContain("Merhaba");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Rev. 1.0");
    expect(html).toContain("Teknik Sorumlu");
    expect(html).toContain("https://qr.ornek.test/p/x-1");
    expect(html).not.toMatch(/<script|<link|src=|@import/i);
    expect(riskliBolumSayisi(base)).toBe(1);
  });
  it("devam parçası bölümün adını taşır; işlemenin (part N) işareti basılmaz", () => {
    const h = renderSafetySheetHtml({ ...base, chunks: [{ pageStart: 5, sectionTitle: "APRÈS UTILISATION (part 2)", isRisk: true, content: "x" }] }, null);
    expect(h).toContain("⚠ APRÈS UTILISATION <small>");
    expect(h).not.toContain("(part 2)");
  });
  it("riskli bölüm yoksa genel uyarı + açıklama; geçersiz adres yazılmaz; eski revizyon işaretli", () => {
    const html = renderSafetySheetHtml(
      { ...base, superseded: true, chunks: [{ pageStart: 1, sectionTitle: "Giriş", isRisk: false, content: "x" }] },
      "javascript:alert(1)",
    );
    expect(html).toContain("risk olarak işaretlenmiş bölüm yok");
    expect(html).toContain("LOTO");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("geçersiz bir revizyona");
  });
  it.each(["en", "de"] as const)("%s dilinde başlık", (locale) => {
    const html = renderSafetySheetHtml({ ...base, locale }, null);
    expect(html).toContain(locale === "en" ? "Essential safety information" : "Grundlegende Sicherheitsinformationen");
    expect(html).toContain(`lang="${locale}"`);
  });
  it("route: format=guvenlik tarayıcıda açılır (inline), sıkı CSP, ürün adresi var", async () => {
    const res = await get("slug=pk-200&locale=tr&format=guvenlik");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/^inline; filename="pk-200-tr-.*-guvenlik\.html"$/);
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; style-src 'unsafe-inline'");
    const html = await res.text();
    expect(html).toContain("Temel güvenlik bilgileri");
    // yerel istek (localhost): basılınca işe yaramayan adres yazılmaz
    expect(html).not.toContain("localhost");
    expect(html).not.toContain("/p/pk-200");
    expect((await get("slug=yok-urun&locale=tr&format=guvenlik")).status).toBe(404);
  });
});

describe("föy adresi: yalnızca kalıcı adres", () => {
  it("yerel/geri döngü adresleri null; gerçek alan adı kökü döner", () => {
    for (const u of ["http://localhost:3000/x", "http://127.0.0.1:64565/x", "http://[::1]:3000/x", "http://app.localhost/x", "http://0.0.0.0/x"]) {
      expect(kaliciKok(new URL(u)), u).toBeNull();
    }
    expect(kaliciKok(new URL("https://qr.ornek.com.tr/api/export?x=1"))).toBe("https://qr.ornek.com.tr");
  });
  it("SITE_URL varsa yerel istekte de kalıcı adres yazılır", async () => {
    const eski = process.env.SITE_URL;
    process.env.SITE_URL = "https://qr.ornek.com.tr/";
    try {
      const html = await (await get("slug=pk-200&locale=tr&format=guvenlik")).text();
      expect(html).toContain("https://qr.ornek.com.tr/p/pk-200");
    } finally {
      if (eski === undefined) delete process.env.SITE_URL;
      else process.env.SITE_URL = eski;
    }
  });
});
