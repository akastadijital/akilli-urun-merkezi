import { expect, test } from "@playwright/test";

// Sahip: B. Tanıtım sitesi, telefon (375px).

test("ana sayfa: başlık, okutulabilir QR'lı tip etiketi, örnek sayfaya geçiş, yatay kaydırma yok", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kılavuz makinenin üstünde, kullanıcının dilinde.");

  // QR gerçek adresi taşır ve örnek ürün sayfasına bağlanır.
  const qr = page.getByRole("link", { name: /Örnek ürün demosu QR kodu: http:\/\/localhost:\d+\/demo\/ornek-makine\/pk-200/ });
  await expect(qr).toBeVisible();
  await expect(qr.locator("svg path")).toHaveAttribute("d", /^M\d/);

  // Yönetmelik şartları ve paketler okunur; fiyat gösterilmez.
  await expect(page.getByText("En az 10 yıl çevrimiçi kalmalı")).toBeVisible();
  await expect(page.getByText("Kurucu Pilot", { exact: true })).toBeVisible();
  await expect(page.getByText(/€/)).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByRole("link", { name: "Örnek makineyi deneyin" }).click();
  await expect(page).toHaveURL(/\/demo\/ornek-makine\/pk-200$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Paketleme Makinesi");

  // Hazır soru tek dokunuşla sorulur; cevap örnek kılavuzdan, sitede gösterilen sayfayla gelir.
  await page.locator("#sekme-asistan").click();
  await page.getByTestId("sohbet-ornek-sorular").getByRole("button").first().click();
  await expect(page.getByTestId("sohbet-risk")).toBeVisible();
  await expect(page.getByText(/(sayfa|page) 20/).first()).toBeVisible();
  await expect(page.getByTestId("sohbet-ornek-sorular")).toHaveCount(0);
});

test("SSS açılır kapanır", async ({ page }) => {
  await page.goto("/");
  const soru = page.getByText("Asistan yanlış bilgi verirse ne olur?");
  const cevap = page.getByText(/yalnızca sizin onayladığınız kılavuzdan/);
  await expect(cevap).toBeHidden();
  await soru.click();
  await expect(cevap).toBeVisible();
});

test("robots.txt iç paneli, demoları ve API'yi dizinden dışlar", async ({ request }) => {
  const metin = await (await request.get("/robots.txt")).text();
  for (const yol of ["/admin", "/demo/", "/api/"]) expect(metin).toContain(`Disallow: ${yol}`);
});
