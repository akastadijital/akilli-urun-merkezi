import { expect, test } from "@playwright/test";

// Sahip: A. Hız sınırına takılan riskli soru (src/app/api/chat/route.ts hizSiniriCevabi): kırmızı uyarı şeridi yine görünür.
// Sunucu cevabı route.test.ts'te sınanır; burada istemcinin 429 gövdesini göstermesi (ChatPanel), telefon (375px).

const UYARI = "⚠ GÜVENLİK UYARISI (basınç): Bu işlem tehlikelidir; yalnızca yetkili teknisyen yapmalıdır.";

test("429 + riskli gövde: uyarı şeridi ve hız sınırı metni; risksiz 429: yalnızca hız sınırı metni", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR" });
  const page = await ctx.newPage();
  let riskli = true;
  await page.route("**/api/chat", (r) =>
    r.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify(
        riskli
          ? { error: "rate_limited", answer: `${UYARI}\n\nÇok fazla soru sordunuz.`, sources: [], risk: true, handoff: true, warning: UYARI }
          : { error: "rate_limited", answer: "Çok fazla soru sordunuz.", sources: [], risk: false, handoff: true },
      ),
    }),
  );
  await page.goto("/p/pk-200?sekme=asistan");
  await page.getByLabel("Sorunuz").fill("basınç sensörünü nasıl değiştiririm");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByTestId("sohbet-risk")).toContainText("yetkili teknisyen");
  await expect(page.getByTestId("sohbet-risk")).toHaveCount(1);
  await expect(page.getByText(/Çok fazla soru sordunuz/)).toBeVisible();

  riskli = false;
  await page.getByLabel("Sorunuz").fill("kılavuz kaç sayfa");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByText(/Çok fazla soru sordunuz/)).toHaveCount(2);
  await expect(page.getByTestId("sohbet-risk")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await ctx.close();
});
