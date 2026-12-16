import { expect, test, type Page } from "@playwright/test";

// Sahip: A. 3D etkileşim (pazar öncesi): dokunulan parça dönüş merkezi olur; "Görünümü sıfırla" ilk görünüme döner.
type Mv = HTMLElement & {
  loaded?: boolean;
  getCameraTarget(): { x: number; y: number; z: number };
  getCameraOrbit(): { theta: number };
};

const yukle = async (page: Page) => {
  await page.goto("/demo/ornek-makine/pk-200");
  await page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as Mv | null)?.loaded === true, null, { timeout: 20_000 });
};
const hedef = (page: Page) => page.evaluate(() => (document.querySelector("model-viewer") as unknown as Mv).getCameraTarget());
const aci = (page: Page) => page.evaluate(() => (document.querySelector("model-viewer") as unknown as Mv).getCameraOrbit().theta);

test("parçaya dokununca o nokta merkeze gelir; sıfırla ilk görünüme döner", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR", extraHTTPHeaders: { "accept-language": "tr-TR" } });
  const page = await ctx.newPage();
  await yukle(page);
  // Referans: sıfırlanmış görünüm (yüklü makinede açılıştaki kamera henüz yerine oturmamış olabilir).
  await page.getByRole("button", { name: "Görünümü sıfırla" }).click();
  await page.waitForTimeout(300);
  const ilkHedef = await hedef(page);
  const ilkAci = await aci(page);

  const kutu = (await page.locator("model-viewer").boundingBox())!;
  // Merkezden kayık bir noktadaki parçayı bul (malzemesi olan ilk nokta).
  const nokta = await page.evaluate(
    ({ x, y, w, h }) => {
      const el = document.querySelector("model-viewer") as unknown as { materialFromPoint(x: number, y: number): unknown };
      for (const [dx, dy] of [[-0.25, 0.1], [0.25, 0.1], [-0.2, -0.15], [0.2, -0.15], [0, 0.2]]) {
        const px = x + w / 2 + dx * w;
        const py = y + h / 2 + dy * h;
        if (el.materialFromPoint(px, py)) return { px, py };
      }
      return null;
    },
    { x: kutu.x, y: kutu.y, w: kutu.width, h: kutu.height },
  );
  expect(nokta).not.toBeNull();
  await page.mouse.click(nokta!.px, nokta!.py);
  await expect(page.getByTestId("secili-parca")).toContainText("Seçili parça");
  await expect
    .poll(async () => {
      const h = await hedef(page);
      return Math.hypot(h.x - ilkHedef.x, h.y - ilkHedef.y, h.z - ilkHedef.z);
    })
    .toBeGreaterThan(0.05);

  // Döndür, sonra sıfırla.
  await page.mouse.move(kutu.x + kutu.width / 2, kutu.y + kutu.height / 2);
  await page.mouse.down();
  await page.mouse.move(kutu.x + kutu.width / 2 + 80, kutu.y + kutu.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await aci(page)) - ilkAci)).toBeGreaterThan(0.1);
  // Ataletin bitmesini bekle (yüklü makinede döndürme bırakıldıktan sonra da sürer).
  await expect
    .poll(async () => {
      const a1 = await aci(page);
      await page.waitForTimeout(200);
      return Math.abs((await aci(page)) - a1);
    })
    .toBeLessThan(0.001);

  await page.getByRole("button", { name: "Görünümü sıfırla" }).click();
  // İlk görünüm: camera-orbit="35deg …" (yüklü makinede açılış referansı kayabilir; açıyla karşılaştırılır).
  const OTUZ_BES = (35 * Math.PI) / 180;
  const fark = (a: number) => Math.abs(Math.atan2(Math.sin(a - OTUZ_BES), Math.cos(a - OTUZ_BES)));
  await expect.poll(async () => fark(await aci(page)), { timeout: 15_000 }).toBeLessThan(0.02);
  await expect
    .poll(async () => {
      const h = await hedef(page);
      return Math.hypot(h.x - ilkHedef.x, h.y - ilkHedef.y, h.z - ilkHedef.z);
    })
    .toBeLessThan(0.01);
  // Sıfırlama seçimi bırakmaz.
  await expect(page.getByTestId("secili-parca")).toContainText("Seçili parça");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await ctx.close();
});

test("sıfırla düğmesi kullanıcının dilinde ve en az 44 px", async ({ browser }) => {
  test.setTimeout(90_000); // iki dilde iki ayrı sayfa ve model yüklemesi
  for (const [dil, metin] of [
    ["en-US", "Reset view"],
    ["de-DE", "Ansicht zurücksetzen"],
  ] as const) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: dil, extraHTTPHeaders: { "accept-language": dil } });
    const page = await ctx.newPage();
    await yukle(page);
    const d = page.getByRole("button", { name: metin });
    await expect(d).toBeVisible();
    expect((await d.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await ctx.close();
  }
});
