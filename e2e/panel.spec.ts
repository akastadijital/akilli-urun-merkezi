import { expect, test } from "@playwright/test";

// Sahip: B. Masaüstü panelinin ortak düzeni (üst çubuk + gezinme) ve Gelişim ekranı, telefon (375px).
// GitHub belirteci yok (playwright.config.ts GITHUB_TOKEN ""), Supabase boş: bölümler kendi "yok" nedenini gösterir.
test.use({ httpCredentials: { username: "test-admin", password: "test-parola" } });

test.describe("/admin/gelisim (panel düzeni ve Gelişim)", () => {
  test("kimliksiz 401", async ({ baseURL }) => {
    const res = await fetch(`${baseURL}/admin/gelisim`, { redirect: "manual" });
    expect(res.status).toBe(401);
  });

  test("ortam etiketi, gezinme sırası, GitHub nedeni; yatay kaydırma yok", async ({ page }) => {
    const yanit = await page.goto("/admin/gelisim");
    expect(yanit?.status()).toBe(200);

    await expect(page.getByTestId("ortam-etiketi")).toHaveText("GELİŞTİRME");
    await expect(page.getByRole("heading", { level: 1, name: "Gelişim" })).toBeVisible();

    const gezinme = page.getByRole("navigation", { name: "Panel" });
    await expect(gezinme.getByRole("link")).toHaveText(["İşler", "Firmalar", "Talepler", "Gelen kutusu", "Taş showroom", "Telefonda göster", "Uyum", "Raporlar", "Ölçüm", "İlgi", "Değişiklikler", "Veri", "Gelişim"]);
    await expect(gezinme.getByRole("link", { name: "Gelişim" })).toHaveAttribute("aria-current", "page");
    await expect(gezinme.getByRole("link", { name: "Ölçüm" })).not.toHaveAttribute("aria-current", "page");

    await expect(page.getByRole("region", { name: "Bu sürümde" }).getByText("GitHub belirteci yok")).toBeVisible();
    await expect(page.getByRole("region", { name: "Açık işler" }).getByText("GitHub belirteci yok")).toBeVisible();
    await expect(page.getByRole("region", { name: "Sayılar" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Veritabanı" })).toBeVisible();

    const genislik = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(genislik).toBeLessThanOrEqual(375);
  });

  test("gezinmeden Ölçüm'e geçilir; ortak düzen orada da var", async ({ page }) => {
    await page.goto("/admin/gelisim");
    await page.getByRole("navigation", { name: "Panel" }).getByRole("link", { name: "Ölçüm" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1, name: "Ölçüm" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Panel" }).getByRole("link", { name: "Ölçüm" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

// Salt okunur ekranlar: anahtarsız ortamda "Sunucu anahtarı yok", 375px'te taşma yok.
for (const [yol, baslik, gezinmeAdi] of [
  ["/admin/gelen-kutusu", "Gelen kutusu", "Gelen kutusu"],
  ["/admin/firmalar", "Firmalar", "Firmalar"],
  ["/admin/veri", "Veri", "Veri"],
  ["/admin/tas", "Taş showroom", "Taş showroom"],
  ["/admin/degisiklikler", "Değişiklikler", "Değişiklikler"],
] as const) {
  test(`${yol}: anahtar yok mesajı, gezinme işareti, taşma yok`, async ({ page }) => {
    const yanit = await page.goto(yol);
    expect(yanit?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: baslik })).toBeVisible();
    await expect(page.getByText("Sunucu anahtarı yok")).toBeVisible();
    const gezinme = page.getByRole("navigation", { name: "Panel" });
    await expect(gezinme.getByRole("link", { name: gezinmeAdi })).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
}

test("/admin/isler: sıra bizde ve üreticide ayrı; düğme işin adımını açar; taşma yok", async ({ page }) => {
  await page.goto("/admin/isler");
  const bizde = page.getByRole("region", { name: /Sıra bizde/ });
  await expect(bizde.getByTestId("is").first()).toContainText("Üretici değişiklik istedi");
  await expect(bizde.getByTestId("is").first()).toContainText("Sayfa 12'deki basınç değeri 6 bar olmalı");
  await expect(bizde.getByRole("link", { name: /Notu gör/ })).toHaveAttribute("href", "/admin/kurulum/ornek-dolum?urun=dl-100&adim=7");
  await expect(page.getByRole("region", { name: /Üreticiden bekliyoruz/ }).getByTestId("is")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await bizde.getByRole("link", { name: /Teslim et/ }).click();
  await expect(page.getByRole("region", { name: "Teslim" })).toBeInViewport();
});

test("Ctrl+K firmayı Türkçe harfe bakmadan bulur, Enter açar; Esc kapatır", async ({ page }) => {
  await page.goto("/admin/isler");
  await expect(page.getByTestId("is").first()).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("ornek makine a");
  await expect(page.getByRole("option").first()).toContainText("Örnek Makine A.Ş.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/firmalar\/ornek-makine$/);
  await page.getByRole("button", { name: /^Ara/ }).click();
  await expect(page.getByRole("dialog", { name: "Ara" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Ara" })).toBeHidden();
});

test("/admin/firmalar/ornek-dolum: kurulumdaki firma da iş dosyasıyla açılır", async ({ page }) => {
  await page.goto("/admin/firmalar/ornek-dolum");
  await expect(page.getByRole("heading", { level: 1, name: "Örnek Dolum Ltd." })).toBeVisible();
  await expect(page.getByTestId("urun")).toHaveCount(3);
  await expect(page.getByRole("button", { name: /teslim et/i })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("/admin/firmalar/ornek-makine: ürün, teslim listesi, kapalı ayarlar; paket hazırlanamazsa kayıt denenmez; taşma yok", async ({ page }) => {
  const yanit = await page.goto("/admin/firmalar/ornek-makine");
  expect(yanit?.status()).toBe(200);
  await expect(page.getByTestId("urun")).toContainText("PK-200");
  await expect(page.getByRole("list", { name: "Teslim listesi" }).getByRole("listitem")).toHaveCount(7);
  await page.getByRole("button", { name: "Eksiklerle teslim et" }).click();
  await expect(page.getByText("Sunucu anahtarı yok; paket hazırlanamaz.")).toBeVisible();
  await page.getByRole("button", { name: "Yeni kılavuz sürümü" }).click();
  await expect(page.getByText("Sunucu anahtarı yok; kayıt yapılamaz.")).toBeVisible();
  await expect(page.getByTestId("iletisim-formu")).toBeHidden();
  await page.getByRole("link", { name: "Alan adını gir" }).click();
  await expect(page.getByTestId("iletisim-formu")).toBeVisible();
  const gezinme = page.getByRole("navigation", { name: "Panel" });
  await expect(gezinme.getByRole("link", { name: "Firmalar" })).toHaveAttribute("aria-current", "page");
  await expect(gezinme.getByRole("link", { name: "Ölçüm" })).not.toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

// Firma kur sihirbazı (anahtarsız): giriş bağlantısı, adım çubuğu, kayıt yapılamaz mesajı, taşma yok.
test("/admin/firmalar: Yeni firma bağlantısı sihirbazı açar", async ({ page }) => {
  await page.goto("/admin/firmalar");
  const yeni = page.getByRole("link", { name: "Yeni firma" });
  await expect(yeni).toHaveAttribute("href", "/admin/kurulum/yeni");
  await yeni.click();
  await expect(page).toHaveURL(/\/admin\/kurulum\/yeni$/);
  await expect(page.getByRole("heading", { level: 1, name: "Yeni firma" })).toBeVisible();
});

test("/admin/kurulum/yeni: 8 adım, anahtar yok mesajı, Firmalar işaretli, taşma yok", async ({ page }) => {
  const yanit = await page.goto("/admin/kurulum/yeni");
  expect(yanit?.status()).toBe(200);
  const adimlar = page.getByRole("navigation", { name: "Kurulum adımları" }).getByRole("listitem");
  await expect(adimlar).toHaveText(["1Firma", "2Ürünler", "3Kılavuz", "4İşleme", "5Kontrol", "6Önizleme", "7Onay", "8QR"]);
  await expect(adimlar.first()).toHaveAttribute("aria-current", "step");
  await expect(page.getByText("Sunucu anahtarı yok")).toBeVisible();
  await expect(page.getByLabel("Firma unvanı")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kaydet ve devam" })).toBeDisabled();
  const gezinme = page.getByRole("navigation", { name: "Panel" });
  await expect(gezinme.getByRole("link", { name: "Firmalar" })).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("/admin/kurulum/yeni: unvan yazılınca kalıcı adres önerilir", async ({ page }) => {
  await page.goto("/admin/kurulum/yeni");
  await page.getByLabel("Firma unvanı").fill("Örnek Çelik Makine San. ve Tic. A.Ş.");
  await expect(page.getByLabel("Kalıcı adres")).toHaveValue("ornek-celik-makine");
});

test("/admin/kurulum/<firma> anahtarsız: neden gösterilir", async ({ page }) => {
  const yanit = await page.goto("/admin/kurulum/ornek-makine");
  expect(yanit?.status()).toBe(200);
  await expect(page.getByText("Sunucu anahtarı yok")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("/admin/kurulum/<firma> 8. adım (QR) anahtarsız: neden gösterilir, taşma yok", async ({ page }) => {
  const yanit = await page.goto("/admin/kurulum/ornek-makine?urun=pk-200&adim=8");
  expect(yanit?.status()).toBe(200);
  await expect(page.getByText("Sunucu anahtarı yok")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("QR rotası anahtarsız da PNG döner (indirme); geçersiz adres 400; kimliksiz 401", async ({ request, baseURL }) => {
  const r = await request.get("/admin/kurulum/ornek-makine/qr/pk-200");
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toBe("image/png");
  expect(r.headers()["content-disposition"]).toBe('attachment; filename="pk-200-qr.png"');
  expect((await r.body()).subarray(1, 4).toString("ascii")).toBe("PNG");
  expect((await request.get("/admin/kurulum/ornek-makine/qr/PK_200")).status()).toBe(400);
  const kimliksiz = await fetch(`${baseURL}/admin/kurulum/ornek-makine/qr/pk-200`, { redirect: "manual" });
  expect(kimliksiz.status).toBe(401);
});

test("sihirbaz sunucu eylemi POST'u da Basic Auth'tan geçer (kimliksiz 401)", async ({ baseURL }) => {
  const res = await fetch(`${baseURL}/admin/kurulum/yeni`, {
    method: "POST",
    headers: { "Next-Action": "x", "Content-Type": "multipart/form-data; boundary=b" },
    body: "--b--\r\n",
    redirect: "manual",
  });
  expect(res.status).toBe(401);
});
