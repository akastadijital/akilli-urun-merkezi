import { expect, test, type Page } from "@playwright/test";

// Sahip: A. Ürün sayfasındaki servis asistanı, telefon (375px). Örnek kılavuz: pk-200 (src/lib/demo-data.ts).

async function trPage(browser: import("@playwright/test").Browser) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "tr-TR",
    extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" },
  });
  return { ctx, page: await ctx.newPage() };
}

const sor = async (page: Page, metin: string) => {
  await page.getByLabel("Sorunuz").fill(metin);
  await page.getByRole("button", { name: "Gönder" }).click();
};

const taşma = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe("/p/pk-200 servis asistanı", () => {

  test("selam/teşekkür: hazır cevap, servise aktarma yok, kaynak yok", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    const kacis = page.waitForRequest(
      (r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes('"chat_escalation"'),
      { timeout: 3000 },
    ).catch(() => null);
    await page.goto("/p/pk-200");
    await sor(page, "merhaba");
    await expect(page.getByText(/servis asistanıyım/)).toBeVisible();
    await sor(page, "teşekkürler");
    await expect(page.getByText("Rica ederim.", { exact: false })).toBeVisible();
    await expect(page.getByText(/yetkili servise başvurun/)).toHaveCount(0);
    await expect(page.getByText(/Kaynak: sayfa/)).toHaveCount(0);
    expect(await kacis).toBeNull();
    expect(await taşma(page)).toBeLessThanOrEqual(0);
    await ctx.close();
  });
  test("riskli konu: kırmızı uyarı, yetkili teknisyen, kaynak sayfa; chat_question olayı; taşma yok", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    const olay = page.waitForRequest(
      (r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes('"chat_question"'),
    );
    await page.goto("/p/pk-200");
    await sor(page, "basınç sensörünü nasıl değiştiririm");

    const uyari = page.getByTestId("sohbet-risk");
    await expect(uyari).toContainText("yetkili teknisyen", { ignoreCase: true });
    await expect(page.getByText("Kaynak: sayfa 12")).toBeVisible();
    // Uyarı ayrı şerit olarak cevabın ÜSTÜNDE ve bir kez; cevap metni kırmızı zeminde değil.
    await expect(page.getByText(/GÜVENLİK UYARISI/)).toHaveCount(1);
    const serit = (await uyari.boundingBox())!;
    const kaynak = (await page.getByText("Kaynak: sayfa 12").boundingBox())!;
    expect(serit.y).toBeLessThan(kaynak.y);
    const govdeZemini = await page
      .getByText("Kaynak: sayfa 12")
      .evaluate((el) => getComputedStyle(el.closest("div")!).backgroundColor);
    expect(govdeZemini).toBe("rgba(0, 0, 0, 0)");

    const body = JSON.parse((await olay).postData() ?? "{}");
    // Kişisel veri/soru metni ölçüme gitmez
    expect(Object.keys(body).sort()).toEqual(["event", "locale", "productSlug", "sessionId"]);
    expect(await taşma(page)).toBeLessThanOrEqual(0);
    await ctx.close();
  });

  test("kılavuzda olmayan soru: uydurmaz, servise aktarır; chat_escalation olayı", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    const olay = page.waitForRequest(
      (r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes('"chat_escalation"'),
    );
    await page.goto("/p/pk-200");
    await sor(page, "garanti süresi kaç yıl");
    await expect(page.getByText(/kılavuzda bulamadım/i)).toBeVisible();
    await expect(page.getByText(/Kaynak: sayfa/)).toHaveCount(0);
    await olay;
    await ctx.close();
  });

  test("sunucu cevap vermezse 'Kılavuz taranıyor…' sonsuza kalmaz: süre dolunca 'ulaşılamıyor'", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    await page.clock.install();
    await page.route("**/api/chat", () => {}); // istek asılı kalır, cevap gelmez
    await page.goto("/p/pk-200");
    await sor(page, "bant takıldı");
    await expect(page.getByText("Kılavuz taranıyor…")).toBeVisible();
    await page.clock.fastForward(60_000);
    await expect(page.getByText("Kılavuz taranıyor…")).toBeVisible(); // en uzun sunucu yolu (50 sn) kesilmez
    await page.clock.fastForward(31_000);
    await expect(page.getByText(/Sunucuya şu an ulaşılamıyor/)).toBeVisible();
    await expect(page.getByText("Kılavuz taranıyor…")).toHaveCount(0);
    await ctx.close();
  });

  test("3D'de parça seçilince sohbete bağlam olur ve istekle gider", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    await page.goto("/p/pk-200");
    await page.getByRole("button", { name: "Basınç sensörü" }).click();
    await expect(page.getByTestId("sohbet-parca")).toContainText("Basınç sensörü");

    const istek = page.waitForRequest((r) => r.url().endsWith("/api/chat"));
    await sor(page, "bakım nasıl yapılır");
    expect(JSON.parse((await istek).postData() ?? "{}")).toMatchObject({ partContext: "basinc_sensoru" });
    await expect(page.getByText("Kaynak: sayfa 12")).toBeVisible();

    await page.getByRole("button", { name: "Parça seçimini kaldır" }).click();
    await expect(page.getByTestId("sohbet-parca")).toHaveCount(0);
    // 3D tarafı da seçimi bırakır: vurgu, "seçili parça" ve teklif düğmesi kalkar.
    await expect(page.getByTestId("secili-parca")).toHaveText("");
    await expect(page.getByRole("button", { name: "Basınç sensörü" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Bu parça için teklif iste")).toHaveCount(0);
    await ctx.close();
  });

  test("boş soru gönderilmez", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    await page.goto("/p/pk-200");
    await expect(page.getByRole("button", { name: "Gönder" })).toBeDisabled();
    await ctx.close();
  });
});

test.describe("netleştirici soru (375px)", () => {
  test("seçenek düğmeleri gösterilir; seçilince geçmişle birlikte yeni soru olarak gider; taşma yok", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    const govdeler: { question: string; history?: { role: string; text: string }[] }[] = [];
    await page.route("**/api/chat", async (route) => {
      const govde = JSON.parse(route.request().postData() ?? "{}");
      govdeler.push(govde);
      if (!govde.history) {
        await route.fulfill({
          json: {
            answer: "Kılavuzda buna benzeyen birkaç bölüm var. Hangisi durumunuza en yakın?",
            followUp: "Kılavuzda buna benzeyen birkaç bölüm var. Hangisi durumunuza en yakın?",
            choices: ["Bant sıkışması", "Bant hizalama"],
            sources: [],
            risk: false,
            handoff: false,
          },
        });
      } else {
        await route.fulfill({
          json: { answer: "Kılavuzdan (sayfa 9): hizalama vidasını çevirin.", sources: [{ chunkId: "b", pageStart: 9, sectionTitle: "Bant hizalama" }], risk: false, handoff: false },
        });
      }
    });
    await page.goto("/p/pk-200");
    await sor(page, "bant");
    const secenekler = page.getByTestId("sohbet-secenekler");
    await expect(secenekler.getByRole("button")).toHaveCount(2);
    expect(await taşma(page)).toBeLessThanOrEqual(0);

    await secenekler.getByRole("button", { name: "Bant hizalama" }).click();
    await expect(page.getByText("Kaynak: sayfa 9")).toBeVisible();
    await expect(page.getByTestId("sohbet-secenekler")).toHaveCount(0);
    expect(govdeler[1].question).toBe("Bant hizalama");
    expect(govdeler[1].history?.map((h) => h.role)).toEqual(["user", "assistant"]);
    expect(govdeler[1].history?.[0].text).toBe("bant");
    expect(await taşma(page)).toBeLessThanOrEqual(0);
    await ctx.close();
  });
});

// Yavaş telefonda kullanıcı sayfa etkileşimli olmadan yazmaya başlarsa yazdığı silinmemeli, Gönder açılmalı.
// (Kontrollü giriş hidrasyonda değeri boş state'e eşitliyordu; yerel tam koşuda "selam" testi bu yüzden arada düşüyordu.)
test("sayfa etkileşimli olmadan yazılan soru kaybolmaz, gönderilebilir", async ({ browser }) => {
  const { ctx, page } = await trPage(browser);
  await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 20 });
  await page.goto("/p/pk-200", { waitUntil: "commit" });
  const girdi = page.getByLabel("Sorunuz");
  await girdi.waitFor({ state: "attached" });
  await girdi.fill("merhaba", { force: true });
  await expect(girdi).toHaveValue("merhaba", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Gönder" })).toBeEnabled({ timeout: 20_000 });
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByText(/servis asistanıyım/)).toBeVisible({ timeout: 20_000 });
  await expect(girdi).toHaveValue("");
  await ctx.close();
});
