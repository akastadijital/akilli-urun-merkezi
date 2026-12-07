import { expect, test } from "@playwright/test";

// Sahip: B. Masaüstü panelinin ortak düzeni (üst çubuk + gezinme) ve Gelişim ekranı, telefon (375px).
// GitHub belirteci yok (playwright.config.ts GITHUB_TOKEN ""), Supabase boş: bölümler kendi "yok" nedenini gösterir.
test.use({ httpCredentials: { username: "test-admin", password: "test-parola" } });

test.describe("/admin/gelisim (panel düzeni ve Gelişim)", () => {
  test("kimliksiz 401", async ({ baseURL }) => {
    const res = await fetch(`${baseURL}/admin/gelisim`, { redirect: "manual" });
    expect(res.status).toBe(401);
  });

  test("ortam etiketi, gezinme sırası, GitHub nedeni; yatay kaydırma yok", async ({ page }) => {
    const yanit = await page.goto("/admin/gelisim");
    expect(yanit?.status()).toBe(200);

    await expect(page.getByTestId("ortam-etiketi")).toHaveText("GELİŞTİRME");
    await expect(page.getByRole("heading", { level: 1, name: "Gelişim" })).toBeVisible();

    const gezinme = page.getByRole("navigation", { name: "Panel" });
    await expect(gezinme.getByRole("link")).toHaveText(["Gelişim", "Firmalar", "Ölçüm", "Raporlar", "Gelen kutusu"]);
    await expect(gezinme.getByRole("link", { name: "Gelişim" })).toHaveAttribute("aria-current", "page");
    await expect(gezinme.getByRole("link", { name: "Ölçüm" })).not.toHaveAttribute("aria-current", "page");

    await expect(page.getByRole("region", { name: "Bu sürümde" }).getByText("GitHub belirteci yok")).toBeVisible();
    await expect(page.getByRole("region", { name: "Açık işler" }).getByText("GitHub belirteci yok")).toBeVisible();
    await expect(page.getByRole("region", { name: "Sayılar" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Veritabanı" })).toBeVisible();

    const genislik = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(genislik).toBeLessThanOrEqual(375);
  });

  test("gezinmeden Ölçüm'e geçilir; ortak düzen orada da var", async ({ page }) => {
    await page.goto("/admin/gelisim");
    await page.getByRole("navigation", { name: "Panel" }).getByRole("link", { name: "Ölçüm" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1, name: "Ölçüm" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Panel" }).getByRole("link", { name: "Ölçüm" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

// Salt okunur ekranlar: anahtarsız ortamda "Sunucu anahtarı yok", 375px'te taşma yok.
for (const [yol, baslik, gezinmeAdi] of [
  ["/admin/gelen-kutusu", "Gelen kutusu", "Gelen kutusu"],
  ["/admin/firmalar", "Firmalar", "Firmalar"],
] as const) {
  test(`${yol}: anahtar yok mesajı, gezinme işareti, taşma yok`, async ({ page }) => {
    const yanit = await page.goto(yol);
    expect(yanit?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: baslik })).toBeVisible();
    await expect(page.getByText("Sunucu anahtarı yok")).toBeVisible();
    const gezinme = page.getByRole("navigation", { name: "Panel" });
    await expect(gezinme.getByRole("link", { name: gezinmeAdi })).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
}

test("/admin/firmalar/ornek-makine: anahtar yok mesajı, Firmalar işaretli, taşma yok", async ({ page }) => {
  const yanit = await page.goto("/admin/firmalar/ornek-makine");
  expect(yanit?.status()).toBe(200);
  await expect(page.getByText("Sunucu anahtarı yok")).toBeVisible();
  const gezinme = page.getByRole("navigation", { name: "Panel" });
  await expect(gezinme.getByRole("link", { name: "Firmalar" })).toHaveAttribute("aria-current", "page");
  await expect(gezinme.getByRole("link", { name: "Ölçüm" })).not.toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
