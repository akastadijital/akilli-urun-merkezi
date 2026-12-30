import { expect, test, type Page } from "@playwright/test";

// Sahip: A. 3D etkileşim (pazar öncesi): dokunulan parça dönüş merkezi olur; "Görünümü sıfırla" ilk görünüme döner.
type Mv = HTMLElement & {
  loaded?: boolean;
  getCameraTarget(): { x: number; y: number; z: number };
  getCameraOrbit(): { theta: number };
};

const yukle = async (page: Page) => {
  await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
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
  // Kendiliğinden sallanma (dokunma ipucu) en çok ~0,2 rad oynatır: gerçek döndürme bunun belirgin üstünde olmalı.
  await expect.poll(async () => Math.abs((await aci(page)) - ilkAci)).toBeGreaterThan(0.6);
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

// Kapalı gövdeli makinede (ör. panelli) içteki parçaya ulaşmak: gizle, yalnız bunu göster, tümünü göster.
type MvSecim = HTMLElement & {
  materialFromPoint(x: number, y: number): { name: string } | null;
  getCameraOrbit(): { radius: number };
};
const izgara = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector("model-viewer") as unknown as MvSecim;
    const r = el.getBoundingClientRect();
    const adlar = new Set<string>();
    for (let i = 1; i < 12; i++)
      for (let j = 1; j < 12; j++) {
        const m = el.materialFromPoint(r.x + (r.width * i) / 12, r.y + (r.height * j) / 12);
        if (m) adlar.add(m.name);
      }
    return [...adlar].sort();
  });
/** Modelin ortasındaki parça (düğmelere dokununca sayfa kayabilir: nokta her seferinde yeniden hesaplanır). */
const ortadaki = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector("model-viewer") as unknown as MvSecim;
    const r = el.getBoundingClientRect();
    return el.materialFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.name ?? null;
  });

test("gizlenen parça dokunuşta seçilmez, arkasındaki seçilir; tümünü göster geri getirir", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR", extraHTTPHeaders: { "accept-language": "tr-TR" } });
  const page = await ctx.newPage();
  await yukle(page);
  const kutu = (await page.locator("model-viewer").boundingBox())!;
  // Bir parçanın üstünde, arkasında başka parça olan nokta: gizleyince dokunuş arkadakine gitmeli.
  const p = { px: kutu.x + kutu.width / 2, py: kutu.y + kutu.height / 2 };
  expect(await ortadaki(page)).not.toBeNull();
  await page.mouse.click(p.px, p.py);
  await expect(page.getByTestId("secili-parca")).toContainText("Seçili parça");
  // Dokunulan nokta merkeze kayar: karşılaştırma kamera durduktan sonra alınır (yoksa kenardaki parça görünüp kaybolur).
  await expect
    .poll(async () => {
      const a = await hedef(page);
      await page.waitForTimeout(250);
      const b = await hedef(page);
      return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    })
    .toBeLessThan(0.0005);
  // Dokunulan (seçilen) parça artık ortadadır. Dokunmadan önce ölçülmez: açılışta kamera oturmadan ortadaki parça başkadır.
  const on = await ortadaki(page);
  expect(on).not.toBeNull();
  const tumParcalar = await izgara(page);

  await page.getByRole("button", { name: "Gizle", exact: true }).click();
  await expect(page.getByRole("button", { name: "Tümünü göster (1 gizli)" })).toBeVisible();
  await expect.poll(() => ortadaki(page)).not.toBe(on);
  expect(await izgara(page)).not.toContain(on);
  // Gizli seçili parça için "Göster" geri alır.
  await expect(page.getByRole("button", { name: "Göster", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Tümünü göster (1 gizli)" }).click();
  await expect.poll(() => ortadaki(page)).toBe(on);
  expect(await izgara(page)).toEqual(tumParcalar);
  await ctx.close();
});

test("yalnız bunu göster: yalnızca o parça kalır, kamera yaklaşır; listeden seçilen gizli parça görünür olur", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR", extraHTTPHeaders: { "accept-language": "tr-TR" } });
  const page = await ctx.newPage();
  await yukle(page);
  const liste = page.locator('section[aria-labelledby="viewer3d"] ul button');
  const n = await liste.count();
  expect(n).toBeGreaterThan(2);
  const tumParcalar = await izgara(page);
  const uzaklik = () => page.evaluate(() => (document.querySelector("model-viewer") as unknown as MvSecim).getCameraOrbit().radius);
  const once = await uzaklik();

  await liste.nth(0).click();
  await page.getByRole("button", { name: "Yalnız bunu göster" }).click();
  await expect(page.getByRole("button", { name: `Tümünü göster (${n - 1} gizli)` })).toBeVisible();
  // Tek görünen parça: ızgaradaki her isabet o parça, "Gizle" sunulmaz (boş sahne olmasın).
  await expect.poll(async () => (await izgara(page)).length).toBe(1);
  await expect(page.getByRole("button", { name: "Gizle", exact: true })).toHaveCount(0);
  await expect.poll(uzaklik).toBeLessThan(once * 0.8);

  // Listeden gizli parça seçilince görünür olur.
  await liste.nth(1).click();
  await expect(page.getByRole("button", { name: `Tümünü göster (${n - 2} gizli)` })).toBeVisible();
  // Kamera ilk parçaya yaklaşmıştı; tüm makineyi görmek için sıfırla.
  await page.getByRole("button", { name: "Görünümü sıfırla" }).click();
  await expect.poll(async () => (await izgara(page)).length).toBe(2);

  await page.getByRole("button", { name: `Tümünü göster (${n - 2} gizli)` }).click();
  await expect.poll(() => izgara(page)).toEqual(tumParcalar);
  // Düğmeler en az 44 px, sayfa taşmaz.
  for (const ad of ["Gizle", "Yalnız bunu göster"]) {
    const b = await page.getByRole("button", { name: ad, exact: true }).boundingBox();
    expect(b!.height).toBeGreaterThanOrEqual(44);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await ctx.close();
});

test("veri tasarrufunda 3D kendiliğinden inmez: düğmede boyut, liste çalışır, dokununca yüklenir", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR", extraHTTPHeaders: { "accept-language": "tr-TR" } });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" }, configurable: true });
  });
  const page = await ctx.newPage();
  const istekler: string[] = [];
  page.on("request", (r) => istekler.push(r.url()));
  await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
  const ac = page.getByRole("button", { name: "3D modeli aç (334 KB)" });
  await expect(ac).toBeVisible();
  await expect(page.getByTestId("3d-ac")).toContainText("3D görünüm otomatik açılmadı");
  await page.waitForTimeout(1000);
  expect(istekler.filter((u) => u.endsWith(".glb"))).toEqual([]);
  expect(await page.locator("model-viewer").count()).toBe(0);
  expect(await page.evaluate(() => customElements.get("model-viewer"))).toBeUndefined();
  // 3D olmadan da parça listeden seçilir.
  await page.locator('section[aria-labelledby="viewer3d"] ul button').first().click();
  await expect(page.getByTestId("secili-parca")).toContainText("Seçili parça");
  const b = await ac.boundingBox();
  expect(b!.height).toBeGreaterThanOrEqual(44);

  await ac.click();
  await page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as { loaded?: boolean } | null)?.loaded === true, null, { timeout: 20_000 });
  expect(istekler.filter((u) => u.endsWith(".glb"))).toHaveLength(1);
  // Önceden seçilen parça yüklenince vurgulanır (yükleme olayından sonraki çizimde).
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (document.querySelector("model-viewer") as unknown as { model: { materials: { name: string; emissiveFactor: number[] }[] } }).model.materials.filter((m) =>
            m.emissiveFactor.some((v) => v > 0),
          ).length,
      ),
    )
    .toBe(1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await ctx.close();
});

test("patlatılmış görünüm: kaydırıcı parçaları merkezden ayırır, 0 ve 'Görünümü sıfırla' özgüne döndürür", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "tr-TR", extraHTTPHeaders: { "accept-language": "tr-TR" } });
  const page = await ctx.newPage();
  await page.goto("/demo/ornek-makine/pk-200?sekme=3d");
  await page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as { loaded?: boolean } | null)?.loaded === true, null, { timeout: 20_000 });
  const konumlar = () =>
    page.evaluate(() => {
      const el = document.querySelector("model-viewer")!;
      const s = Object.getOwnPropertySymbols(el).find((x) => x.description === "scene")!;
      type N = { isMesh?: boolean; material?: { name: string }; getWorldPosition(v: unknown): { x: number; y: number; z: number }; position: { clone(): unknown }; traverse(f: (n: N) => void): void };
      const sahne = (el as unknown as Record<symbol, { model: N }>)[s];
      const out: Record<string, number[]> = {};
      sahne.model.traverse((n) => {
        if (n.isMesh && n.material) {
          const p = n.getWorldPosition(n.position.clone());
          out[n.material.name] = [p.x, p.y, p.z].map((v) => Math.round(v * 1000) / 1000);
        }
      });
      return out;
    });
  const ilk = await konumlar();
  const kaydirici = page.getByRole("slider", { name: "Patlatılmış görünüm" });
  await expect(kaydirici).toBeVisible();
  expect((await page.getByTestId("3d-ayirma").boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await kaydirici.fill("100");
  await expect.poll(async () => JSON.stringify(await konumlar())).not.toBe(JSON.stringify(ilk));
  const ayrik = await konumlar();
  // Konveyör (makinenin üstünde) yukarı kayar; en az bir parça yerinden oynar, hiçbiri NaN olmaz.
  expect(ayrik.konveyor[1]).toBeGreaterThan(ilk.konveyor[1]);
  // Gövde yerinde kalır; dıştaki küçük parça makinenin yakınında durur (eskiden 0,76 m uzağa giderdi).
  expect(ayrik.govde).toEqual(ilk.govde);
  const yol = Math.hypot(...ayrik.acil_stop.map((v, i) => v - ilk.acil_stop[i]));
  expect(yol).toBeGreaterThan(0.1);
  expect(yol).toBeLessThan(0.5);
  for (const v of Object.values(ayrik).flat()) expect(Number.isFinite(v)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // Listeden seçim ayrık görünümde de vurgular.
  await page.locator('section[aria-labelledby="viewer3d"] ul button').first().click();
  await expect(page.getByTestId("secili-parca")).toContainText("Seçili parça");
  // 0 özgün konum.
  await kaydirici.fill("0");
  await expect.poll(async () => JSON.stringify(await konumlar())).toBe(JSON.stringify(ilk));
  // Sıfırla da ayırmayı kaldırır.
  await kaydirici.fill("60");
  await expect.poll(async () => JSON.stringify(await konumlar())).not.toBe(JSON.stringify(ilk));
  await page.getByTestId("3d-sifirla").click();
  await expect(kaydirici).toHaveValue("0");
  await expect.poll(async () => JSON.stringify(await konumlar())).toBe(JSON.stringify(ilk));
  await ctx.close();
});
