import { describe, expect, it } from "vitest";
import { dumanGecti, dumanTesti } from "./duman";

const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'";
const GUVENLI = {
  "content-security-policy": CSP,
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
};
const NOINDEX = '<html><head><meta name="robots" content="noindex"/></head></html>';

type Yanit = { durum: number; govde?: string; baslik?: Record<string, string> };
/** Sahte site: yol → yanıt. Tanımsız yol 404. İstekleri kaydeder. */
function site(yollar: Record<string, Yanit>) {
  const istekler: { yol: string; init?: RequestInit }[] = [];
  const getir = async (url: string, init?: RequestInit) => {
    const yol = new URL(url).pathname;
    istekler.push({ yol, init });
    const y = yollar[yol] ?? (yol.startsWith("/p/olmayan-") ? yollar["/p/olmayan"] : undefined) ?? { durum: 404 };
    return new Response(y.durum === 204 ? null : (y.govde ?? ""), { status: y.durum, headers: y.baslik });
  };
  return { getir, istekler };
}

const SAGLAM: Record<string, Yanit> = {
  "/api/saglik": { durum: 204 },
  "/": { durum: 200, govde: "<html></html>", baslik: GUVENLI },
  "/p/makine-1": { durum: 200, govde: "<html><head></head></html>" },
  "/p/olmayan": { durum: 200, govde: NOINDEX },
  "/p/pk-200": { durum: 200, govde: NOINDEX },
  "/demo/ornek-makine/pk-200": { durum: 200, govde: "<html>PK-200</html>" },
  "/admin": { durum: 401 },
  "/gizlilik": { durum: 200, govde: '<p data-isletici="var">' },
  "/robots.txt": { durum: 200, govde: "User-agent: *" },
  "/sitemap.xml": { durum: 200, govde: "<urlset><url><loc>https://ornek.com/</loc></url></urlset>" },
  "/api/chat": { durum: 200, govde: JSON.stringify({ answer: "Merhaba", sources: [], risk: false, handoff: false }) },
};
const bul = (s: Awaited<ReturnType<typeof dumanTesti>>, ad: string) => s.find((x) => x.ad === ad);

describe("dumanTesti", () => {
  it("sağlam canlı site: hata yok, geçer", async () => {
    const { getir } = site(SAGLAM);
    const s = await dumanTesti("https://ornek.com", { urun: "makine-1", canli: true, sohbet: true }, getir);
    expect(s.filter((x) => x.seviye !== "tamam")).toEqual([]);
    expect(dumanGecti(s)).toBe(true);
  });

  it("SITE_URL tanımsız (boş site haritası) ve panel kapalı: canlıda hata, değilse uyarı", async () => {
    const yollar = { ...SAGLAM, "/sitemap.xml": { durum: 200, govde: "<urlset></urlset>" }, "/admin": { durum: 404 } };
    const canli = await dumanTesti("https://ornek.com", { urun: "makine-1", canli: true }, site(yollar).getir);
    expect(bul(canli, "SITE_URL")?.seviye).toBe("hata");
    expect(bul(canli, "/admin koruması")?.seviye).toBe("hata");
    const yerel = await dumanTesti("https://ornek.com", { urun: "makine-1" }, site(yollar).getir);
    expect(bul(yerel, "SITE_URL")?.seviye).toBe("uyari");
    expect(dumanGecti(yerel)).toBe(true);
  });

  it("gizlilik sayfasında işletici yoksa canlıda hata, değilse uyarı", async () => {
    const yollar = { ...SAGLAM, "/gizlilik": { durum: 200, govde: '<p data-isletici="yok">' } };
    expect(bul(await dumanTesti("https://ornek.com", { canli: true }, site(yollar).getir), "Gizlilik: işletici")?.seviye).toBe("hata");
    expect(bul(await dumanTesti("https://ornek.com", {}, site(yollar).getir), "Gizlilik: işletici")?.seviye).toBe("uyari");
  });

  it("site haritası başka adresi (ör. localhost) gösterirse hata", async () => {
    const yollar = { ...SAGLAM, "/sitemap.xml": { durum: 200, govde: "<urlset><url><loc>http://localhost:3000/</loc></url></urlset>" } };
    const s = await dumanTesti("https://ornek.com", {}, site(yollar).getir);
    expect(bul(s, "SITE_URL")).toMatchObject({ seviye: "hata", ayrinti: expect.stringContaining("localhost") });
  });

  it("eksik güvenlik başlıkları, CSP ve HSTS yakalanır", async () => {
    const yollar = { ...SAGLAM, "/": { durum: 200, govde: "", baslik: { "x-frame-options": "SAMEORIGIN" } } };
    const s = await dumanTesti("https://ornek.com", {}, site(yollar).getir);
    expect(bul(s, "CSP başlığı")?.seviye).toBe("hata");
    expect(bul(s, "Güvenlik başlıkları")?.ayrinti).toContain("X-Frame-Options: DENY");
    expect(bul(s, "HSTS")?.seviye).toBe("hata");
  });

  it("parolasız açılan panel, dizinlenen olmayan ürün ve canlıda görünen örnek ürün hata", async () => {
    const yollar = {
      ...SAGLAM,
      "/admin": { durum: 200 },
      "/p/olmayan": { durum: 200, govde: "<html></html>" },
      "/p/pk-200": { durum: 200, govde: "<html></html>" },
    };
    const s = await dumanTesti("https://ornek.com", { canli: true }, site(yollar).getir);
    expect(bul(s, "/admin koruması")?.seviye).toBe("hata");
    expect(bul(s, "Olmayan ürün")?.seviye).toBe("hata");
    expect(bul(s, "Örnek veri yok")?.seviye).toBe("hata");
    expect(dumanGecti(s)).toBe(false);
  });

  it("ürün sayfası noindex ya da 404 ise hata; http adres canlıda hata", async () => {
    const yollar = { ...SAGLAM, "/p/makine-1": { durum: 200, govde: NOINDEX } };
    const s = await dumanTesti("http://ornek.com", { urun: "makine-1", canli: true }, site(yollar).getir);
    expect(bul(s, "/p/makine-1")?.seviye).toBe("hata");
    expect(bul(s, "HTTPS")?.seviye).toBe("hata");
  });

  it("sohbet: servise aktaran cevap hata; istek LLM'siz 'merhaba' ve kişisel veri taşımaz", async () => {
    const yollar = { ...SAGLAM, "/api/chat": { durum: 200, govde: JSON.stringify({ answer: "x", sources: [], risk: false, handoff: true }) } };
    const { getir, istekler } = site(yollar);
    const s = await dumanTesti("https://ornek.com", { urun: "makine-1", sohbet: true }, getir);
    expect(bul(s, "Sohbet")?.seviye).toBe("hata");
    const govde = JSON.parse(String(istekler.find((i) => i.yol === "/api/chat")?.init?.body));
    expect(govde).toMatchObject({ productSlug: "makine-1", question: "merhaba" });
    expect(govde.sessionId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(Object.keys(govde).sort()).toEqual(["locale", "productSlug", "question", "sessionId"]);
  });

  it("sohbet bayrağı yoksa /api/chat'e istek gitmez; ulaşılamayan site hata verir", async () => {
    const { getir, istekler } = site(SAGLAM);
    await dumanTesti("https://ornek.com", { urun: "makine-1" }, getir);
    expect(istekler.some((i) => i.yol === "/api/chat")).toBe(false);
    const s = await dumanTesti("https://ornek.com", {}, async () => {
      throw new Error("ECONNREFUSED");
    });
    expect(dumanGecti(s)).toBe(false);
    expect(s[0].ayrinti).toContain("ECONNREFUSED");
  });
});
