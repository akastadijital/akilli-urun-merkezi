import { expect, test } from "@playwright/test";

// Telefon (375px) üzerinde kalıcı QR sayfaları. Örnek veri: src/lib/demo-data.ts

test.describe("/p/pk-200 (ürün QR sayfası)", () => {
  test("telefon dilinde (Almanca) açılır, PDF indirme görünür, yatay kaydırma yok", async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 812 },
      locale: "de-DE",
      extraHTTPHeaders: { "accept-language": "de-DE,de;q=0.9" },
    });
    const page = await ctx.newPage();
    await page.goto("/p/pk-200");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Paketleme Makinesi");
    await expect(page.getByRole("link", { name: /Betriebsanleitung herunterladen/ })).toBeVisible();
    // Sekme/yer imi: ürün + model · firma (geçici çalışma adı değil).
    await expect(page).toHaveTitle("Paketleme Makinesi PK-200 · Örnek Makine A.Ş.");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await ctx.close();
  });

  test("sayfa açılınca anonim 'open' olayı gönderilir; kişisel veri içermez", async ({ page }) => {
    const reqPromise = page.waitForRequest((r) => r.url().endsWith("/api/track") && r.method() === "POST");
    await page.goto("/p/pk-200");
    const body = JSON.parse((await reqPromise).postData() ?? "{}");
    expect(body).toMatchObject({ event: "open", productSlug: "pk-200" });
    expect(Object.keys(body).sort()).toEqual(["event", "locale", "productSlug", "sessionId"]);
  });

  test("okuyucuda açılan bölüm bir kez, metinsiz bildirilir; kapatıp açmak yeniden saymaz", async ({ page }) => {
    const bolumler: Record<string, unknown>[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/track") && (r.postData() ?? "").includes("section_view")) bolumler.push(JSON.parse(r.postData()!));
    });
    await page.goto("/p/pk-200?dil=tr");
    const bolum = page.getByTestId("okuyucu").locator("summary").first();
    const cevap = page.waitForResponse((r) => r.url().endsWith("/api/track") && (r.request().postData() ?? "").includes("section_view"));
    await bolum.click();
    expect((await cevap).status()).toBe(204);
    await bolum.click();
    await bolum.click();
    // Sonraki olay gittiğinde bölüm hâlâ bir kez bildirilmiş olmalı.
    const sonraki = page.waitForRequest((r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes("pdf_download"));
    await page.getByRole("link", { name: /(PDF)/ }).first().click({ noWaitAfter: true });
    await sonraki;
    expect(bolumler).toHaveLength(1);
    expect(Object.keys(bolumler[0]).sort()).toEqual(["event", "locale", "productSlug", "section", "sessionId"]);
    expect(bolumler[0].section).toEqual({ locale: "tr", revision: "Rev. 1.0", no: 1 });
  });

  test("PDF indirmeye tıklanınca 'pdf_download' olayı gider", async ({ page }) => {
    await page.goto("/p/pk-200");
    const reqPromise = page.waitForRequest(
      (r) => r.url().endsWith("/api/track") && r.method() === "POST" && (r.postData() ?? "").includes("pdf_download"),
    );
    await page.getByRole("link", { name: /(PDF)/ }).first().click({ noWaitAfter: true });
    expect(await reqPromise).toBeTruthy();
  });

  test("olmayan ürün 404 sayfası gösterir", async ({ page }) => {
    await page.goto("/p/yok-boyle-urun");
    await expect(page.getByText(/404|could not be found|not found/i).first()).toBeVisible();
  });

  test("bulunamadı sayfası yalnızca telefonun ya da seçilen dilde; makine sayfasında acil durum satırı var", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "fr-FR" });
    const page = await ctx.newPage();
    await page.goto("/p/yok-boyle-urun");
    await expect(page.getByText("Page introuvable.")).toBeVisible();
    await expect(page.getByText("bouton d’arrêt d’urgence")).toBeVisible();
    await expect(page.getByText("Page not found")).toHaveCount(0);
    await page.goto("/p/yok-boyle-urun?dil=ar");
    await expect(page.locator('main [lang="ar"][dir="rtl"]')).toBeVisible();
    await expect(page.locator("main [lang]")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.goto("/boyle-bir-sayfa-yok");
    await expect(page.getByText("Page introuvable.")).toBeVisible();
    await expect(page.getByText("arrêt d’urgence")).toHaveCount(0);
    await ctx.close();
  });
});

test("/c/ornek-makine firma QR'ı ürünü listeler ve ürün sayfasına götürür", async ({ page }) => {
  await page.goto("/c/ornek-makine");
  await expect(page).toHaveTitle("Örnek Makine A.Ş.");
  const link = page.getByRole("link", { name: /PK-200/ });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/p\/pk-200$/);
});

test("paylaşım önizlemesi (WhatsApp) <head>'de ürün başlığını görür", async ({ request }) => {
  const html = await (await request.get("/p/pk-200", { headers: { "user-agent": "WhatsApp/2.24.1 A" } })).text();
  const head = html.slice(0, html.indexOf("</head>"));
  expect(head).toContain("<title>Paketleme Makinesi PK-200 · Örnek Makine A.Ş.</title>");
  expect(head).toContain('property="og:title" content="Paketleme Makinesi PK-200 · Örnek Makine A.Ş."');
});

test.describe("API sözleşmeleri", () => {
  test("/api/chat kılavuzda olmayanı uydurmaz, servise aktarır", async ({ request }) => {
    const res = await request.post("/api/chat", {
      data: { productSlug: "pk-200", locale: "en", sessionId: "abcd1234-ef", question: "Why E-12?" },
    });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ sources: [], risk: false, handoff: true });
  });

  test("/api/chat riskli konuda uyarır ve kaynak sayfayı gösterir", async ({ request }) => {
    const res = await request.post("/api/chat", {
      data: { productSlug: "pk-200", locale: "tr", sessionId: "e2e-risk-0001", question: "basınç sensörünü nasıl değiştiririm" },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.risk).toBe(true);
    expect(body.handoff).toBe(false);
    expect(body.sources[0].pageStart).toBe(12);
    expect(body.answer).toMatch(/yetkili teknisyen/i);
  });

  test("/api/track geçersiz olayı reddeder", async ({ request }) => {
    const res = await request.post("/api/track", {
      data: { event: "kisisel", productSlug: "pk-200", locale: "en", sessionId: "abcd1234-ef" },
    });
    expect(res.status()).toBe(400);
  });
});

test("HTML dışa aktarma bağlantısı 375px'te görünür ve onaylı kılavuzu indirir", async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/p/pk-200");
  const link = page.getByRole("link", { name: /HTML/ });
  await expect(link).toBeVisible();
  const href = await link.getAttribute("href");
  expect(href).toContain("/api/export?slug=pk-200");
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toContain("attachment");
  expect(await res.text()).toContain("<html");
});

test("önceki revizyonlar 375px'te açılır; eski revizyon dosyası 'geçersiz' uyarısı taşır", async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/p/pk-200");
  const ozet = page.getByText(/Önceki revizyonlar|Previous revisions|Frühere Revisionen/);
  await ozet.click();
  await expect(page.getByText(/Rev\. 0\.9/)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const href = await page.getByRole("link", { name: "HTML", exact: true }).getAttribute("href");
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
  expect(await res.text()).toMatch(/geçersizdir|superseded|ersetzt/);
  // güncel revizyon dosyasında uyarı yok
  const guncel = await request.get("/api/export?slug=pk-200&locale=tr&format=html");
  expect(await guncel.text()).not.toContain("geçersizdir");
});


test("güvenlik föyü bağlantısı 375px'te görünür; föy açılır, yerel adres yazılmaz (2023/1230)", async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/p/pk-200");
  const link = page.getByTestId("guvenlik-foyu");
  await expect(link).toBeVisible();
  const href = await link.getAttribute("href");
  expect(href).toMatch(/format=guvenlik/);
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toMatch(/^inline;/);
  const html = await res.text();
  expect(html).toMatch(/Temel güvenlik bilgileri|Essential safety information|Grundlegende Sicherheitsinformationen/);
  // e2e sunucusu localhost: SITE_URL yokken yerel adres föye yazılmaz
  expect(html).not.toContain("localhost");
  expect(html).not.toContain("<script");
});

test("kılavuz bağlantısı hata verirse tarayıcıda ham JSON değil, dilinde sayfa; 375px'te taşmaz, ürün sayfasına döner", async ({ browser }) => {
  // Sayfa kullanıcının (tarayıcının) dilinde.
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR" });
  const page = await ctx.newPage();
  const r = await page.goto("/api/export?slug=pk-200&locale=tr&format=pdf"); // örnek veride PDF yok: 404
  expect(r?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kılavuz dosyası bulunamadı");
  await expect(page.locator("body")).not.toContainText('"error"');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Ürün sayfasına dön" }).click();
  await expect(page).toHaveURL(/\/p\/pk-200$/);
  await ctx.close();
});

test("AB uygunluk beyanı ve gizlilik bağlantısı 375px'te görünür; gizlilik sayfası telefon dilinde açılır", async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "en-GB",
    extraHTTPHeaders: { "accept-language": "en-GB,en;q=0.9" },
  });
  const page = await ctx.newPage();
  await page.goto("/p/pk-200");
  await expect(page.getByTestId("uygunluk-beyani")).toHaveText("EU declaration of conformity");
  await page.getByTestId("gizlilik-baglantisi").click();
  await expect(page).toHaveURL(/\/gizlilik$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await expect(page.getByTestId("gizlilik")).toContainText("Your IP address is not stored as such");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await ctx.close();
});

test("gizlilik sayfası Türkçe açılır; site altbilgisinde bağlantısı var", async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "tr-TR",
    extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" },
  });
  const page = await ctx.newPage();
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Gizlilik" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Gizlilik");
  await expect(page.getByTestId("gizlilik")).toContainText("Çerez kullanılmaz.");
  await ctx.close();
});

test("kılavuz okuyucu bağlantı düşünce bir kez kendisi dener; sonra 'Tekrar dene' metni getirir", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  let deneme = 0;
  await page.route(/\/api\/export\?.*format=json/, (r) => (++deneme <= 2 ? r.abort() : r.continue()));
  await page.goto("/p/pk-200?dil=tr");
  const dugme = page.getByRole("button", { name: "Tekrar dene" });
  await expect(dugme).toBeVisible();
  expect(deneme).toBe(2);
  expect((await dugme.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await dugme.click();
  await expect(page.getByTestId("okuyucu")).toBeVisible();
  await ctx.close();
});

test("yalnız 3D ürün sayfası (kılavuzsuz): 3D açılır, kılavuz ve asistan sekmesi yok, 375px'te taşmaz", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR" });
  const page = await ctx.newPage();
  await page.goto("/p/pk-200-3d");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Paketleme Makinesi");
  await expect(page.getByRole("tab", { name: "3D & AR" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Kılavuz" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "AI Destek" })).toHaveCount(0);
  // Kılavuzsuz üründe not, istek bağlantısı ve genel güvenlik kutusu 3D sekmesinin üstünde görünür.
  const not = page.getByTestId("kilavuz-yok");
  await expect(not).toContainText("Bu sayfada kullanım kılavuzu yok. Makineyi kullanmadan önce üreticinin kılavuzunu okuyun.");
  await expect(not.getByRole("link", { name: "Kılavuzu isteyin" })).toHaveAttribute("href", /^(https:\/\/wa\.me\/|mailto:)/);
  await expect(page.getByText("Güvenlik uyarısı")).toBeVisible();
  await expect(page.getByTestId("guvenlik-foyu")).toHaveCount(0);
  await page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as { loaded?: boolean } | null)?.loaded === true, null, { timeout: 20_000 });
  await page.getByRole("button", { name: "Basınç sensörü" }).click();
  await expect(page.getByText("200-PS-01")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // Kılavuzsuz ürün firma listesine örnek veride girmez.
  await page.goto("/c/ornek-makine");
  await expect(page.locator('a[href="/p/pk-200-3d"]')).toHaveCount(0);
  await ctx.close();
});
