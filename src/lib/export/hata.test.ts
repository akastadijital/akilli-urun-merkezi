// Sahip: A. /api/export hata cevabı: tarayıcıya son kullanıcının dilinde kısa sayfa, diğer istemcilere JSON.
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/export/route";
import { exportHatasi } from "./hata";

const acil = {
  tr: "makineyi acil durdurma butonuyla durdurun",
  en: "stop the machine with the emergency stop button",
  de: "stoppen Sie die Maschine mit dem Not-Halt-Taster",
} as const;
const TARAYICI = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const istek = (accept?: string) => new Request("http://localhost/api/export", accept ? { headers: { accept } } : undefined);
const al = (qs: string, accept?: string, dil?: string) =>
  GET(
    new Request(`http://localhost/api/export?${qs}`, {
      headers: { "cf-connecting-ip": "203.0.113.9", ...(accept ? { accept } : {}), ...(dil ? { "accept-language": dil } : {}) },
    }),
  );

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("exportHatasi", () => {
  it("tarayıcı dışı istemci (Accept yok ya da */*): JSON, önbelleğe alınmaz; 503 ve 429'da Retry-After", async () => {
    for (const accept of [undefined, "*/*", "application/json"]) {
      const r = exportHatasi(istek(accept), 503, "unavailable", "tr", "pk-200");
      expect(r.status).toBe(503);
      expect(await r.json()).toEqual({ error: "unavailable" });
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("retry-after")).toBe("30");
    }
    expect(exportHatasi(istek(), 429, "rate_limited", "tr", "pk-200").headers.get("retry-after")).toBe("600");
    expect(exportHatasi(istek(), 404, "not_found", "tr", "pk-200").headers.get("retry-after")).toBeNull();
  });

  it("tarayıcı: dilinde sayfa, ürün sayfasına dönüş, dizinlenmez, betik çalışmaz", async () => {
    const beklenen = { tr: "Kılavuz şu an açılamıyor", en: "The manual cannot be opened right now", de: "kann gerade nicht geöffnet werden" } as const;
    for (const dil of ["tr", "en", "de"] as const) {
      const r = exportHatasi(istek(TARAYICI), 503, "unavailable", dil, "pk-200");
      expect(r.status).toBe(503);
      expect(r.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("retry-after")).toBe("30");
      expect(r.headers.get("content-security-policy")).toBe("default-src 'none'; style-src 'unsafe-inline'");
      const g = await r.text();
      expect(g).toContain(`<html lang="${dil}" dir="ltr">`);
      expect(g).toContain(beklenen[dil]);
      expect(g).toContain('href="/p/pk-200"');
      expect(g).toContain('name="robots" content="noindex"');
      expect(g).not.toContain('"error"');
      expect(g).toContain(acil[dil]);
    }
  });

  it("her türde acil durdurma satırı (kılavuza erişim yok: ilk iş makineyi durdurmak)", async () => {
    for (const [durum, kod] of [[404, "not_found"], [404, "pdf_not_available"], [429, "rate_limited"], [503, "unavailable"]] as const) {
      expect(await exportHatasi(istek(TARAYICI), durum, kod, "tr", "pk-200").text()).toContain(acil.tr);
    }
  });

  it("türler: yok / PDF yok / hız sınırı ayrı metin", async () => {
    const metin = async (durum: number, kod: Parameters<typeof exportHatasi>[2]) =>
      (await exportHatasi(istek(TARAYICI), durum, kod, "tr", "pk-200").text()).match(/<h1[^>]*>([^<]+)</)?.[1];
    expect(await metin(404, "not_found")).toBe("Kılavuz dosyası bulunamadı");
    expect(await metin(404, "pdf_not_available")).toBe("Kılavuz dosyası bulunamadı");
    expect(await metin(429, "rate_limited")).toBe("Çok fazla istek");
  });
});

describe("GET /api/export hata yolları (örnek veri modu)", () => {
  it("bilinmeyen ürün: tarayıcıya Almanca sayfa (404), fetch'e JSON", async () => {
    const t = await al("slug=yok-urun&locale=de&format=guvenlik", TARAYICI, "de-DE,de;q=0.9");
    expect(t.status).toBe(404);
    expect(await t.text()).toContain("Datei der Betriebsanleitung nicht gefunden");
    const j = await al("slug=yok-urun&locale=de&format=guvenlik");
    expect(await j.json()).toEqual({ error: "not_found" });
  });

  it("hata sayfası kılavuzun değil kullanıcının dilinde: Türkçe telefona İngilizce kılavuzda Türkçe sayfa", async () => {
    const t = await al("slug=pk-200&locale=en&format=pdf", TARAYICI, "tr-TR,tr;q=0.9,en;q=0.8");
    expect(t.status).toBe(404);
    const html = await t.text();
    expect(html).toContain('<html lang="tr" dir="ltr">');
    expect(html).toContain("Kılavuz dosyası bulunamadı");
    expect(html).toContain("acil durdurma butonuyla");
  });

  it("PDF bağlantısı yok (örnek veride '#'): tarayıcıya sayfa, JSON'da pdf_not_available", async () => {
    const t = await al("slug=pk-200&locale=tr&format=pdf", TARAYICI, "tr");
    expect(t.status).toBe(404);
    expect(await t.text()).toContain("Kılavuz dosyası bulunamadı");
    expect(await (await al("slug=pk-200&locale=tr&format=pdf")).json()).toEqual({ error: "pdf_not_available" });
  });

  it("bozuk Supabase adresi (istemci kurulamıyor): genel 500 değil, 503 + Retry-After", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "adres-degil");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "anahtar");
    const r = await al("slug=pk-200&locale=en&format=html", TARAYICI);
    expect(r.status).toBe(503);
    expect(r.headers.get("retry-after")).toBe("30");
    expect(await r.text()).toContain("The manual cannot be opened right now");
  });

  it("servis anahtarı yok: 503", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ornek.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const r = await al("slug=pk-200&locale=tr&format=html");
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "unavailable" });
  });

  it("geçersiz parametre her zaman JSON 400 (dil bilinmiyor)", async () => {
    const r = await al("slug=pk-200&locale=xx", TARAYICI);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "invalid_request" });
  });
});

describe("/api/export format=json (sayfa içi okuyucu)", () => {
  it("örnek kılavuz: revizyon, bölümler ve hata kodları; saklanmaz", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const r = await al("slug=pk-200&locale=tr&format=json");
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const g = await r.json();
    expect(g.revizyon).toMatch(/\S/);
    expect(g.bolumler.length).toBeGreaterThan(0);
    expect(g.bolumler.every((b: { parcalar: { metin: string }[] }) => b.parcalar.every((p) => p.metin.length > 0))).toBe(true);
  });
  it("yayında olmayan dil 404; desteklenmeyen dil 400", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect((await al("slug=pk-200&locale=fr&format=json")).status).toBe(404);
    expect((await al("slug=pk-200&locale=ja&format=json")).status).toBe(400);
  });
});
