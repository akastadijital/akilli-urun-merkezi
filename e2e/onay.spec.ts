import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Sahip: A. Üretici onay bağlantısı (/onay/<jeton>), 375px. e2e ortamında servis anahtarı yok: açık bağlantının
// içeriği burada çizilemez (eylemler ve deposu birim testli). Burada sınanan: biçimsiz jeton bulunamadı, veritabanına
// ulaşılamayınca sayfa çökmez ve jeton sızdırmaz, arama motoruna kapalı, Referer göndermez; PDF ucu hiçbir durumda
// yönlendirmez. Not: sayfa akışlı çizildiği için bulunamadı durumu HTTP 200 + noindex (bilinen soft 404, durum.md).

const JETON = "a".repeat(43);

test("biçimsiz jeton: bulunamadı, veritabanına sorulmaz, dizinlenmez", async ({ page }) => {
  await page.goto("/onay/kisa-jeton");
  await expect(page.getByRole("heading", { name: "Şu an açılamıyor" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
});

test("veritabanına ulaşılamıyor: anlaşılır mesaj, noindex, no-referrer, erişilebilir", async ({ page }) => {
  await page.goto(`/onay/${JETON}`);
  await expect(page.getByRole("heading", { name: "Şu an açılamıyor" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  // Jeton sayfa metnine yazılmaz (ekran görüntüsü/paylaşımda sızmasın).
  expect(await page.locator("body").innerText()).not.toContain(JETON);
  // Karar formu bağlantı okunmadan çizilmez.
  await expect(page.getByRole("button", { name: /onayla/i })).toHaveCount(0);
  const yatay = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(yatay).toBeLessThanOrEqual(0);

  const sonuc = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const ozet = sonuc.violations.map((v) => `${v.id} (${v.impact}) ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  expect(ozet, ozet.join("\n")).toEqual([]);
});

test("PDF ucu: biçimsiz jeton 404; veritabanına ulaşılamıyorsa 503, yönlendirme yok", async ({ request }) => {
  const kisa = await request.get("/onay/kisa-jeton/pdf", { maxRedirects: 0 });
  expect(kisa.status()).toBe(404);
  const r = await request.get(`/onay/${JETON}/pdf`, { maxRedirects: 0 });
  expect(r.status()).toBe(503);
  expect(r.headers()["location"]).toBeUndefined();
});

test("PDF ucu tarayıcıda açılınca ham JSON değil Türkçe kısa sayfa; 375px'te taşmaz, jeton yazılmaz", async ({ page }) => {
  const r = await page.goto(`/onay/${JETON}/pdf`);
  expect(r?.status()).toBe(503);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kaynak PDF şu an açılamıyor");
  const govde = await page.locator("body").innerText();
  expect(govde).not.toContain('"error"');
  expect(govde).not.toContain(JETON);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("sunucu eylemi gövde sınırı (src/proxy.ts): tarayıcının form isteği geçer, büyüğü 413", async ({ page }) => {
  await page.goto("/onay/kisa-jeton");
  const durum = await page.evaluate(async () => {
    const gonder = async (metin: string) => {
      const f = new FormData();
      f.set("not", metin);
      // Bilinmeyen eylem kimliği: proxy'yi geçen istek Next'te reddedilir ama 411/413 almaz.
      return (await fetch(location.pathname, { method: "POST", headers: { "next-action": "e2e-yok" }, body: f })).status;
    };
    return { kucuk: await gonder("x".repeat(2000)), buyuk: await gonder("x".repeat(100 * 1024)) };
  });
  // Tarayıcı FormData isteğinde Content-Length bildirir: 411 değil, proxy'den geçer.
  expect(durum.kucuk).not.toBe(411);
  expect(durum.kucuk).not.toBe(413);
  expect(durum.buyuk).toBe(413);
});

test("gövde sınırı Next-Action başlığı olmadan da: büyük başlıksız form POST'u 413 (Next onu da eylem sayar)", async ({ page }) => {
  await page.goto("/onay/kisa-jeton");
  const durum = await page.evaluate(async () => {
    const f = new FormData();
    f.set("not", "x".repeat(100 * 1024));
    return (await fetch("/p/pk-200", { method: "POST", body: f })).status;
  });
  expect(durum).toBe(413);
});
