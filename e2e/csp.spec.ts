import { expect, test, type Page } from "@playwright/test";

// Sahip: A. İçerik güvenlik politikası (src/lib/csp.ts) sayfaları bozmamalı: başlık her sayfada var, tarayıcı hiçbir
// kaynağı engellemiyor (3D model, çevrimdışı hizmet çalışanı, sohbet, panel dahil). Telefon (375px).
const KIMLIK = { username: "test-admin", password: "test-parola" };

/** Sayfada CSP ihlali olaylarını ve konsoldaki engelleme mesajlarını toplar. */
async function ihlalTopla(page: Page): Promise<string[]> {
  const ihlaller: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to (load|execute|apply|connect|create|frame)/i.test(m.text()))
      ihlaller.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`Content Security Policy ihlali: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  return ihlaller;
}

test("CSP başlığı var: dışarıdan betik, eklenti, çerçeve yok; üretimde eval yok", async ({ request }) => {
  for (const yol of ["/", "/p/pk-200", "/api/export?slug=pk-200&locale=tr&format=html"]) {
    const csp = (await request.get(yol)).headers()["content-security-policy"] ?? "";
    expect(csp, yol).toContain("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'");
    expect(csp, yol).toContain("object-src 'none'");
    expect(csp, yol).toContain("frame-ancestors 'none'");
    expect(csp, yol).not.toContain("'unsafe-eval'");
  }
});

test("site, ürün sayfası, firma sayfası, gizlilik: CSP ihlali yok", async ({ page }) => {
  const ihlaller = await ihlalTopla(page);
  for (const yol of ["/", "/p/pk-200", "/c/ornek-makine", "/gizlilik"]) {
    await page.goto(yol);
    await page.waitForLoadState("networkidle");
  }
  expect(ihlaller).toEqual([]);
});

test("3D model yüklenir ve sohbet çalışır: CSP ihlali yok", async ({ page }) => {
  const ihlaller = await ihlalTopla(page);
  await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
  await page.waitForFunction(() => (document.querySelector("model-viewer") as { loaded?: boolean } | null)?.loaded === true, null, {
    timeout: 30_000,
  });
  await page.locator("#sekme-asistan").click();
  const kutu = page.getByRole("textbox").first();
  await kutu.fill("merhaba");
  const cevap = page.waitForResponse((r) => r.url().endsWith("/api/chat") && r.request().method() === "POST");
  await kutu.press("Enter");
  expect((await cevap).status()).toBe(200);
  expect(ihlaller).toEqual([]);
});

test("panel (/admin): CSP ihlali yok", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  const ihlaller = await ihlalTopla(page);
  for (const yol of ["/admin", "/admin/rapor", "/admin/rapor/karne?firma=ornek-makine", "/admin/uyum", "/admin/firmalar", "/admin/gelen-kutusu", "/admin/veri"]) {
    await page.goto(yol);
    await page.waitForLoadState("networkidle");
  }
  expect(ihlaller).toEqual([]);
  await ctx.close();
});

test("denetim gerçekten yakalar: dışarıdan betik engellenir ve ihlal kaydedilir", async ({ page }) => {
  const ihlaller = await ihlalTopla(page);
  await page.goto("/p/pk-200?sekme=3d");
  await page.evaluate(() => {
    const s = document.createElement("script");
    s.src = "https://example.com/kotu.js";
    document.head.appendChild(s);
  });
  await expect.poll(() => ihlaller.length).toBeGreaterThan(0);
});

test("metin tanıma dosyaları kendi sunucumuzdan verilir (taranmış kılavuz)", async ({ request }) => {
  for (const ad of ["worker.min.js", "tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js", "tur.traineddata.gz", "eng.traineddata.gz", "deu.traineddata.gz"])
    expect((await request.head(`/ocr/${ad}`)).status(), ad).toBe(200);
});
