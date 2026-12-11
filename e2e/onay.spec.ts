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
