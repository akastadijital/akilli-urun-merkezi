import { expect, test } from "@playwright/test";

// Sahip: A. Bayi bağlantısı (?bayi=<kod>): teklif bayiye, servis üreticiye. Örnek bayi: src/modules/bayi/veri.ts.
test.use({ locale: "de-DE", extraHTTPHeaders: { "accept-language": "de-DE,de;q=0.9" } });

test("raftan ürüne bayi taşınır; teklif bayinin WhatsApp'ına gider ve olay bayiyi taşır; dil değişince korunur", async ({ page }) => {
  await page.goto("/c/ornek-makine?bayi=ornek-bayi");
  await expect(page.getByTestId("bayi")).toHaveText("Händler: Örnek Bayi");
  await expect(page.getByRole("link", { name: "Angebot anfordern" })).toHaveAttribute("href", /^https:\/\/wa\.me\/905000000001\?text=/);
  await page.getByRole("link", { name: /PK-200/ }).click();
  await expect(page).toHaveURL(/\/p\/pk-200\?bayi=ornek-bayi$/);
  // Satış bağlantısı: 3D varsa doğrudan 3D açılır.
  await expect(page.getByRole("tab", { name: "3D & AR" })).toHaveAttribute("aria-selected", "true");
  const teklif = page.getByRole("link", { name: "Angebot anfordern" });
  await expect(teklif).toHaveAttribute("href", /^https:\/\/wa\.me\/905000000001\?text=.*PK-200/);
  await page.route("https://wa.me/**", (r) => r.fulfill({ status: 200, body: "" }));
  const olay = page.waitForRequest((r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes('"quote_click"'));
  await page.evaluate(() => document.addEventListener("click", (e) => e.preventDefault()));
  await teklif.click();
  expect(JSON.parse((await olay).postData()!)).toMatchObject({ dealer: "ornek-bayi", productSlug: "pk-200", locale: "de" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.goto("/p/pk-200?dil=ar&bayi=ornek-bayi");
  await expect(page.getByRole("link", { name: "طلب عرض سعر", exact: true })).toBeVisible();
  await expect(page.getByTestId("dil-secici").getByRole("link", { name: /^fr/ })).toHaveAttribute("href", "?dil=fr&bayi=ornek-bayi");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("yedek parça talebi bayiye, basılı kopya üreticiye gider", async ({ page }) => {
  await page.goto("/p/pk-200?dil=tr&bayi=ornek-bayi");
  await page.getByRole("button", { name: "Basınç sensörü", exact: true }).click();
  await expect(page.getByRole("link", { name: "Yedek parça talebi" })).toHaveAttribute("href", /^https:\/\/wa\.me\/905000000001/);
  await page.getByRole("tab", { name: "Kılavuz" }).click();
  await expect(page.locator('a[href^="mailto:servis@example.com"]').first()).toBeVisible();
});

test("tanınmayan ya da bozuk bayi kodu: üreticinin normal sayfası", async ({ page }) => {
  for (const kod of ["yok-boyle", "<script>"]) {
    await page.goto(`/p/pk-200?dil=tr&bayi=${encodeURIComponent(kod)}`);
    await expect(page.getByTestId("okuyucu")).toBeVisible();
    await expect(page.getByTestId("bayi")).toHaveCount(0);
  }
});

test("3D bağlantısı paylaşılır: bayi ve sekme taşınır, dil taşınmaz", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: async (d: ShareData) => void ((window as unknown as { paylasilan: ShareData }).paylasilan = d) }));
  await page.goto("/p/pk-200?dil=tr&bayi=ornek-bayi");
  // Yavaş makinede sayfa etkileşimli olmadan yapılan tıklama boşa gider: paylaşılana kadar yeniden dokunulur.
  await expect(async () => {
    await page.getByTestId("3d-paylas").click();
    const url = await page.evaluate(() => (window as unknown as { paylasilan?: ShareData }).paylasilan?.url);
    expect(url).toMatch(/\/p\/pk-200\?sekme=3d&bayi=ornek-bayi$/);
  }).toPass({ timeout: 10_000 });
});
