import { expect, test } from "@playwright/test";

// Sahip: A. GS1 Digital Link: /01/<GTIN> (ve /21/<seri>) kalıcı ürün sayfasına yönlendirir. Örnek veri: pk-200 ↔ 04006381333931.

test("GTIN-14, GTIN-13 ve seri numaralı adres ürün sayfasına yönlendirir", async ({ request }) => {
  for (const yol of ["/01/04006381333931", "/01/4006381333931", "/01/04006381333931/21/SN-0001"]) {
    const r = await request.get(yol, { maxRedirects: 0 });
    expect(r.status(), yol).toBe(307);
    expect(new URL(r.headers()["location"]).pathname, yol).toBe("/p/pk-200");
  }
});

test("GTIN ile açılan adres telefonda ürün sayfasını gösterir", async ({ page }) => {
  await page.goto("/01/04006381333931");
  await expect(page).toHaveURL(/\/p\/pk-200$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("bilinmeyen, bozuk sağlama basamaklı ve geçersiz seri adresleri 404 verir", async ({ request }) => {
  for (const yol of ["/01/04006381333932", "/01/04012345678901", "/01/abc", "/01/123", "/01/04006381333931/21/a%20b", "/01/04006381333931/21/" + "x".repeat(21)]) {
    const r = await request.get(yol, { maxRedirects: 0 });
    expect(r.status(), yol).toBe(404);
  }
});
