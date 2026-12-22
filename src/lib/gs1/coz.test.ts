import { beforeEach, describe, expect, it, vi } from "vitest";

const getSlugByGtin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/data", () => ({ getSlugByGtin }));
import { GET as gtinGet } from "@/app/01/[gtin]/route";
import { GET as seriGet } from "@/app/01/[gtin]/21/[serial]/route";

const GTIN = "04006381333931";
const istek = (yol: string, h: Record<string, string> = {}) => new Request(`http://t${yol}`, { headers: h });
const TARAYICI = { accept: "text/html,application/xhtml+xml", "accept-language": "de-DE,de;q=0.9" };

describe("GS1 Digital Link çözümü", () => {
  beforeEach(() => {
    getSlugByGtin.mockReset();
  });

  it("yayındaki ürün: kalıcı ürün sayfasına 307", async () => {
    getSlugByGtin.mockResolvedValue("pk-200");
    const r = await gtinGet(istek(`/01/${GTIN}`), { params: Promise.resolve({ gtin: GTIN }) });
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("http://t/p/pk-200");
    const s = await seriGet(istek(`/01/${GTIN}/21/A1`), { params: Promise.resolve({ gtin: GTIN, serial: "A1" }) });
    expect(s.headers.get("location")).toBe("http://t/p/pk-200");
  });

  it("bilinmeyen ya da bozuk GTIN: 404; bozuk GTIN veritabanına sorulmaz", async () => {
    getSlugByGtin.mockResolvedValue(null);
    expect((await gtinGet(istek(`/01/${GTIN}`), { params: Promise.resolve({ gtin: GTIN }) })).status).toBe(404);
    getSlugByGtin.mockClear();
    expect((await gtinGet(istek("/01/04006381333930"), { params: Promise.resolve({ gtin: "04006381333930" }) })).status).toBe(404);
    expect(getSlugByGtin).not.toHaveBeenCalled();
  });

  it("veritabanı hatası 'ürün yok' sayılmaz: 503 + Retry-After; tarayıcıya dilinde sayfa, okuyucuya JSON", async () => {
    getSlugByGtin.mockRejectedValue(new Error("products sorgusu başarısız: fetch failed"));
    const sus = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const r = await gtinGet(istek(`/01/${GTIN}`, TARAYICI), { params: Promise.resolve({ gtin: GTIN }) });
      expect(r.status).toBe(503);
      expect(r.headers.get("retry-after")).toBe("30");
      expect(r.headers.get("cache-control")).toBe("no-store");
      const html = await r.text();
      expect(html).toContain('<html lang="de" dir="ltr">');
      expect(html).toContain("Not-Halt-Taster");
      expect(html).not.toContain("fetch failed");

      const j = await seriGet(istek(`/01/${GTIN}/21/A1`), { params: Promise.resolve({ gtin: GTIN, serial: "A1" }) });
      expect(j.status).toBe(503);
      expect(await j.json()).toEqual({ error: "unavailable" });
    } finally {
      sus.mockRestore();
    }
  });
});
