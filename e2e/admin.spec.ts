import { expect, test } from "@playwright/test";

// Sahip: B. /admin huni paneli, telefon (375px). Kimlik: playwright.config.ts webServer.env (yalnızca test değeri).
// Supabase boş → panel örnek veriyle çalışır.
const KIMLIK = { username: "test-admin", password: "test-parola" };

test.describe("/admin (ölçüm hunisi)", () => {
  test("Talepler: açık olan önce, numara ve konu görünür", async ({ browser }) => {
    const ctx = await browser.newContext({ httpCredentials: KIMLIK });
    const page = await ctx.newPage();
    await page.goto("/admin/talepler");
    const satirlar = page.getByRole("region", { name: "Talep tablosu" }).locator("tbody tr");
    await expect(satirlar.first()).toContainText("T-ORNEK2");
    await expect(satirlar.first()).toContainText("E-12");
    await expect(satirlar.first().getByRole("button", { name: "Kapat" })).toBeVisible();
    await expect(satirlar.nth(1).getByRole("button", { name: "Yeniden aç" })).toBeVisible();
    await page.getByRole("link", { name: "Yedek parça" }).click();
    await expect(satirlar).toHaveCount(1);
    await expect(satirlar.first()).toContainText("T-ORNEK3");
    await page.getByRole("link", { name: "Süzgeci kaldır" }).click();
    await expect(satirlar).toHaveCount(2);
    // Onay kutusu işaretlenmeden toplu kapatma gönderilmez.
    await page.getByText("Toplu kapat", { exact: true }).click();
    await page.getByRole("button", { name: "Hepsini kapat" }).click();
    await expect(page.getByRole("checkbox")).toHaveJSProperty("validity.valueMissing", true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("kimliksiz ve yanlış kimlikle 401 + Basic Auth isteği", async ({ request }) => {
    const yok = await request.get("/admin");
    expect(yok.status()).toBe(401);
    expect(yok.headers()["www-authenticate"]).toMatch(/^Basic /);

    const yanlis = await request.get("/admin", {
      headers: { authorization: `Basic ${Buffer.from("test-admin:yanlis").toString("base64")}` },
    });
    expect(yanlis.status()).toBe(401);
  });

  test("doğru kimlikle huni, KPI ve tablo görünür; aralık seçilir; yatay kaydırma yok", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
    const page = await ctx.newPage();
    const yanit = await page.goto("/admin");
    expect(yanit?.status()).toBe(200);
    expect(yanit?.headers()["x-robots-tag"]).toContain("noindex");

    await expect(page.getByRole("heading", { level: 1, name: "Ölçüm", exact: true })).toBeVisible();
    await expect(page.getByText("Örnek veri")).toBeVisible();
    await expect(page.getByRole("link", { name: "Son 30 gün" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Huni: QR açılışından teklife" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "Paketleme Makinesi (PK-200)" })).toBeVisible();
    // Yapay zekâ maliyeti (A): örnek veride Haiku 5.5 satırı ve dolar tahmini.
    await expect(page.getByRole("heading", { name: "Yapay zekâ maliyeti" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "claude:claude-haiku-5-5" })).toBeVisible();
    await expect(page.getByText("Tahmini toplam (örnek)")).toBeVisible();

    await page.getByRole("link", { name: "Son 7 gün" }).click();
    await expect(page).toHaveURL(/\/admin\?gun=7$/);
    await expect(page.getByRole("link", { name: "Son 7 gün" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("img", { name: /açılış$/ })).toHaveCount(7);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await ctx.close();
  });
});

test("/admin/uyum: ürün başına 2023/1230 maddeleri, 375px'te taşmaz", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  const yanit = await page.goto("/admin/uyum");
  expect(yanit?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Uyum (2023/1230)" })).toBeVisible();
  const urun = page.getByTestId("uyum-urun").first();
  await expect(urun).toContainText("PK-200");
  await expect(urun.getByText("Basılı kopya talep yolu")).toBeVisible();
  await expect(urun.getByText("Temel güvenlik bilgisi baskıya hazır (güvenlik föyü)")).toBeVisible();
  await expect(urun.getByText("AB uygunluk beyanı erişilebilir")).toBeVisible();
  await expect(page.getByRole("link", { name: "Uyum", exact: true })).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await ctx.close();
});

test("/admin/uyum/dosya: ürün uyum dosyası, 375px'te taşmaz, A4'e sığar, imza alanı var", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  await page.goto("/admin/uyum");
  await page.getByTestId("uyum-dosyasi-link").first().click();
  await expect(page).toHaveURL(/\/admin\/uyum\/dosya\?urun=pk-200$/);
  const dosya = page.getByTestId("uyum-dosyasi");
  await expect(dosya).toContainText("PK-200");
  await expect(dosya).toContainText("Madde madde durum");
  await expect(dosya.getByText("Üretici adına inceleyen")).toBeVisible();
  await expect(dosya.getByTestId("dosya-genel")).not.toBeEmpty();
  await expect(dosya).toContainText("hukuki görüş değildir");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // Yazdırma: A4 (794x1123 CSS px), tek sayfaya sığmalı.
  await page.emulateMedia({ media: "print" });
  await page.setViewportSize({ width: 794, height: 1123 });
  const yukseklik = await dosya.evaluate((e) => e.getBoundingClientRect().height);
  expect(yukseklik).toBeLessThanOrEqual(1100);
  await ctx.close();
});

test("/admin/uyum/karne: PDF yüklenir, eksikler listelenir, elle karar rapora geçer; 375px'te taşmaz", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  await page.goto("/admin/uyum");
  await page.getByTestId("karne-link").click();
  await expect(page).toHaveURL(/\/admin\/uyum\/karne$/);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Kılavuz (PDF)").setInputFiles("testverisi/gida-avantco-177mg/kilavuz.pdf");
  await page.getByLabel("Etiketteki model").fill("XYZ-9");
  await page.getByRole("button", { name: "Karneyi çıkar" }).click();
  const karne = page.getByTestId("karne");
  await expect(karne).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("karne-model")).toHaveAttribute("data-durum", "yok");
  await expect(page.getByTestId("karne-guvenli-bakim")).toContainText("Sayfa 3");
  await expect(karne).toContainText("hukuki görüş ya da uygunluk belgesi değildir");
  const ozet = await page.getByTestId("karne-ozet").textContent();
  await page.getByLabel("Gürültü değerleri: karar").selectOption("bulundu");
  await page.getByLabel("Gürültü değerleri: not").fill("Etikette yazıyor");
  await expect(page.getByTestId("karne-ozet")).not.toHaveText(ozet!);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.emulateMedia({ media: "print" });
  await expect(karne.getByText("Not: Etikette yazıyor")).toBeVisible();
  await expect(page.getByTestId("karne-formu")).toBeHidden();
  await ctx.close();
});

test("/admin/uyum/dosya: geçersiz ya da olmayan ürün güvenli cevap verir", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  for (const q of ["", "?urun=../../etc", "?urun=yok-boyle", "?urun=%3Cscript%3E"]) {
    const y = await page.goto(`/admin/uyum/dosya${q}`);
    expect(y?.status(), q).toBe(200);
    await expect(page.getByTestId("uyum-dosyasi")).toHaveCount(0);
    await expect(page.locator("body")).toContainText(/Ürün seçilmedi|Ürün bulunamadı/);
  }
  await ctx.close();
});

test("/admin/firmalar/<firma>/3d/<ürün>: önizleme, parçalar ve yükleme formu; 375px'te taşmaz; anahtarsız kayıt reddedilir", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  // Veri tasarrufu açık olsa da panel önizlemesi modeli hemen yükler (dokununca yükleme yalnızca ürün sayfasında).
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "3g" }, configurable: true });
  });
  const page = await ctx.newPage();
  const olaylar: string[] = [];
  await page.route("**/api/track", (r) => (olaylar.push(r.request().postData() ?? ""), r.fulfill({ status: 204 })));
  const yanit = await page.goto("/admin/firmalar/ornek-makine/3d/pk-200");
  expect(yanit?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "3D model · Paketleme Makinesi" })).toBeVisible();
  await page.waitForFunction(() => (document.querySelector("model-viewer") as unknown as { loaded?: boolean } | null)?.loaded === true, null, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Parçalar (5)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Denetle ve taslağa al" })).toBeVisible();
  await page.getByLabel("Yeni model yükle (onaylanınca eskisinin yerine geçer)").setInputFiles("public/3d/ornek-pk-200.glb");
  await page.getByRole("button", { name: "Denetle ve taslağa al" }).click();
  await expect(page.getByTestId("3d-yukleme-sonucu")).toContainText("Sunucu anahtarı yok");
  // Parça no ve stok formu: açılır, taşmaz, anahtarsız kayıt açıkça reddedilir.
  const parca = page.getByTestId("parca-basinc_sensoru");
  await parca.locator("summary").first().click();
  await expect(parca.getByLabel("Parça numarası")).toHaveValue("200-PS-01");
  await parca.getByText("Diğer dillerde adı").click();
  await parca.getByLabel("Arapça").fill("مستشعر الضغط");
  await parca.getByRole("button", { name: "Kaydet" }).click();
  await expect(parca.getByRole("status")).toContainText("Sunucu anahtarı yok");
  // Üretici onayı: ölçü ve üç görünüm modelden gelir; ölçü kutusu ve kanıt zorunlu.
  await expect(page.getByTestId("3d-onay-durumu")).toContainText("Onay kaydı yok");
  const onay = page.getByTestId("3d-onay-formu");
  await expect(onay.getByTestId("3d-onay-olcu")).toHaveText(/En × Boy × Yükseklik: \d,\d\d m × \d,\d\d m × \d,\d\d m/, { timeout: 20_000 });
  for (const ad of ["Ön", "Yan", "Üst"]) await expect(onay.getByRole("figure", { name: ad })).toBeVisible();
  const kutu = onay.getByLabel("Ölçü ve yön gerçek makineyle karşılaştırıldı");
  expect(await kutu.evaluate((e: HTMLInputElement) => e.checkValidity())).toBe(false);
  await kutu.check();
  await onay.getByLabel("Onaylayan (üretici adına)").fill("Ayşe Kaya");
  await onay.getByLabel("Unvanı").fill("Müdür");
  await onay.getByLabel("Onay nasıl verildi").selectOption("E-posta");
  await onay.getByLabel("Onay tarihi").fill("2026-12-30");
  await onay.getByLabel("Kanıt", { exact: true }).fill("Ayşe'nin e-postası, firma klasöründe");
  await onay.getByRole("button", { name: "Onayı kaydet ve yayınla" }).click();
  await expect(onay.locator("form").getByRole("status")).toContainText("Sunucu anahtarı yok");
  // Panel önizlemesi ölçüm olayı göndermez.
  expect(olaylar).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // Firma sayfasından bağlantı.
  await page.goto("/admin/firmalar/ornek-makine");
  await ctx.close();
});

test("/admin/firmalar/<firma>/3d/<ürün>: örnek katalogda olmayan ürün ve başka firmanın ürünü form göstermez", async ({ browser }) => {
  // Anahtarsız ortamda yalnızca örnek ürün açılır; kalanı (firma sayfası gibi) "Sunucu anahtarı yok" der.
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  for (const yol of ["/admin/firmalar/ornek-makine/3d/yok-urun", "/admin/firmalar/baska-firma/3d/pk-200"]) {
    await page.goto(yol);
    await expect(page.locator("main"), yol).toContainText("Sunucu anahtarı yok");
    await expect(page.getByRole("button", { name: "Denetle ve taslağa al" })).toHaveCount(0);
  }
  await ctx.close();
});

test("/admin/firmalar/<firma>/ceviri/<ürün>: diller, kontrol bekleyen bölüm; 375px'te taşmaz; anahtarsız kayıt reddedilir", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  await page.goto("/admin/firmalar/ornek-makine/ceviri/pk-200");
  await expect(page.getByRole("heading", { level: 1, name: "Kılavuz çevirisi · Paketleme Makinesi" })).toBeVisible();
  // Örnek üründe tr/en/de özgün kılavuz: yalnızca kalan dört dil çevrilir.
  await expect(page.getByRole("link", { name: /Almanca.*başlanmadı/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Arapça.*başlanmadı/ })).toBeVisible();
  await page.getByRole("link", { name: /Fransızca/ }).click();
  await expect(page).toHaveURL(/kaynak=tr&dil=fr$/);
  await expect(page.getByRole("heading", { name: "Kontrol bekleyen bölümler (1)" })).toBeVisible();
  await expect(page.getByText("Kaynakta olmayan sayı: 60")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kaydet ve kabul et" })).toBeVisible();
  // Terim listesi: karşılık değişmeden kaydedilemez, anahtarsız kayıt reddedilir.
  await page.getByText("Listeyi aç").click();
  const terim = page.getByLabel("Basınç sensörü");
  await expect(terim).toHaveValue("Capteur de pression");
  await expect(page.getByRole("button", { name: "Terimleri kaydet" })).toBeDisabled();
  await terim.fill("Sonde de pression");
  await page.getByRole("button", { name: "Terimleri kaydet" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Sunucu anahtarı yok");
  // Bitmemiş çeviriden PDF ve onay adımı açılmaz.
  await expect(page.getByRole("heading", { name: "PDF ve üretici onayı" })).toHaveCount(0);
  expect((await page.request.get("/admin/firmalar/ornek-makine/ceviri/pk-200/baski?kaynak=tr&dil=fr")).status()).toBe(409);
  await page.getByRole("button", { name: "Kontrol bekleyenleri yeniden çevir" }).click();
  await expect(page.locator("main").getByRole("alert").first()).toContainText("Sunucu anahtarı yok");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // Kimliksiz istek baskı sayfasını göremez.
  const yok = await browser.newContext();
  expect((await yok.request.get("/admin/firmalar/ornek-makine/ceviri/pk-200/baski?kaynak=tr&dil=fr")).status()).toBe(401);
  await yok.close();
  await ctx.close();
});

test("/admin/firmalar/<firma>/seri/<ürün>: güncel revizyonu almayan makine, arama, CSV; 375px'te taşmaz; anahtarsız kayıt reddedilir", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  await page.goto("/admin/firmalar/ornek-makine/seri/pk-200");
  await expect(page.getByRole("heading", { level: 1, name: "Seri numaraları · Paketleme Makinesi" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Güncel revizyonu almayan makineler (1)" })).toBeVisible();
  // "İletildi" listesi o makineyle dolu gelir.
  await page.getByTestId("eksik-revizyon").getByText("iletildi olarak kaydet").click();
  await expect(page.getByTestId("eksik-revizyon").getByLabel("Seri numaraları")).toHaveValue("PK200-0041\tÖrnek Gıda GmbH");
  // Anahtarsız kayıt açıkça reddedilir, yazılan liste silinmez.
  const seriler = page.getByLabel("Seri numaraları").first();
  await seriler.fill("PK200-0050\nPK200-0051");
  await page.getByRole("button", { name: "Kaydet", exact: true }).first().click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Sunucu anahtarı yok");
  await expect(seriler).toHaveValue("PK200-0050\nPK200-0051");
  await page.getByLabel("Seri no ya da müşteri ara").fill("gıda");
  await expect(page.getByTestId("makineler").getByText("PK200-0041").first()).toBeVisible();
  await expect(page.getByTestId("makineler").getByText("PK200-0042")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const csv = await page.request.get("/admin/firmalar/ornek-makine/seri/pk-200/csv");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain('"PK200-0041";"Örnek Gıda GmbH"');
  const yok = await browser.newContext();
  expect((await yok.request.get("/admin/firmalar/ornek-makine/seri/pk-200/csv")).status()).toBe(401);
  await yok.close();
  await ctx.close();
});

test("müşteri alan adı: kök firma listesini, /p kendi ürününü açar; panel görünmez; denetim adresi firmayı söyler", async ({ request }) => {
  const al = (yol: string, host = "qr.ornek-makine.example") => request.get(yol, { headers: { host }, maxRedirects: 0 });
  const kok = await al("/");
  expect(kok.status()).toBe(200);
  const liste = await kok.text();
  expect(liste).toContain("Örnek Makine A.Ş.");
  expect(liste).toContain("/p/pk-200");
  expect(await (await al("/p/pk-200")).text()).toContain("PK-200");
  expect((await al("/admin")).status()).toBe(404);
  expect(await (await al("/api/alan-adi")).json()).toEqual({ firma: "ornek-makine" });
  expect((await al("/api/alan-adi", "baska.example")).status()).toBe(404);
});

test("teslim paketi: kimliksiz 401, sunucu anahtarı yokken 503", async ({ request, browser }) => {
  expect((await request.get("/admin/firmalar/ornek-makine/teslim")).status()).toBe(401);
  const ctx = await browser.newContext({ httpCredentials: KIMLIK });
  expect((await ctx.request.get("/admin/firmalar/ornek-makine/teslim")).status()).toBe(503);
  await ctx.close();
});

test("/admin/goster: ürün seçilir, köprü açılınca QR çıkar, 375px'te taşmaz", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, httpCredentials: KIMLIK });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    let acik: { kok: string; bitis: number } | null = null;
    (window as unknown as { masaustu: unknown }).masaustu = {
      goster: async (ne: string) => (ne === "ac" ? (acik = { kok: "http://192.168.1.20:5000/g/abc", bitis: Date.now() + 7_200_000 }) : ne === "kapat" ? (acik = null) : acik),
    };
  });
  await page.goto("/admin/goster");
  await expect(page.getByLabel("Gösterilecek ürün")).toContainText("Örnek Makine");
  await page.getByRole("button", { name: "Gösterimi başlat" }).click();
  await expect(page.getByRole("img", { name: /QR/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Gösterimi kapat" }).click();
  await expect(page.getByRole("img", { name: /QR/ })).toHaveCount(0);
  await ctx.close();
});
