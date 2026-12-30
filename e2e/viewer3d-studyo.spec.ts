import sharp from "sharp";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Sahip: A. 3D stüdyo görünümü (375px): açılış karesi, kendiliğinden dönüş, kontrol çubuğu, ölçüler, tam ekran, seçimi bırakma.
type Mv = HTMLElement & {
  loaded?: boolean;
  autoRotate: boolean;
  turntableRotation: number;
  environmentImage: string;
  getCameraOrbit(): { theta: number; phi: number };
  materialFromPoint(x: number, y: number): unknown;
  model: { materials: { name: string; emissiveFactor: number[] }[] };
};
const ac = async (browser: Browser, o: { hareket?: boolean; dil?: string } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR", reducedMotion: o.hareket ? "no-preference" : "reduce" });
  const page = await ctx.newPage();
  return { ctx, page, adres: `/demo/ornek-makine/pk-200?sekme=3d&dil=${o.dil ?? "tr"}` };
};
const yuklendi = (page: Page) =>
  page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as Mv | null)?.loaded === true, null, { timeout: 20_000 });
const mv = <T>(page: Page, f: (el: Mv) => T) => page.locator("model-viewer").evaluate(f as unknown as (e: Element) => T);
const tasma = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("model gelene kadar açılış karesi durur, gelince kalkar; stüdyo ışığı kullanılır; dokular engellenmez", async ({ browser }) => {
  const { ctx, page, adres } = await ac(browser);
  const engel: string[] = [];
  page.on("console", (m) => /Content Security Policy/i.test(m.text()) && engel.push(m.text()));
  let birak!: () => void;
  const bekle = new Promise<void>((r) => (birak = r));
  await page.route("**/*.glb", async (r) => {
    await bekle;
    await r.continue();
  });
  await page.goto(adres);
  await expect(page.getByTestId("3d-poster").locator("img")).toBeVisible();
  await expect(page.getByTestId("3d-olcu")).toBeDisabled();
  birak();
  await yuklendi(page);
  await expect(page.getByTestId("3d-poster")).toHaveCount(0);
  expect(await mv(page, (e) => e.environmentImage)).toBe("/3d/studyo.hdr");
  expect(engel).toEqual([]);
  await ctx.close();
});

test("dokunulana kadar yavaşça döner, dokununca durur; hareket azaltma açıksa dönmez", async ({ browser }) => {
  const { ctx, page, adres } = await ac(browser, { hareket: true });
  await page.goto(adres);
  await yuklendi(page);
  await expect.poll(() => mv(page, (e) => e.turntableRotation), { timeout: 15_000 }).toBeGreaterThan(0.02);
  await page.getByRole("button", { name: "Ön", exact: true }).click();
  await expect.poll(() => mv(page, (e) => e.turntableRotation)).toBe(0);
  expect(await mv(page, (e) => e.autoRotate)).toBe(false);
  await ctx.close();

  const b = await ac(browser);
  await b.page.goto(b.adres);
  await yuklendi(b.page);
  await b.page.waitForTimeout(1500);
  expect(await mv(b.page, (e) => e.turntableRotation)).toBe(0);
  await b.ctx.close();
});

test("hazır açılar kamerayı götürür; kullanıcı döndürünce seçili açı kalkar; düğmeler 44 px", async ({ browser }) => {
  const { ctx, page, adres } = await ac(browser);
  await page.goto(adres);
  await yuklendi(page);
  for (const [ad, theta, phi] of [["Ön", 0, 90], ["Yan", 90, 90], ["Üst", 0, 0], ["İzometrik", 35, 70]] as const) {
    const d = page.getByRole("button", { name: ad, exact: true });
    await d.click();
    await expect(d).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(async () => {
        const o = await mv(page, (e) => { const { theta, phi } = e.getCameraOrbit(); return { theta, phi }; });
        const der = (r: number) => (r * 180) / Math.PI;
        return (ad === "Üst" ? 0 : Math.abs(der(o.theta) - theta)) + Math.abs(der(o.phi) - phi);
      }, { timeout: 15_000 })
      .toBeLessThan(1.5);
  }
  for (const d of await page.getByTestId("3d-kontrol").getByRole("button").all()) expect((await d.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // Klavye odağı kütüphanenin iç öğesindedir.
  await page.locator("model-viewer .userInput").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("button", { name: "İzometrik", exact: true })).toHaveAttribute("aria-pressed", "false");
  await ctx.close();
});

test("ölçüler en × boy × yükseklik gösterir; patlatılınca kapanır; Arapça ve Almancada taşmaz", async ({ browser }) => {
  test.setTimeout(90_000);
  const { ctx, page, adres } = await ac(browser);
  await page.goto(adres);
  await yuklendi(page);
  const olcu = page.getByTestId("3d-olcu");
  await olcu.click();
  await expect(page.getByTestId("3d-olculer").getByRole("status")).toHaveText("En 1,81 m × Boy 0,81 m × Yükseklik 1,75 m");
  // Çizgi modelin tabanına oturur: iki ucu da çizilmiş ve uzunluğu var.
  await expect
    .poll(() => page.locator('[data-cizgi="en"]').evaluate((l) => Math.hypot(+l.getAttribute("x1")! - +l.getAttribute("x2")!, +l.getAttribute("y1")! - +l.getAttribute("y2")!)))
    .toBeGreaterThan(80);
  await page.getByRole("slider", { name: "Patlatılmış görünüm" }).fill("50");
  await expect(olcu).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("3d-olculer")).toHaveCount(0);
  await ctx.close();
  for (const dil of ["ar", "de", "fr"]) {
    const x = await ac(browser, { dil });
    await x.page.goto(x.adres);
    await yuklendi(x.page);
    await x.page.getByTestId("3d-olcu").click();
    await expect(x.page.getByTestId("3d-olculer")).toBeVisible();
    expect(await tasma(x.page), dil).toBeLessThanOrEqual(0);
    // Düğme yazısı kendi kutusundan taşmaz.
    const tasan = await x.page.getByTestId("3d-kontrol").getByRole("button").evaluateAll((l) => l.filter((d) => d.scrollWidth > d.clientWidth).map((d) => d.textContent));
    expect(tasan, dil).toEqual([]);
    await x.ctx.close();
  }
});

test("seçili parçanın adı 3D'de durur; boşluğa dokunmak seçimi bırakır", async ({ browser }) => {
  const { ctx, page, adres } = await ac(browser);
  await page.goto(adres);
  await yuklendi(page);
  await page.getByRole("button", { name: "Basınç sensörü", exact: true }).click();
  await expect(page.getByTestId("3d-parca-adi")).toHaveText("Basınç sensörü");
  await page.locator("model-viewer").scrollIntoViewIfNeeded();
  const k = (await page.locator("model-viewer").boundingBox())!;
  const nokta = { x: k.x + 12, y: k.y + k.height - 12 };
  expect(await page.evaluate(({ x, y }) => (document.querySelector("model-viewer") as unknown as Mv).materialFromPoint(x, y), nokta)).toBeNull();
  await page.mouse.click(nokta.x, nokta.y);
  await expect(page.getByTestId("secili-parca")).toHaveText("");
  await expect(page.getByTestId("3d-parca-adi")).toHaveCount(0);
  expect(await mv(page, (e) => e.model.materials.filter((m) => m.emissiveFactor.some((v) => v > 0)).length)).toBe(0);
  await ctx.close();
});

test("seçili parça kendi renginden bağımsız mavidir: kırmızı buton mor, sarı kutu yeşil görünmez", async ({ browser }) => {
  const { ctx, page, adres } = await ac(browser);
  await page.goto(adres);
  await yuklendi(page);
  const m = page.locator("model-viewer");
  /** Belirgin renkli noktaların ton dağılımı (0-360): kırmızı 0, sarı 60, yeşil 120, mavi 220, mor 280. */
  const tonlar = async () => {
    // Ortada: üstteki sabit sekme çubuğunun yazıları (kenar pikselleri renklidir) kareye girmesin.
    await m.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
    const { data, info } = await sharp(await m.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const out = { mavi: 0, baska: 0 };
    for (let i = 0; i < data.length; i += info.channels) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const [az, cok] = [Math.min(r, g, b), Math.max(r, g, b)];
      if (cok - az < 90) continue;
      const t = cok === r ? (60 * (g - b)) / (cok - az) : cok === g ? 120 + (60 * (b - r)) / (cok - az) : 240 + (60 * (r - g)) / (cok - az);
      out[t > 195 && t < 245 ? "mavi" : "baska"]++;
    }
    return out;
  };
  await expect.poll(async () => (await tonlar()).baska, { timeout: 10_000 }).toBeGreaterThan(100); // kırmızı buton, sarı kutu, koliler
  await page.getByRole("button", { name: "Acil stop butonu", exact: true }).click();
  // Soluk kalan ikaz lambası ve koliler ölçüyü bozmasın: yalnızca seçili parça durur, kamera ona yaklaşır.
  await page.getByRole("button", { name: "Yalnız bunu göster" }).click();
  // Ad etiketi de mavidir; ölçüyü bozmasın.
  await page.addStyleTag({ content: '[data-testid="3d-parca-adi"]{visibility:hidden}' });
  await expect.poll(async () => (await tonlar()).baska, { timeout: 10_000 }).toBeLessThan(15);
  expect((await tonlar()).mavi).toBeGreaterThan(500);
  await ctx.close();
});

test("saydam kapağın arkasındaki parça dokunarak seçilir", async ({ browser }) => {
  const { ctx, page, adres } = await ac(browser);
  // Örnek makinenin gövdesi cam yapılır: önden bakınca arkasında konveyör ya da kontrol paneli kalır.
  await page.route("**/ornek-pk-200.glb", async (r) => {
    const b = await (await r.fetch()).body();
    const n = b.readUInt32LE(12);
    const j = JSON.parse(b.subarray(20, 20 + n).toString("utf8"));
    const g = j.materials.find((m: { name: string }) => m.name === "govde");
    g.alphaMode = "BLEND";
    g.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 0.2];
    let json = Buffer.from(JSON.stringify(j));
    json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
    const bas = Buffer.from(b.subarray(0, 20));
    bas.writeUInt32LE(20 + json.length + (b.length - 20 - n), 8);
    bas.writeUInt32LE(json.length, 12);
    await r.fulfill({ status: 200, contentType: "model/gltf-binary", body: Buffer.concat([bas, json, b.subarray(20 + n)]) });
  });
  await page.goto(adres);
  await yuklendi(page);
  await page.getByRole("button", { name: "Üst", exact: true }).click();
  await page.waitForTimeout(1200);
  await page.locator("model-viewer").scrollIntoViewIfNeeded();
  // Üstten bakınca tam ortada makinenin tepe kapağı (gövde) durur, altında konveyör vardır.
  const k = (await page.locator("model-viewer").boundingBox())!;
  const nokta = { x: k.x + k.width / 2 + 30, y: k.y + k.height / 2 };
  expect(await page.evaluate(({ x, y }) => ((document.querySelector("model-viewer") as unknown as Mv).materialFromPoint(x, y) as { name: string }).name, nokta)).toBe("govde");
  await page.mouse.click(nokta.x, nokta.y);
  await expect(page.getByTestId("secili-parca")).toContainText("Konveyör");
  await ctx.close();
});

test("tam ekran: tarayıcı izin vermese de sayfayı kaplar; Escape ve düğme kapatır", async ({ browser }) => {
  const { ctx, page, adres } = await ac(browser);
  // iPhone: öğe tam ekranı yok.
  await page.addInitScript(() => Object.defineProperty(Element.prototype, "requestFullscreen", { value: undefined, configurable: true }));
  await page.goto(adres);
  await yuklendi(page);
  const kutu = page.getByTestId("3d-cerceve");
  await page.getByRole("button", { name: "Tam ekran", exact: true }).click();
  await expect.poll(async () => (await kutu.boundingBox())!).toMatchObject({ x: 0, y: 0, width: 375, height: 812 });
  await page.keyboard.press("Escape");
  await expect(kutu).not.toHaveAttribute("data-tam", "true");
  await page.getByRole("button", { name: "Tam ekran", exact: true }).click();
  await page.getByRole("button", { name: "Tam ekranı kapat" }).click();
  await expect(kutu).not.toHaveAttribute("data-tam", "true");
  await ctx.close();
});
