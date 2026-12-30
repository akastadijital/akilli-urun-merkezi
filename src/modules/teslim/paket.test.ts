import { describe, expect, it } from "vitest";
import type { ExportManual } from "@/lib/export/html";
import { teslimDosyalari, type TeslimUrunu } from "./paket";

const man = (ek: Partial<ExportManual> = {}): ExportManual => ({
  productName: "Dolum <1>", model: "D-1", companyName: "Firma", locale: "tr", revision: "Rev. 2", publishedAt: "2026-12-01", pdfUrl: "https://gizli.example/kaynak/x.pdf",
  approvedBy: "Ada", approvedAt: null, superseded: false, chunks: [{ pageStart: 3, sectionTitle: "Temizlik", isRisk: true, content: "Fişi çekin." }], errorCodes: [], ...ek,
});
const pdf = new TextEncoder().encode("%PDF");
const urun = (kilavuzlar: TeslimUrunu["kilavuzlar"], ek: Partial<TeslimUrunu> = {}): TeslimUrunu => ({ slug: "d-1", ad: "Dolum <1>", model: "D-1", kilavuzlar, model3d: null, qr: pdf, ...ek });
const firma = { slug: "firma", ad: "Firma", whatsapp: "905000000000", eposta: "servis@firma.example", kok: "https://qr.firma.example" };
const oku = (d: Record<string, Uint8Array>, yol: string) => new TextDecoder().decode(d[yol]);

describe("teslim paketi", () => {
  const d = teslimDosyalari(
    firma,
    [urun([
      { m: man(), pdf }, { m: man({ locale: "ar", chunks: [{ pageStart: 3, sectionTitle: "x", isRisk: false, content: "y" }] }), pdf: null },
      { m: man({ revision: "Rev. 1", superseded: true }), pdf }, { m: man({ revision: "Rev 1", superseded: true }), pdf },
    ], { model3d: pdf })],
    "2026-12-22",
  );
  it("basılı QR yolları klasör olarak durur; her sayfadaki göreli bağlantı pakette vardır", () => {
    expect(Object.keys(d)).toEqual(expect.arrayContaining(["index.html", "p/d-1/index.html", "c/firma/index.html", "p/d-1/tr.html", "p/d-1/tr.pdf", "p/d-1/tr-guvenlik.html", "qr/d-1.png", "3d/d-1.glb", "OKU-BENI.txt"]));
    for (const yol of Object.keys(d).filter((x) => x.endsWith(".html")))
      for (const [, h] of oku(d, yol).matchAll(/href="([^"]+)"/g)) {
        if (/^(https?|mailto):/.test(h)) continue;
        expect(d[new URL(h, `http://x/${yol}`).pathname.slice(1)], `${yol} → ${h}`).toBeDefined();
      }
  });
  it("PDF pakettekine bağlanır, depomuzun adresi yazılmaz; PDF dosyası yoksa üreticinin adresi kalır", () => {
    expect(oku(d, "p/d-1/tr.html")).toContain('href="tr.pdf"');
    expect(oku(d, "p/d-1/tr.html")).not.toContain("gizli.example");
    expect(oku(d, "p/d-1/ar.html")).toContain("https://gizli.example/kaynak/x.pdf");
  });
  it("eski revizyonlar ayrı, uyarılı ve birbirini ezmez; föy yalnızca güncel ve riskli kılavuza", () => {
    expect(oku(d, "p/d-1/onceki-rev-1-tr.html")).toContain("Rev. 1");
    expect(d["p/d-1/onceki-rev-1-2-tr.html"]).toBeDefined();
    expect(oku(d, "p/d-1/index.html").indexOf("<details>")).toBeLessThan(oku(d, "p/d-1/index.html").indexOf("onceki-rev-1-tr.html"));
    expect(Object.keys(d).filter((x) => x.includes("guvenlik"))).toEqual(["p/d-1/tr-guvenlik.html"]);
    expect(oku(d, "p/d-1/tr-guvenlik.html")).toContain("https://qr.firma.example/p/d-1");
  });
  it("adlar kaçırılır; kalıcı adres yoksa QR pakete girmez ve nedeni yazar", () => {
    expect(oku(d, "index.html")).toContain("Dolum &lt;1&gt;");
    const adressiz = teslimDosyalari({ ...firma, kok: null }, [urun([{ m: man(), pdf }], { qr: null })], "t");
    expect(oku(adressiz, "OKU-BENI.txt")).toMatch(/QR etiketleri bu pakette yok/);
    expect(Object.keys(adressiz).some((x) => x.startsWith("qr/"))).toBe(false);
    expect(oku(d, "OKU-BENI.txt")).toContain("https://qr.firma.example/p/<ürün>");
  });
});
