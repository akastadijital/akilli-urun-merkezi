import { expect, test } from "@playwright/test";

// Sahip: B. /admin/rapor: firma aylık/pilot raporu, telefon (375px). Supabase yok → örnek veri.
test.use({ httpCredentials: { username: "test-admin", password: "test-parola" } });

test.describe("/admin/rapor (firma raporu)", () => {
  test("kimliksiz 401 (alt sayfa da korunur)", async ({ baseURL }) => {
    // Düz fetch: test.use kimlik bilgisini hiçbir yoldan taşımaz.
    const res = await fetch(`${baseURL}/admin/rapor?firma=ornek-makine`, { redirect: "manual" });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toMatch(/^Basic /);
  });

  test("firma listesinden aylık rapora; özet 3 satır, göstergeler, uyum; taşma yok", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("link", { name: "Firma raporu (aylık / pilot)" }).click();
    await page.getByRole("link", { name: "Örnek Makine A.Ş.", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Örnek Makine A.Ş." })).toBeVisible();
    await expect(page.getByText("ÖRNEK VERİ")).toBeVisible();
    await expect(page.getByTestId("rapor-ozet").getByRole("listitem")).toHaveCount(3);
    await expect(page.getByText("Kılavuzdan cevaplanan soru")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Uyum durumu (2023/1230)" })).toBeVisible();
    await expect(page.getByTestId("eksik-konu-yok")).toContainText("servise aktarıldı");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("belirli ay ve pilot dönemi; geçersiz tarih uyarısı", async ({ page }) => {
    await page.goto("/admin/rapor?firma=ornek-makine&ay=2026-11");
    await expect(page.getByTestId("rapor-donem")).toHaveText("Kasım 2026");
    await page.goto("/admin/rapor?firma=ornek-makine&bas=2026-09-01&son=2026-11-30");
    await expect(page.getByText("Pilot dönem raporu")).toBeVisible();
    await expect(page.getByTestId("rapor-donem")).toHaveText("1 Eylül 2026 – 30 Kasım 2026");
    await page.goto("/admin/rapor?firma=ornek-makine&bas=2026-11-30&son=2026-09-01");
    await expect(page.getByText(/Pilot tarihleri geçersiz/)).toBeVisible();
    await page.goto("/admin/rapor?firma=yok-firma");
    await expect(page.getByText("Firma bulunamadı")).toBeVisible();
  });

  test("baskı görünümü A4 tek sayfaya sığar, kontroller gizlenir", async ({ page }) => {
    await page.goto("/admin/rapor?firma=ornek-makine&ay=2026-11");
    // Akış (Suspense) bitmeden PDF alınırsa yer tutucu ile içerik birlikte basılır: içerik gelene kadar bekle.
    await expect(page.getByTestId("rapor-ozet").getByRole("listitem")).toHaveCount(3);
    await expect(page.getByRole("heading", { name: "Uyum durumu (2023/1230)" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("button", { name: "Yazdır / PDF kaydet" })).toBeHidden();
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    const sayfa = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(sayfa).toBe(1);
  });

  test("en çok okunan bölümler; karneye geçiş dönemi korur", async ({ page }) => {
    await page.goto("/admin/rapor?firma=ornek-makine&bas=2026-09-01&son=2026-11-30");
    await expect(page.getByTestId("rapor-bolumler").getByRole("listitem").first()).toContainText("Arıza kodları");
    await expect(page.getByTestId("rapor-bayiler")).toContainText("8 teklif, 5 AR");
    await page.getByRole("link", { name: "Yönetim karnesi" }).click();
    await expect(page.getByTestId("karne-donem")).toHaveText("1 Eylül 2026 – 30 Kasım 2026");
    await page.getByRole("link", { name: "Ayrıntılı rapor" }).click();
    await expect(page.getByTestId("rapor-donem")).toHaveText("1 Eylül 2026 – 30 Kasım 2026");
  });
});

test.describe("/admin/rapor/karne (yönetim özet karnesi)", () => {
  test("dört alan, öncelikli işler, 375px taşma yok; bilinmeyen firma", async ({ page }) => {
    await page.goto("/admin/rapor");
    await page.getByRole("link", { name: "Yönetim karnesi: Örnek Makine A.Ş." }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Örnek Makine A.Ş." })).toBeVisible();
    await expect(page.locator("[data-testid=karne] section[data-durum]")).toHaveCount(4);
    await expect(page.getByTestId("karne-ozet")).toContainText("49 soruyu kılavuzdan cevapladı");
    await expect(page.getByTestId("karne-isler")).toContainText("Polonya: 37 ziyaret var, Lehçe kılavuz yok.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.goto("/admin/rapor/karne?firma=yok-firma");
    await expect(page.getByText("Firma bulunamadı")).toBeVisible();
  });

  test("A4 tek sayfaya sığar, kontroller basılmaz", async ({ page }) => {
    await page.goto("/admin/rapor/karne?firma=ornek-makine&ay=2026-11");
    await expect(page.getByTestId("karne")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("button", { name: "Yazdır / PDF kaydet" })).toBeHidden();
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
  });
});
