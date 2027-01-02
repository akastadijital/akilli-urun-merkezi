import { expect, test } from "@playwright/test";

// Sahip: B. 3D parça seçici, telefon (375px). Örnek model: public/3d/ornek-pk-200.glb (scripts/3d/ornek-model.mjs)

test.describe("3D parça seçici", () => {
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
    await page.goto("/p/pk-200?sekme=3d");
    await expect(page.getByRole("heading", { name: "3D görünüm" })).toBeVisible();
    await expect(page.locator("model-viewer")).toBeAttached();

    const body = JSON.parse((await view3d).postData() ?? "{}");
    expect(Object.keys(body).sort()).toEqual(["event", "locale", "productSlug", "sessionId"]);
    expect(body).toMatchObject({ event: "view_3d", productSlug: "pk-200" });

    const sensor = page.getByRole("button", { name: "Basınç sensörü", exact: true });
    await sensor.click();
    await expect(sensor).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("secili-parca")).toContainText("Basınç sensörü");

    // Parça numarası ve stok; numara talep mesajına da girer.
    await expect(page.getByTestId("parca-bilgisi")).toContainText("200-PS-01");
    await expect(page.getByTestId("parca-bilgisi")).toContainText("Stokta");
    await expect(page.getByTestId("parca-bilgisi")).toContainText("2 iş günü");

    // Teklif: örnek firmada yalnızca e-posta var → mailto; tıklama quote_click olayı gönderir.
    const teklif = page.getByRole("link", { name: "Yedek parça talebi" });
    await expect(teklif).toHaveAttribute("href", /^mailto:servis@example\.com\?subject=/);
    expect(decodeURIComponent((await teklif.getAttribute("href"))!)).toContain("Parça no: 200-PS-01");
    const quote = page.waitForRequest(
      (r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes('"quote_click"'),
    );
    // Kayıt sınırına takılan (429) kullanıcı da servise ulaşır: mesaj numarasıyla açılır.
    await page.route("**/api/talep", (r) => r.fulfill({ status: 429 }));
    const talep = page.waitForRequest("**/api/talep");
    await teklif.click({ noWaitAfter: true });
    const kayit = JSON.parse((await talep).postData() ?? "{}");
    expect(kayit).toMatchObject({ tur: "parca", productSlug: "pk-200", parca: "basinc_sensoru", no: expect.stringMatching(/^T-[2-9A-Z]{6}$/) });
    // Mesajda ve ekranda aynı numara.
    expect(decodeURIComponent((await teklif.getAttribute("href"))!)).toContain(`Talep no: ${kayit.no}`);
    await expect(page.getByText(`Talep no: ${kayit.no}`)).toBeVisible();
    expect(JSON.parse((await quote).postData() ?? "{}")).toMatchObject({ event: "quote_click", productSlug: "pk-200" });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await ctx.close();
  });

  test("satış demosu ölçülmez; kılavuzun onaysız olduğu yazar", async ({ page }) => {
    const olaylar: string[] = [];
    page.on("request", (r) => /\/api\/(track|talep)$/.test(r.url()) && olaylar.push(r.postData() ?? ""));
    await page.goto("/demo/ornek-makine/pk-200?sekme=3d&dil=tr");
    // Demo kılavuzunda üretici onayı yoktur: sohbet notu "onaylı kılavuz" demez.
    await expect(page.getByText(/üreticiye onaylatılmamıştır/)).toBeAttached();
    await expect(page.getByText(/üreticinin onaylı kılavuzundan/)).toHaveCount(0);
    // Model yüklendi (view_3d anı) ve teklif tıklandı: ikisi de gönderilmez.
    await expect.poll(() => page.locator("model-viewer").evaluate((el) => (el as unknown as { loaded?: boolean }).loaded === true), { timeout: 20_000 }).toBe(true);
    await page.getByRole("button", { name: "Basınç sensörü", exact: true }).click();
    await page.getByRole("link", { name: "Yedek parça talebi" }).click({ noWaitAfter: true });
    expect(olaylar).toEqual([]);
  });

  test("demo sohbeti: 3D'de seçilen parça sohbete bağlam olur, kaynak sayfa gelir", async ({ browser }) => {
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 812 },
      locale: "tr-TR",
      extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" },
    });
    const page = await ctx.newPage();
    await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
    await expect(page.getByTestId("demo-notu")).toHaveText("Bu bir tanıtım demosudur, firmanın resmi kılavuzu değildir.");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.getByRole("button", { name: "Basınç sensörü", exact: true }).click();
    await page.getByTestId("3d-asistan").click();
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
    await page.getByRole("tab", { name: "3D & AR" }).click();
    await expect(page.getByTestId("secili-parca")).toHaveText("");
    await expect(page.getByRole("button", { name: "Basınç sensörü", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Yedek parça talebi")).toHaveCount(0);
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
  await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
  await expect(page.getByTestId("3d-yuklenemedi")).toHaveText(/3D görünüm yüklenemedi/);
  await expect(page.locator("model-viewer")).toHaveCount(0);
  const sensor = page.getByRole("button", { name: "Basınç sensörü", exact: true });
  await sensor.click();
  await expect(page.getByTestId("secili-parca")).toContainText("Basınç sensörü");
  await expect(page.getByRole("link", { name: "Yedek parça talebi" })).toBeVisible();
  await ctx.close();
});

// Sahip: A. 3D bölümü sonradan eklenince sohbeti ekran dışına itiyordu (CLS 0,21). Artık ayrı sekmede; sayfa yüklenirken
// düzen kayması iyi sınırın (0,1) altında kalmalı.
test("ürün sayfası yüklenirken düzen kaymaz (CLS): 3D ve kılavuz sekmesi", async ({ browser }) => {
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
  await page.goto("/p/pk-200?sekme=3d");
  await expect(page.locator("model-viewer")).toBeAttached();
  const cls = async () => {
    await page.waitForTimeout(500);
    return page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  };
  expect(await cls()).toBeLessThan(0.1);
  await page.goto("/p/pk-200");
  await expect(page.getByTestId("okuyucu")).toBeVisible();
  expect(await cls()).toBeLessThan(0.1);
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
  await page.goto("/p/pk-200?sekme=3d");
  await expect.poll(() => kesilen).toBeGreaterThan(0);
  await expect(page.getByTestId("3d-modul-yok")).toBeVisible();
  await expect(page.getByText("Geçici bir sorun oluştu", { exact: false })).toHaveCount(0);
  await page.getByRole("tab", { name: "Kılavuz" }).click();
  await expect(page.getByRole("link", { name: /\(PDF\)/ })).toBeVisible();
  await page.getByRole("tab", { name: "AI Destek" }).click();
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
  await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
  await expect(page.locator("model-viewer")).toBeAttached();
  const sensor = page.getByRole("button", { name: "Basınç sensörü", exact: true });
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
  await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
  await page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as { loaded?: boolean } | null)?.loaded === true, null, {
    timeout: 20_000,
  });
  const adlar = await page.evaluate(() =>
    (document.querySelector("model-viewer") as unknown as { model: { materials: { name: string }[] } }).model.materials.map((m) => m.name).sort(),
  );
  expect(adlar).toEqual(["acil_stop", "basinc_sensoru", "govde", "kontrol_paneli", "konveyor"]);
  await page.getByRole("button", { name: "Basınç sensörü", exact: true }).click();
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

// Sahip: A. Pazar öncesi 3D sağlamlık (denetim bulguları): sürükleyip döndürmek parça seçmez, WebGL yoksa boş kutu
// yerine açıklama, telefonda WebGL bağlamı kaybı 3D'yi kapatmaz, AR düğmesi kullanıcının dilinde ve gerçek ölçekte.
test.describe("3D sağlamlık", () => {
  const sayfa = async (browser: import("@playwright/test").Browser, init?: () => void) => {
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 812 },
      locale: "tr-TR",
      extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" },
    });
    const page = await ctx.newPage();
    if (init) await page.addInitScript(init);
    return { ctx, page };
  };
  const yuklendi = (page: import("@playwright/test").Page) =>
    page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as { loaded?: boolean } | null)?.loaded === true, null, {
      timeout: 20_000,
    });

  test("fareyle sürükleyip döndürmek parça seçmez; yerinde tıklamak seçer", async ({ browser }) => {
    const { ctx, page } = await sayfa(browser);
    await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
    await yuklendi(page);
    const kutu = (await page.locator("model-viewer").boundingBox())!;
    const x = kutu.x + kutu.width / 2;
    const y = kutu.y + kutu.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(page.getByTestId("secili-parca")).toHaveText("");
    await page.mouse.click(x, y);
    await expect(page.getByTestId("secili-parca")).toContainText("Seçili parça");
    await ctx.close();
  });

  test("WebGL yoksa boş kutu yerine açıklama; view_3d gönderilmez; liste çalışır", async ({ browser }) => {
    const { ctx, page } = await sayfa(browser, () => {
      const asil = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tur: string, ...r: unknown[]) {
        if (tur === "webgl" || tur === "webgl2" || tur === "experimental-webgl") return null;
        return (asil as (...a: unknown[]) => unknown).call(this, tur, ...r);
      } as typeof asil;
    });
    const olaylar: string[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/track")) olaylar.push(r.postData() ?? "");
    });
    await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
    await expect(page.getByTestId("3d-yuklenemedi")).toHaveText(/3D görünüm yüklenemedi/);
    await expect(page.locator("model-viewer")).toHaveCount(0);
    await page.getByRole("button", { name: "Basınç sensörü", exact: true }).click();
    await expect(page.getByTestId("secili-parca")).toContainText("Basınç sensörü");
    await page.waitForTimeout(1000);
    expect(olaylar.some((o) => o.includes('"view_3d"'))).toBe(false);
    await ctx.close();
  });

  test("WebGL bağlamı kaybı 3D'yi kapatmaz; yalnızca yükleme hatası kapatır", async ({ browser }) => {
    const { ctx, page } = await sayfa(browser);
    await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
    await yuklendi(page);
    await page.evaluate(() =>
      document.querySelector("model-viewer")!.dispatchEvent(new CustomEvent("error", { detail: { type: "webglcontextlost" } })),
    );
    await page.waitForTimeout(300);
    await expect(page.locator("model-viewer")).toBeAttached();
    await expect(page.getByTestId("3d-yuklenemedi")).toHaveCount(0);
    await page.evaluate(() =>
      document.querySelector("model-viewer")!.dispatchEvent(new CustomEvent("error", { detail: { type: "loadfailure" } })),
    );
    await expect(page.getByTestId("3d-yuklenemedi")).toBeVisible();
    await ctx.close();
  });

  test("AR gerçek ölçekte, düğme ve erişilebilirlik metni kullanıcının dilinde; alt metinde ürün adı", async ({ browser }) => {
    for (const [dil, ar] of [
      ["tr-TR", "Ortamınızda görün (AR)"],
      ["de-DE", "In Ihrer Umgebung ansehen (AR)"],
    ] as const) {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: dil, extraHTTPHeaders: { "accept-language": dil } });
      const page = await ctx.newPage();
      await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
      const mv = page.locator("model-viewer");
      await expect(mv).toHaveAttribute("ar-scale", "fixed");
      // React 19 özel öğede tanımlı özelliği (alt) öznitelik yerine özellik olarak atar.
      await expect.poll(() => mv.evaluate((el) => (el as unknown as { alt: string }).alt)).toMatch(/PK-200/);
      await expect(page.getByTestId("ar-dugmesi")).toHaveText(ar);
      const a11y = await mv.evaluate((el) => (el as unknown as { a11y: unknown }).a11y ?? el.getAttribute("a11y"));
      expect(JSON.parse(typeof a11y === "string" ? a11y : JSON.stringify(a11y))["interaction-prompt"]).toBeTruthy();
      await ctx.close();
    }
  });

  test("AR'a bütün makine gider: seçim, gizleme ve ayırma AR açılırken kalkar, sonra geri gelir", async ({ page }) => {
    await page.goto("/demo/ornek-makine/pk-200?sekme=3d&dil=tr");
    const mv = page.locator("model-viewer");
    await expect.poll(() => mv.evaluate((el) => (el as unknown as { loaded: boolean }).loaded), { timeout: 20_000 }).toBe(true);
    await expect(mv).toHaveAttribute("xr-environment", "");
    await page.getByRole("button", { name: "Acil stop" }).click();
    await page.getByRole("button", { name: "Gizle", exact: true }).click();
    await page.getByRole("button", { name: "Konveyör", exact: true }).first().click();
    await page.getByRole("slider").fill("100");

    type Mesh = { isMesh?: boolean; visible: boolean; position: { length(): number }; material: { name: string; transparent: boolean; emissive: { getHex(): number } } };
    const durumOku = () =>
      mv.evaluate((el) => {
        const oku = () => {
          const s = Object.getOwnPropertySymbols(el).find((x) => x.description === "scene")!;
          const r = { gizli: 0, soluk: 0, parlak: 0, yer: [] as string[] };
          (el as unknown as Record<symbol, { model: { traverse(f: (n: Mesh & { position: { x: number; y: number; z: number } }) => void): void } }>)[s].model.traverse((n) => {
            if (!n.isMesh) return;
            if (!n.visible) r.gizli++;
            if (n.material.transparent) r.soluk++;
            if (n.material.emissive.getHex() > 0) r.parlak++;
            r.yer.push([n.position.x, n.position.y, n.position.z].map((v) => v.toFixed(3)).join());
          });
          return r;
        };
        const w = window as unknown as { oku: typeof oku };
        w.oku = oku;
        return oku();
      });
    await expect.poll(async () => (await durumOku()).gizli).toBe(1);
    const once = await durumOku();
    expect(once.soluk).toBeGreaterThan(0);
    expect(once.parlak).toBe(1);

    // Düğmenin kendi tıklama olayı, model-viewer'ın AR'ı başlattığı andır: sahne o an temiz olmalı.
    const anda = await page.getByTestId("ar-dugmesi").evaluate(
      (d) =>
        new Promise<ReturnType<typeof Object>>((coz) => {
          d.addEventListener("click", () => coz((window as unknown as { oku: () => object }).oku()), { once: true });
          (d as HTMLElement).click();
        }),
    );
    expect(anda).toMatchObject({ gizli: 0, soluk: 0, parlak: 0 });
    expect((anda as typeof once).yer).not.toEqual(once.yer);

    await mv.evaluate((el) => el.dispatchEvent(new CustomEvent("ar-status", { detail: { status: "not-presenting" } })));
    expect(await durumOku()).toEqual(once);
  });
});
