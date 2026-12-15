import { expect, test } from "@playwright/test";

// Sahip: B. 3D parça seçici, telefon (375px). Örnek model: public/3d/ornek-pk-200.glb (scripts/3d/ornek-model.mjs)

test.describe("/demo/ornek-makine/pk-200 (3D parça seçici)", () => {
  test("model yüklenir, view_3d olayı gider, parça listeden seçilir, yatay kaydırma yok", async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 812 },
      locale: "tr-TR",
      extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" },
    });
    const page = await ctx.newPage();
    const view3d = page.waitForRequest(
      (r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes('"view_3d"'),
      { timeout: 20_000 },
    );
    await page.goto("/demo/ornek-makine/pk-200");
    await expect(page.getByRole("heading", { name: "3D görünüm" })).toBeVisible();
    await expect(page.locator("model-viewer")).toBeAttached();

    const body = JSON.parse((await view3d).postData() ?? "{}");
    expect(Object.keys(body).sort()).toEqual(["event", "locale", "productSlug", "sessionId"]);
    expect(body).toMatchObject({ event: "view_3d", productSlug: "pk-200" });

    const sensor = page.getByRole("button", { name: "Basınç sensörü" });
    await sensor.click();
    await expect(sensor).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("secili-parca")).toContainText("Basınç sensörü");

    // Teklif: örnek firmada yalnızca e-posta var → mailto; tıklama quote_click olayı gönderir.
    const teklif = page.getByRole("link", { name: "Bu parça için teklif iste" });
    await expect(teklif).toHaveAttribute("href", /^mailto:servis@example\.com\?subject=/);
    const quote = page.waitForRequest(
      (r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes('"quote_click"'),
    );
    await teklif.click({ noWaitAfter: true });
    expect(JSON.parse((await quote).postData() ?? "{}")).toMatchObject({ event: "quote_click", productSlug: "pk-200" });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await ctx.close();
  });

  test("demo sohbeti: 3D'de seçilen parça sohbete bağlam olur, kaynak sayfa gelir", async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 812 },
      locale: "tr-TR",
      extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" },
    });
    const page = await ctx.newPage();
    await page.goto("/demo/ornek-makine/pk-200");
    await expect(page.getByTestId("demo-notu")).toHaveText("Bu bir tanıtım demosudur, firmanın resmi kılavuzu değildir.");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.getByRole("button", { name: "Basınç sensörü" }).click();
    await expect(page.getByTestId("sohbet-parca")).toContainText("Basınç sensörü");

    const istek = page.waitForRequest((r) => r.url().endsWith("/api/chat"));
    await page.getByLabel("Sorunuz").fill("bakım nasıl yapılır");
    await page.getByRole("button", { name: "Gönder" }).click();
    expect(JSON.parse((await istek).postData() ?? "{}")).toMatchObject({
      productSlug: "pk-200",
      partContext: "basinc_sensoru",
    });
    await expect(page.getByText("Kaynak: sayfa 12")).toBeVisible();

    await page.getByRole("button", { name: "Parça seçimini kaldır" }).click();
    await expect(page.getByTestId("sohbet-parca")).toHaveCount(0);
    // 3D tarafı da seçimi bırakır: vurgu, "seçili parça" ve teklif düğmesi kalkar.
    await expect(page.getByTestId("secili-parca")).toHaveText("");
    await expect(page.getByRole("button", { name: "Basınç sensörü" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Bu parça için teklif iste")).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await ctx.close();
  });

  test("başka firmanın yolu 404 verir", async ({ page }) => {
    await page.goto("/demo/baska-firma/pk-200");
    await expect(page.getByText(/404|could not be found|not found/i).first()).toBeVisible();
  });
});

test("model dosyası yüklenemezse boş kutu yerine açıklama; parça listesi ve teklif çalışır", async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "tr-TR",
    extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" },
  });
  const page = await ctx.newPage();
  await page.route("**/*.glb", (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/demo/ornek-makine/pk-200");
  await expect(page.getByTestId("3d-yuklenemedi")).toHaveText(/3D görünüm yüklenemedi/);
  await expect(page.locator("model-viewer")).toHaveCount(0);
  const sensor = page.getByRole("button", { name: "Basınç sensörü" });
  await sensor.click();
  await expect(page.getByTestId("secili-parca")).toContainText("Basınç sensörü");
  await expect(page.getByRole("link", { name: "Bu parça için teklif iste" })).toBeVisible();
  await ctx.close();
});

// Sahip: A. 3D bölümü model bilgisi gelince sonradan eklenirse altındaki sohbet ekran dışına itiliyordu (CLS 0,21).
// Yer tutucu aynı boyutta baştan durur; sayfa yüklenirken düzen kayması iyi sınırın (0,1) altında kalmalı.
test("ürün sayfasında 3D bölümü sonradan eklenince sayfa kaymaz (CLS)", async ({ browser, request }) => {
  // Kesin koşul: yer tutucu sunucunun HTML'inde (ilk boyamada) var; örnek veride model anında geldiği için
  // kayma ölçümü tek başına yetmez.
  const html = await (await request.get("/p/pk-200", { headers: { "accept-language": "tr-TR" } })).text();
  expect(html).toContain('data-testid="3d-yer-tutucu"');

  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR" });
  const page = await ctx.newPage();
  // Yavaş telefon: hidrasyon ilk boyamadan sonra biter, eski hatada kayma ölçülür.
  await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
        if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/p/pk-200");
  await expect(page.locator("model-viewer")).toBeAttached();
  await expect(page.getByTestId("3d-yer-tutucu")).toHaveCount(0);
  await page.waitForTimeout(500);
  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  expect(cls).toBeLessThan(0.1);
  await ctx.close();
});

// Sahip: A. Zayıf ağda yalnızca 3D modülünün JS parçası yüklenemezse sayfanın tamamı hata sayfasına dönüyordu:
// zaten görünen kılavuz bağlantıları ve sohbet siliniyordu ("Tekrar dene" de kurtarmıyordu). 3D isteğe bağlıdır;
// yüklenemezse yalnızca 3D bölümü kalkar, kılavuz ve asistan çalışır.
test("3D modülünün JS parçası yüklenemezse ürün sayfası hata sayfasına dönmez; PDF ve asistan kalır", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR" });
  const page = await ctx.newPage();
  let kesilen = 0;
  await page.route("**/_next/static/chunks/**", async (route) => {
    const cevap = await route.fetch();
    const govde = await cevap.text();
    // 3D modülünün parçası: kendi metinlerini taşır (ürün sayfasının ana parçaları taşımaz).
    if (govde.includes("Parçayı aşağıdaki listeden seçebilirsiniz")) {
      kesilen++;
      return route.abort("failed");
    }
    return route.fulfill({ response: cevap, body: govde });
  });
  await page.goto("/p/pk-200");
  await expect.poll(() => kesilen).toBeGreaterThan(0);
  // Hidrasyon bitti: 3D yer tutucusu kalktı (3D bölümü yüklenemeyince çizilmez).
  await expect(page.getByTestId("3d-yer-tutucu")).toHaveCount(0);
  await expect(page.getByText("Geçici bir sorun oluştu", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /\(PDF\)/ })).toBeVisible();
  await page.getByLabel("Sorunuz").fill("merhaba");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByText(/servis asistanıyım/)).toBeVisible();
  await ctx.close();
});

// Sahip: A. Model dosyası gelmeden seçilen parça, model yüklenince vurgulanmıyordu (vurgu yalnızca seçim değişince
// uygulanıyordu). Model isteği bekletilir, parça listeden seçilir, sonra model bırakılır.
test("model yüklenmeden seçilen parça, model gelince vurgulanır", async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "tr-TR",
    extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" },
  });
  const page = await ctx.newPage();
  let birak!: () => void;
  const bekle = new Promise<void>((r) => (birak = r));
  await page.route("**/*.glb", async (r) => {
    await bekle;
    await r.continue();
  });
  await page.goto("/demo/ornek-makine/pk-200");
  await expect(page.locator("model-viewer")).toBeAttached();
  const sensor = page.getByRole("button", { name: "Basınç sensörü" });
  await sensor.click();
  await expect(sensor).toHaveAttribute("aria-pressed", "true");
  birak();
  await page.waitForFunction(() => (document.querySelector("model-viewer") as { loaded?: boolean } | null)?.loaded === true, null, {
    timeout: 20_000,
  });
  const isik = () =>
    page.evaluate(() => {
      type M = { name: string; emissiveFactor: number[] };
      const el = document.querySelector("model-viewer") as unknown as { model?: { materials: M[] } };
      return Object.fromEntries((el.model?.materials ?? []).map((m) => [m.name, Math.max(...m.emissiveFactor)]));
    });
  await expect.poll(async () => (await isik())["basinc_sensoru"] ?? 0).toBeGreaterThan(0);
  const digerleri = Object.entries(await isik()).filter(([ad]) => ad !== "basinc_sensoru");
  expect(digerleri.length).toBeGreaterThan(0);
  for (const [, deger] of digerleri) expect(deger).toBe(0);
  await ctx.close();
});

// Sahip: A. Araç zincirinin çıktısı (flatten + join + quantize) tarayıcıda gerçekten açılmalı ve parça seçimi çalışmalı.
test("hazırlanmış model (npm run 3d -- hazirla çıktısı) açılır; malzemeler parça etiketleriyle aynı, seçim vurgular", async ({ browser }) => {
  // CLI'nin kendisi koşulur (meshoptimizer ESM; Playwright'ın test derleyicisi içe aktaramıyor).
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const cikti = join(mkdtempSync(join(tmpdir(), "3d-")), "hazir.glb");
  execFileSync(process.execPath, ["--import", "tsx", "scripts/3d/hazirla.ts", "hazirla", "public/3d/ornek-pk-200.glb", cikti], { stdio: "pipe" });
  const glb = readFileSync(cikti);

  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR", extraHTTPHeaders: { "accept-language": "tr-TR" } });
  const page = await ctx.newPage();
  await page.route("**/ornek-pk-200.glb", (r) => r.fulfill({ status: 200, contentType: "model/gltf-binary", body: glb }));
  await page.goto("/demo/ornek-makine/pk-200");
  await page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as { loaded?: boolean } | null)?.loaded === true, null, {
    timeout: 20_000,
  });
  const adlar = await page.evaluate(() =>
    (document.querySelector("model-viewer") as unknown as { model: { materials: { name: string }[] } }).model.materials.map((m) => m.name).sort(),
  );
  expect(adlar).toEqual(["acil_stop", "basinc_sensoru", "govde", "kontrol_paneli", "konveyor"]);
  await page.getByRole("button", { name: "Basınç sensörü" }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        (document.querySelector("model-viewer") as unknown as { model: { materials: { name: string; emissiveFactor: number[] }[] } }).model.materials
          .filter((m) => m.emissiveFactor.some((v) => v > 0))
          .map((m) => m.name),
      ),
    )
    .toEqual(["basinc_sensoru"]);
  await ctx.close();
});
