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
    await page.clock.fastForward(95_000);
    await expect(page.getByText("Kılavuz taranıyor…")).toBeVisible(); // en uzun sunucu yolu (tam kılavuz ~85 sn) kesilmez
    await page.clock.fastForward(26_000);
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

  test("açılışta sayfa kaymaz; boşluksuz uzun soru taşmaz; aktarma özeti seçili parçanın adıyla, ham etiket yok (A, 2026-12-15)", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    await page.addInitScript(() => {
      (window as unknown as { enCokKayma: number }).enCokKayma = 0;
      addEventListener("scroll", () => {
        const w = window as unknown as { enCokKayma: number };
        w.enCokKayma = Math.max(w.enCokKayma, window.scrollY);
      });
    });
    await page.route("**/api/chat", (route) =>
      route.fulfill({
        json: {
          answer: "Bu sorunun cevabını kılavuzda bulamadım. Yanlış yönlendirmemek için tahmin yürütmüyorum; lütfen yetkili servise başvurun.",
          sources: [],
          risk: false,
          handoff: true,
          serviceSummary: "kod: E-12 · ilgili bölüm: Hata kodları",
        },
      }),
    );
    await page.goto("/p/pk-200");
    // Hidrasyon bitsin, efektler çalışsın; hiçbir etkileşim olmadan sayfa kaymamalı (boş sohbette scrollIntoView yok).
    await page.waitForFunction(() => {
      const el = document.querySelector("input");
      return !!el && Object.keys(el).some((k) => k.startsWith("__react"));
    });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 300)))));
    expect(await page.evaluate(() => (window as unknown as { enCokKayma: number }).enCokKayma)).toBe(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.getByRole("button", { name: "Basınç sensörü" }).click();
    const uzun = `E12${"x".repeat(300)}`;
    await sor(page, uzun);
    await expect(page.getByTestId("sohbet-ozet")).toHaveText("Servise iletilecek özet: parça: Basınç sensörü · kod: E-12 · ilgili bölüm: Hata kodları");
    await expect(page.getByTestId("sohbet-ozet")).not.toContainText("basinc_sensoru");
    const balon = page.getByText(uzun);
    const kutu = (await balon.boundingBox())!;
    expect(kutu.x + kutu.width).toBeLessThanOrEqual(375);
    expect(await taşma(page)).toBeLessThanOrEqual(0);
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

// Yapay zekânın sorduğu netleştirici soru (kararlar.md 2026-12-14): her seçenek kılavuzdaki bir parçaya dayanır, sayfası
// düğmede görünür; seçilince o parça sunucuya ipucu olarak gider. "Hiçbiri" kılavuz dışıdır, parça göndermez.
const SORU_CEVABI = {
  answer: "Doğru adımları verebilmem için bir şey sormam gerekiyor:\nİplik nerede kopuyor?",
  followUp: "İplik nerede kopuyor?",
  choices: ["İğne deliğinde kopuyor", "Masuradan çıkarken kopuyor", "Hiçbiri uymuyor, yetkili servis"],
  choiceSources: [
    { chunkId: "c40", pageStart: 40, sectionTitle: "Sorun giderme" },
    { chunkId: "c41", pageStart: 41, sectionTitle: "Sorun giderme (part 2)" },
    null,
  ],
  sources: [],
  risk: false,
  handoff: false,
};

// Adım adım kontrol: kılavuzun saydığı olası nedenler sırayla, her biri kendi sayfasıyla.
const KONTROL_CEVABI = {
  answer: "Makineyi kapatıp şunları sırayla kontrol edin:\n1. İğne doğru takılı mı?\n2. İplik yolu doğru mu?\n3. Masura gerginliği uygun mu?",
  sources: [
    { chunkId: "k1", pageStart: 40, sectionTitle: "Sorun giderme" },
    { chunkId: "k2", pageStart: 41, sectionTitle: "Sorun giderme (part 2)" },
  ],
  risk: false,
  handoff: false,
  checks: {
    intro: "Makineyi kapatıp şunları sırayla kontrol edin:",
    items: [
      { text: "İğnenin doğru takıldığını kontrol edin.", sources: [{ chunkId: "k1", pageStart: 40, sectionTitle: "Sorun giderme" }] },
      { text: "İplik yolunu kontrol edin.", sources: [{ chunkId: "k1", pageStart: 40, sectionTitle: "Sorun giderme" }] },
      { text: "Masura gerginliğini kontrol edin.", sources: [{ chunkId: "k2", pageStart: 41, sectionTitle: "Sorun giderme (part 2)" }] },
    ],
  },
};

test.describe("etkileşimli teşhis (375px)", () => {
  test("netleştirici soru: seçenekte kılavuz sayfası; seçilen seçeneğin parçası gider, 'Hiçbiri' parça göndermez", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    const govdeler: { question: string; choiceChunkId?: string }[] = [];
    await page.route("**/api/chat", async (route) => {
      const govde = JSON.parse(route.request().postData() ?? "{}");
      govdeler.push(govde);
      if (govde.question === "iplik kopuyor") await route.fulfill({ json: SORU_CEVABI });
      else
        await route.fulfill({
          json: { answer: "Kılavuzdan (sayfa 40): iğneyi değiştirin.", sources: [{ chunkId: "c40", pageStart: 40 }], risk: false, handoff: false },
        });
    });
    await page.goto("/p/pk-200");
    await sor(page, "iplik kopuyor");
    const secenekler = page.getByTestId("sohbet-secenekler");
    await expect(secenekler.getByRole("button")).toHaveCount(3);
    await expect(secenekler.getByRole("button").nth(0)).toContainText("s. 40");
    await expect(secenekler.getByRole("button").nth(1)).toContainText("s. 41");
    await expect(secenekler.getByRole("button").nth(2)).not.toContainText("s.");
    expect(await taşma(page)).toBeLessThanOrEqual(0);

    await secenekler.getByRole("button", { name: /İğne deliğinde kopuyor/ }).click();
    await expect(page.getByText("Kaynak: sayfa 40")).toBeVisible();
    expect(govdeler[1].question).toBe("İğne deliğinde kopuyor");
    expect(govdeler[1].choiceChunkId).toBe("c40");

    await sor(page, "iplik kopuyor");
    await page.getByTestId("sohbet-secenekler").getByRole("button", { name: /Hiçbiri/ }).click();
    await expect.poll(() => govdeler.length).toBe(4);
    expect(govdeler[3].question).toBe("Hiçbiri uymuyor, yetkili servis");
    expect(govdeler[3]).not.toHaveProperty("choiceChunkId");
    await ctx.close();
  });

  test("adım adım kontrol: maddeler tek tek açılır; hepsi denenince yetkili servis ve chat_escalation; taşma yok", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    await page.route("**/api/chat", (route) => route.fulfill({ json: KONTROL_CEVABI }));
    await page.goto("/p/pk-200");
    await sor(page, "iplik kopuyor");

    const kart = page.getByTestId("sohbet-kontroller");
    await expect(kart).toContainText("Makineyi kapatıp şunları sırayla kontrol edin:");
    const maddeler = kart.getByTestId("sohbet-kontrol");
    await expect(maddeler).toHaveCount(1);
    await expect(maddeler.nth(0)).toContainText("Kontrol 1/3");
    await expect(maddeler.nth(0)).toContainText("Kaynak: sayfa 40");
    // Sonraki maddeler ve cevabın genel kaynak listesi henüz görünmez (kullanıcı tek adıma odaklanır).
    await expect(page.getByText("Kaynak: sayfa 41")).toHaveCount(0);
    expect(await taşma(page)).toBeLessThanOrEqual(0);

    await kart.getByRole("button", { name: "Sorun sürüyor" }).click();
    await expect(maddeler).toHaveCount(2);
    await expect(maddeler.nth(0)).toContainText("denendi");
    await expect(maddeler.nth(1)).toContainText("Kontrol 2/3");
    await kart.getByRole("button", { name: "Sorun sürüyor" }).click();
    await expect(maddeler.nth(2)).toContainText("Kontrol 3/3");
    await expect(maddeler.nth(2)).toContainText("Kaynak: sayfa 41");

    const olay = page.waitForRequest((r) => r.url().endsWith("/api/track") && (r.postData() ?? "").includes('"chat_escalation"'));
    await kart.getByRole("button", { name: "Sorun sürüyor" }).click();
    await expect(page.getByTestId("sohbet-kontrol-sonuc")).toContainText("yetkili servise");
    await expect(kart.getByRole("button")).toHaveCount(0);
    await expect(maddeler).toHaveCount(3);
    await olay;
    expect(await taşma(page)).toBeLessThanOrEqual(0);
    await ctx.close();
  });

  test("adım adım kontrol, riskli cevap: uyarı şeridi kartın üstünde, düğmelerin üstünde hatırlatma; taşma yok", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    const uyari = "⚠ KILAVUZ UYARISI (sayfa 12): Makineyi kapatıp fişini çekin.";
    await page.route("**/api/chat", (route) =>
      route.fulfill({ json: { ...KONTROL_CEVABI, risk: true, warning: uyari, answer: `${uyari}\n\n${KONTROL_CEVABI.answer}` } }),
    );
    await page.goto("/p/pk-200");
    await sor(page, "iplik kopuyor");
    const kart = page.getByTestId("sohbet-kontroller");
    await expect(page.getByText("Makineyi kapatıp fişini çekin.")).toBeVisible();
    const hatirlatma = kart.getByTestId("sohbet-kontrol-uyari");
    await expect(hatirlatma).toContainText("Her adımdan önce yukarıdaki güvenlik uyarısını okuyun ve uyun");
    // Hatırlatma, son açılan kontrolle düğmeler arasında kalır (kullanıcı her adımda görür).
    await kart.getByRole("button", { name: "Sorun sürüyor" }).click();
    const kutu = async (l: ReturnType<typeof page.getByTestId>) => (await l.boundingBox())!.y;
    expect(await kutu(hatirlatma)).toBeGreaterThan(await kutu(kart.getByTestId("sohbet-kontrol").nth(1)));
    expect(await taşma(page)).toBeLessThanOrEqual(0);
    await ctx.close();
  });

  test("adım adım kontrol: 'Düzeldi' denince kalan maddeler açılmaz, servise yönlendirilmez", async ({ browser }) => {
    const { ctx, page } = await trPage(browser);
    await page.route("**/api/chat", (route) => route.fulfill({ json: KONTROL_CEVABI }));
    await page.goto("/p/pk-200");
    await sor(page, "iplik kopuyor");
    const kart = page.getByTestId("sohbet-kontroller");
    await kart.getByRole("button", { name: "Düzeldi" }).click();
    await expect(page.getByTestId("sohbet-kontrol-sonuc")).toContainText("sorun giderildi");
    await expect(kart.getByTestId("sohbet-kontrol")).toHaveCount(1);
    await expect(kart.getByRole("button")).toHaveCount(0);
    await expect(page.getByTestId("sohbet-servis")).toHaveCount(0);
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

for (const locale of ["tr-TR", "en-US", "de-DE"])
  test(`örnek soru metni kutuya sığar, hata kodu varsaymaz (${locale})`, async ({ browser }) => {
    const ctx = await browser.newContext({ locale, viewport: { width: 375, height: 812 } });
    const page = await ctx.newPage();
    await page.goto("/p/pk-200");
    const kutu = page.locator("section[aria-labelledby=assistant] input");
    // Akışlı sayfada bölüm önce gizli gelir; gizliyken genişlik 0 ölçülür.
    await expect(kutu).toBeVisible();
    const { metin, tasma } = await kutu.evaluate((e: HTMLInputElement) => {
      const s = getComputedStyle(e);
      const c = document.createElement("canvas").getContext("2d")!;
      c.font = s.font;
      const yer = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      return { metin: e.placeholder, tasma: c.measureText(e.placeholder).width - yer };
    });
    expect(metin).not.toMatch(/E-?\d/);
    expect(tasma).toBeLessThanOrEqual(-10); // telefonların yazı tipi genişliği farklı: pay bırak
    await ctx.close();
  });
