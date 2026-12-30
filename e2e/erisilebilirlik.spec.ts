import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Sahip: A. Son kullanıcının açtığı sayfalarda otomatik erişilebilirlik denetimi (axe, WCAG 2.1 A/AA), 375px.
// Otomatik denetim her şeyi yakalamaz (ekran okuyucu akışı, anlam); ama yakaladığı her şey gerçek hatadır.

const ETIKETLER = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function denetle(page: Page, ad: string) {
  const sonuc = await new AxeBuilder({ page }).withTags(ETIKETLER).analyze();
  const ozet = sonuc.violations.map(
    (v) => `${ad}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).slice(0, 5).join(" | ")}`,
  );
  expect(ozet, ozet.join("\n")).toEqual([]);
}

test.use({ locale: "tr-TR", extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" } });

test("ürün sayfası /p/pk-200", async ({ page }) => {
  await page.goto("/p/pk-200");
  await expect(page.getByTestId("okuyucu")).toBeVisible();
  await page.getByTestId("okuyucu").locator("summary").first().click();
  await denetle(page, "/p/pk-200 kılavuz");
  await page.getByRole("tab", { name: "AI Destek" }).click();
  await expect(page.getByLabel("Sorunuz")).toBeVisible();
  await denetle(page, "/p/pk-200 asistan");
});

test("ürün sayfası İngilizce /p/pk-200?lang=en", async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "en-US",
    extraHTTPHeaders: { "accept-language": "en-US,en;q=0.9" },
  });
  const page = await ctx.newPage();
  await page.goto("/p/pk-200");
  await denetle(page, "/p/pk-200 (en)");
  await ctx.close();
});

test("sohbet: riskli cevap, kaynak ve servis bağlantısı", async ({ page }) => {
  await page.goto("/p/pk-200?sekme=asistan");
  await page.getByLabel("Sorunuz").fill("basınç sensörünü nasıl değiştiririm");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByTestId("sohbet-risk")).toBeVisible();
  await page.getByLabel("Sorunuz").fill("makine durdu");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.locator("[data-testid=sohbet-risk]").first()).toBeVisible();
  await page.waitForTimeout(500);
  await denetle(page, "sohbet");
});

test("sohbet: netleştirici soru (sayfalı seçenekler) ve adım adım kontrol kartı", async ({ page }) => {
  await page.route("**/api/chat", async (route) => {
    const govde = JSON.parse(route.request().postData() ?? "{}");
    if (govde.question === "iplik kopuyor")
      await route.fulfill({
        json: {
          answer: "Doğru adımları verebilmem için bir şey sormam gerekiyor:\nİplik nerede kopuyor?",
          followUp: "İplik nerede kopuyor?",
          choices: ["İğne deliğinde kopuyor", "Hiçbiri uymuyor, yetkili servis"],
          choiceSources: [{ chunkId: "c40", pageStart: 40 }, null],
          sources: [],
          risk: false,
          handoff: false,
        },
      });
    else
      await route.fulfill({
        json: {
          answer: "Şunları sırayla kontrol edin:\n1. İğne\n2. İplik yolu",
          sources: [{ chunkId: "c40", pageStart: 40 }],
          risk: false,
          handoff: false,
          checks: {
            intro: "Şunları sırayla kontrol edin:",
            items: [
              { text: "İğnenin doğru takıldığını kontrol edin.", sources: [{ chunkId: "c40", pageStart: 40 }] },
              { text: "İplik yolunu kontrol edin.", sources: [{ chunkId: "c40", pageStart: 40 }] },
            ],
          },
        },
      });
  });
  await page.goto("/p/pk-200?sekme=asistan");
  await page.getByLabel("Sorunuz").fill("iplik kopuyor");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByTestId("sohbet-secenekler")).toBeVisible();
  await denetle(page, "sohbet: netleştirici soru");
  await page.getByTestId("sohbet-secenekler").getByRole("button", { name: /İğne deliğinde/ }).click();
  await page.getByRole("button", { name: "Sorun sürüyor" }).click();
  await expect(page.getByTestId("sohbet-kontrol")).toHaveCount(2);
  await denetle(page, "sohbet: adım adım kontrol");
});

test("firma sayfası /c/ornek-makine", async ({ page }) => {
  await page.goto("/c/ornek-makine");
  await denetle(page, "/c/ornek-makine");
  await page.goto("/c/ornek-makine?bayi=ornek-bayi");
  await denetle(page, "bayi rafı");
  await page.goto("/p/pk-200?bayi=ornek-bayi");
  await expect(page.getByTestId("bayi")).toBeVisible();
  await denetle(page, "bayi ürün sayfası");
});

test("olmayan ürün sayfası", async ({ page }) => {
  await page.goto("/p/boyle-bir-urun-yok");
  await denetle(page, "/p/yok");
});

test("tanıtım sitesi ve gizlilik", async ({ page }) => {
  await page.goto("/");
  await denetle(page, "/");
  await page.goto("/gizlilik");
  await denetle(page, "/gizlilik");
});

test("demo sayfası /demo/ornek-makine/pk-200", async ({ page }) => {
  await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
  await denetle(page, "/demo");
});

// Panel (masaüstü uygulaması ve uyum/rapor belgeleri üreticiye verilir). Supabase boş: ekranlar örnek veriyle ya da
// kendi "yok" durumuyla açılır.
test.describe("panel ekranları", () => {
  test.use({ httpCredentials: { username: "test-admin", password: "test-parola" } });
  for (const yol of [
    "/admin",
    "/admin/gelisim",
    "/admin/isler",
    "/admin/firmalar",
    "/admin/firmalar/ornek-makine",
    "/admin/firmalar/ornek-dolum",
    "/admin/firmalar/ornek-makine/3d/pk-200",
    "/admin/firmalar/ornek-makine/seri/pk-200",
    "/admin/firmalar/ornek-makine/ceviri/pk-200?kaynak=tr&dil=fr",
    "/admin/gelen-kutusu",
    "/admin/ilgi",
    "/admin/talepler",
    "/admin/degisiklikler",
    "/admin/uyum",
    "/admin/uyum/dosya?urun=pk-200",
    "/admin/uyum/karne",
    "/admin/rapor?firma=ornek-makine&ay=2026-11",
    "/admin/rapor/karne?firma=ornek-makine&ay=2026-11",
    "/admin/veri",
    "/admin/tas",
    "/admin/tas/ege-mermer/etiketler",
    "/admin/kurulum/yeni",
    "/admin/kurulum/ornek-makine?urun=pk-200&adim=8",
  ]) {
    test(yol, async ({ page }) => {
      await page.goto(yol);
      await page.waitForLoadState("networkidle");
      await denetle(page, yol);
    });
  }
});

// Dışa aktarılan belgeler: kullanıcı indirir, yazdırır, ekran okuyucuyla açar.
for (const [ad, yol] of [
  ["HTML kılavuz tr", "/api/export?slug=pk-200&locale=tr&format=html"],
  ["HTML kılavuz en", "/api/export?slug=pk-200&locale=en&format=html"],
  ["güvenlik föyü tr", "/api/export?slug=pk-200&locale=tr&format=guvenlik"],
  ["güvenlik föyü de", "/api/export?slug=pk-200&locale=de&format=guvenlik"],
]) {
  test(`belge: ${ad}`, async ({ page }) => {
    // HTML kılavuz ek olarak iner (Content-Disposition); içeriği sayfaya koyup denetleriz.
    const yanit = await page.request.get(yol);
    expect(yanit.status()).toBe(200);
    await page.setContent(await yanit.text());
    await denetle(page, ad);
  });
}
