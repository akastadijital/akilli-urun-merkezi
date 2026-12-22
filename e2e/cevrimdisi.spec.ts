import { expect, test } from "@playwright/test";

// Sahip: A. Çevrimdışı kılavuz (hizmet çalışanı): ürün sayfası açılınca sayfa + kılavuz HTML'i + güvenlik föyü cihaza kaydedilir;
// bağlantı yokken uyarı çıkar, asistan uydurmaz. Üretim derlemesinde koşar (kayıt yalnızca üretimde).
// Not: Playwright'ın çevrimdışı kipi hizmet çalışanının kendi ağ isteğini her sürümde kesmeyebilir; bu yüzden önbelleğin
// İÇERİĞİ doğrudan denetlenir, ağ yokken dönüş mantığı src/lib/cevrimdisi/sw.test.ts'te birim olarak sınanır.

const TR = { viewport: { width: 375, height: 812 }, locale: "tr-TR", extraHTTPHeaders: { "accept-language": "tr-TR,tr;q=0.9" } };

test("hizmet çalışanı doğru başlıklarla sunulur", async ({ request }) => {
  const r = await request.get("/sw.js");
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toContain("javascript");
  expect(r.headers()["cache-control"]).toContain("no-store");
  expect(await r.text()).toContain("/api/chat"); // dokunulmaz listesinde adı geçer
});

test("ürün sayfası cihaza kaydedilir; çevrimdışıyken uyarı, açılan sayfa ve föy; asistan servise yönlendirir", async ({ browser }) => {
  const ctx = await browser.newContext(TR);
  const page = await ctx.newPage();
  await page.goto("/p/pk-200");
  await expect(page.getByTestId("cevrimdisi-hazir")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("cevrimdisi-uyari")).toHaveCount(0);

  // Önbellek içeriği: sayfa, her dilin HTML kılavuzu + föyü, derleme dosyaları. Yasak adresler yok.
  const ic = await page.evaluate(async () => {
    const adlar = await caches.keys();
    const oku = async (ad: string) => (await (await caches.open(ad)).keys()).map((r) => new URL(r.url).pathname + new URL(r.url).search);
    const sayfa = adlar.find((a) => a.startsWith("aum-sayfa-"));
    const varlik = adlar.find((a) => a.startsWith("aum-varlik-"));
    return { adlar, sayfa: sayfa ? await oku(sayfa) : [], varlik: varlik ? await oku(varlik) : [] };
  });
  expect(ic.sayfa).toContain("/p/pk-200");
  for (const dil of ["tr", "en", "de"]) {
    expect(ic.sayfa).toContain(`/api/export?slug=pk-200&locale=${dil}&format=html`);
    expect(ic.sayfa).toContain(`/api/export?slug=pk-200&locale=${dil}&format=guvenlik`);
  }
  expect(ic.varlik.length).toBeGreaterThan(0);
  expect(ic.varlik.every((u) => u.startsWith("/_next/static/"))).toBe(true);
  expect(ic.sayfa.some((u) => /\/admin|\/api\/chat|\/api\/track|format=pdf/.test(u))).toBe(false);

  // Çevrimdışı
  await ctx.setOffline(true);
  await expect(page.getByTestId("cevrimdisi-uyari")).toBeVisible();
  await expect(page.getByTestId("cevrimdisi-hazir")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  // Asistan: istek atmadan açıklar (uydurmaz), servise yönlendirir
  await page.getByRole("tab", { name: "AI Destek" }).click();
  await page.getByLabel("Sorunuz").fill("bant takıldı");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByText("asistan için internet gerekir")).toBeVisible();

  // Sayfa yeniden açılır (hizmet çalışanı kayıttan)
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Paketleme Makinesi");
  await expect(page.getByTestId("cevrimdisi-uyari")).toBeVisible();
  // Çubuk akışta yer kaplar: ürün adı ve revizyon (çubuğun "revizyon sayfanın üstünde" dediği yer) örtülmez.
  await page.evaluate(() => window.scrollTo(0, 0));
  const cubuk = (await page.getByTestId("cevrimdisi-uyari").boundingBox())!;
  for (const hedef of [page.getByRole("heading", { level: 1 }), page.getByText(/Rev\. /).first()]) {
    const k = (await hedef.boundingBox())!;
    expect(k.y, "çubuk başlığı örtüyor").toBeGreaterThanOrEqual(cubuk.y + cubuk.height);
  }

  // Güvenlik föyü sayfa olarak açılır; HTML kılavuz indirme olduğu için sayfadan istenir (ikisi de kayıttan gelir)
  const foy = await page.goto("/api/export?slug=pk-200&locale=tr&format=guvenlik");
  expect(foy?.status()).toBe(200);
  await expect(page.locator("body")).toContainText("Paketleme Makinesi");
  await page.goto("/p/pk-200");
  const kilavuz = await page.evaluate(async () => {
    const r = await fetch("/api/export?slug=pk-200&locale=tr&format=html");
    return { durum: r.status, metin: await r.text() };
  });
  expect(kilavuz.durum).toBe(200);
  expect(kilavuz.metin).toContain("Paketleme Makinesi");

  // Kaydedilmemiş adres: üç dilli çevrimdışı sayfası (503), uydurma içerik yok
  const yok = await page.goto("/p/hic-gorulmemis-urun");
  expect(yok?.status()).toBe(503);
  await expect(page.locator("body")).toContainText("You are offline");

  await ctx.setOffline(false);
  await ctx.close();
});

test("masaüstü panelinin (Electron) kullanıcı ajanında hizmet çalışanı kaydedilmez", async ({ browser }) => {
  const ctx = await browser.newContext({ ...TR, userAgent: "Mozilla/5.0 Electron/41.0.0 Chrome/140.0 Safari/537.36" });
  const page = await ctx.newPage();
  await page.goto("/p/pk-200");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(2500);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  await expect(page.getByTestId("cevrimdisi-hazir")).toHaveCount(0);
  await ctx.close();
});

test("cihaz ağda ama sunucuya ulaşılamıyor: kayıtlı sayfada uyarı çubuğu, asistan 'ulaşılamıyor' der", async ({ browser }) => {
  const ctx = await browser.newContext(TR);
  const page = await ctx.newPage();
  await page.goto("/p/pk-200");
  await expect(page.getByTestId("cevrimdisi-hazir")).toBeVisible({ timeout: 30_000 });
  // Sayfa artık hizmet çalışanının denetiminde; sunucu çalışırken yoklama başarılı, uyarı yok.
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect(page.getByTestId("cevrimdisi-hazir")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("cevrimdisi-uyari")).toHaveCount(0);

  // Sunucu "kapalı": yoklama ve asistan isteği ağ hatasıyla düşer, cihaz çevrimiçi kalır.
  await ctx.route("**/api/saglik", (r) => r.abort("connectionrefused"));
  await ctx.route("**/api/chat", (r) => r.abort("connectionrefused"));
  await page.reload();
  await expect(page.getByTestId("cevrimdisi-uyari")).toContainText("Sunucuya şu an ulaşılamıyor");
  expect(await page.evaluate(() => navigator.onLine)).toBe(true);

  await page.getByRole("tab", { name: "AI Destek" }).click();
  await page.getByLabel("Sorunuz").fill("bant takıldı");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByText("Sunucuya şu an ulaşılamıyor; biraz sonra tekrar deneyin")).toBeVisible();
  await ctx.close();
});
