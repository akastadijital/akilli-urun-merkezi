import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Sahip: A. Müşteri sayfası (/musteri/<jeton>), 375px. e2e'de veritabanı yok: örnek jeton örnek firmayı açar.
const KOK = `/musteri/${"ornek".padEnd(43, "-")}`;

test("ürünler, onaylayan, eski revizyon; rapor ve karne; hiçbirinde taşma ve erişilebilirlik hatası yok", async ({ page }) => {
  test.slow();
  const denetle = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id} → ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  };
  await page.goto(KOK);
  await expect(page.getByRole("heading", { level: 1, name: "Örnek Makine A.Ş." })).toBeVisible();
  const urun = page.getByTestId("musteri-urun");
  await expect(urun).toContainText("onaylayan: ÖRNEK onay, 2 Aralık 2026");
  await expect(urun).toContainText("hazırlanıyor");
  await urun.getByText("Önceki revizyonlar (1)").click();
  await expect(urun.getByText("Rev. 1.0")).toBeVisible();
  await denetle();
  await page.getByRole("link", { name: "Aylık rapor" }).click();
  await expect(page.getByTestId("rapor-ozet")).toBeVisible();
  await denetle();
  const ay = await page.getByLabel("Ay").locator("option").nth(1).getAttribute("value");
  await page.getByLabel("Ay").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Göster" }).click();
  await expect(page).toHaveURL(new RegExp(`ay=${ay}`));
  await page.getByRole("link", { name: "Yönetim karnesi" }).click();
  await expect(page.getByTestId("karne-ozet")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`karne\\?ay=${ay}`));
  await denetle();
  await page.getByRole("link", { name: "Ürünlerim" }).click();
  await urun.getByRole("link", { name: "2023/1230 uyum dosyası" }).click();
  await expect(page.getByTestId("dosya-revizyonlar")).toContainText("önceki revizyon");
  await denetle();
  await page.getByRole("link", { name: "Ürünlerim" }).click();
  await page.getByRole("link", { name: "Değişiklik geçmişi" }).click();
  await expect(page.getByTestId("musteri-gecmis")).toContainText("Kılavuz değişti");
  await denetle();
  await page.getByRole("link", { name: "Ürünlerim" }).click();
  await page.getByRole("link", { name: "Talepler ve istek gönder" }).click();
  await expect(page.getByTestId("musteri-talep").first()).toContainText("E-12");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.locator("#istek-hata")).toHaveText("İsteğinizi yazın.");
  await denetle();
});

test("geçersiz bağlantı firma göstermez; paket ucu dosya vermez", async ({ page, request }) => {
  await page.goto("/musteri/kisa");
  await expect(page.getByRole("heading", { name: "Örnek Makine A.Ş." })).toHaveCount(0);
  await page.goto(`/musteri/${"b".repeat(43)}`);
  await expect(page.getByRole("heading", { name: "Şu an açılamıyor" })).toBeVisible();
  expect((await request.get("/musteri/kisa/paket")).status()).toBe(404);
  const r = await request.get(`/musteri/${"b".repeat(43)}/paket`);
  expect(r.status()).toBe(503);
  expect(r.headers()["content-type"]).toContain("text/html");
});
