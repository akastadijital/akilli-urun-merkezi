import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Sahip: A. Doğal taş showroom'u, telefon (375px), tr/en/ar.
const DILLER = ["tr", "en", "ar"] as const;
const PLAKA = "/tas/ornek-tas/al-1187";
const TEKLIF = "/tas/ornek-tas/teklif?plaka=al-1187&dizilim=ikili&fire=20&m2=45.5";

async function saglam(page: Page, ad: string) {
  const tasma = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(tasma, `${ad}: yatay taşma`).toBeLessThanOrEqual(0);
  // İstemci geçişinde başlık gövdeden sonra yazılır; tarama o arada koşmasın. Hiç gelmezse burada düşer.
  await expect(page, `${ad}: sayfa başlığı`).toHaveTitle(/\S/);
  const sonuc = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(sonuc.violations.map((v) => `${ad}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")}`)).toEqual([]);
  const kucuk = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".tas a, .tas button, .tas input:not([type=radio])")]
      .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5)
      .map((e) => e.outerHTML.slice(0, 90)),
  );
  expect(kucuk, `${ad}: 44 px altı dokunma hedefi`).toEqual([]);
}

for (const dil of DILLER) {
  test(`${dil}: stok, plaka ve özet sayfaları taşmaz, erişilebilir, doğru yönde`, async ({ page }) => {
    // Açılış canlandırması ortasında renk karşıtlığı ölçülmesin.
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const yol of ["/tas/ornek-tas", PLAKA, TEKLIF]) {
      await page.goto(`${yol}${yol.includes("?") ? "&" : "?"}dil=${dil}`);
      const kok = page.locator(".tas > div, .tas main > div").first();
      await expect(kok).toHaveAttribute("dir", dil === "ar" ? "rtl" : "ltr");
      await expect(kok).toHaveAttribute("lang", dil);
      await saglam(page, `${dil} ${yol}`);
    }
  });
}

test("alıcı akışı: stok → plaka → kelebek → lobi → hesap → teklif özeti", async ({ page }) => {
  await page.goto("/tas/ornek-tas?dil=en");
  await expect(page.getByTestId("tas-stok").getByRole("listitem")).toHaveCount(8);
  await page.getByRole("link", { name: "Onyx", exact: true }).click();
  await expect(page.getByTestId("tas-stok").getByRole("listitem")).toHaveCount(1);
  await page.getByRole("link", { name: "All", exact: true }).click();
  await page.getByRole("link", { name: /Golden River/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Golden River");
  await expect(page.getByTestId("tas-ornek").filter({ visible: true })).toBeVisible();

  await page.getByRole("radio", { name: "Bookmatch" }).check();
  await page.getByRole("radio", { name: "Hotel lobby" }).check();
  const tuval = page.getByTestId("tas-mekan");
  await expect(tuval).toHaveAttribute("data-hazir", "lobi|al-1187|ikili");
  await expect(tuval).toHaveAccessibleName("Hotel lobby view: Golden River, Bookmatch");

  // 45,5 m² + %20 = 54,6 m²; plaka 5,7 m² → 10 (çift). 57 m² × 215 = 12.255
  await page.getByLabel("Area to cover (m²)").fill("45,5");
  await expect(page.getByTestId("tas-plaka-sayisi")).toHaveText("10");
  await expect(page.getByTestId("tas-sonuc")).toContainText("12,255.00 EUR");
  await expect(page.getByTestId("tas-eksik")).toHaveCount(0);

  const wa = await page.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href");
  const metin = new URL(wa!).searchParams.get("text")!;
  expect(new URL(wa!).pathname).toBe("/");
  for (const x of ["Golden River", "AL-1187", "Bookmatch", "45.5 m²", "Slabs: 10", "12,255.00 EUR"]) expect(metin).toContain(x);

  await page.getByRole("link", { name: "Open quote summary (print / PDF)" }).click();
  await expect(page.getByTestId("tas-tutar")).toHaveText("12,255.00 EUR");
  const kod = await page.getByTestId("tas-kod").innerText();
  expect(metin).toContain(kod);
  await expect(page).toHaveTitle(new RegExp(kod));

  // Mesajdaki bağlantı ihracatçıda aynı özeti açar; hesap düzeltmeye dönünce dolu gelir.
  await page.goto(metin.split("\n").at(-1)!);
  await expect(page.getByTestId("tas-kod")).toHaveText(kod);
  await page.getByRole("link", { name: "Change quantities" }).click();
  await expect(page.getByTestId("tas-plaka-sayisi")).toHaveText("10");
  await expect(page.getByLabel("Area to cover (m²)")).toHaveValue("45.5");
});

test("en × boy: satır ekleme, tek plakadan çıkmayan parça, stok eksiği; dil değişince ölçüler kalır", async ({ page }) => {
  await page.goto(`${PLAKA}?dil=tr`);
  await page.getByRole("radio", { name: "En × boy" }).check();
  await page.getByLabel("En (cm)").fill("900");
  await page.getByLabel("Boy (cm)").fill("٦٠٠");
  await expect(page.getByTestId("tas-sonuc")).toContainText("1. ölçü tek plakadan çıkmaz");
  await page.getByRole("button", { name: "Ölçü ekle" }).click();
  await expect(page.getByTestId("tas-sonuc")).toContainText("Ölçüler sıfırdan büyük");
  await expect(page.getByTestId("tas-teklif")).toHaveCount(0);
  await page.getByLabel("En (cm)").nth(1).fill("280");
  await page.getByLabel("Boy (cm)").nth(1).fill("110");
  await page.getByLabel("Adet").nth(1).fill("6");
  await expect(page.getByTestId("tas-eksik")).toContainText("stokta 12 plaka var");
  const sayi = await page.getByTestId("tas-plaka-sayisi").innerText();
  await page.getByRole("link", { name: "العربية" }).click();
  await expect(page.locator(".tas main > div")).toHaveAttribute("dir", "rtl");
  await expect(page.getByTestId("tas-plaka-sayisi")).toHaveText(sayi);
  await saglam(page, "ar en × boy");
});

test("iki ayrı parça gerçekten yerleştirilir; belirsiz sayı reddedilip açıklanır", async ({ page }) => {
  // 300 × 190 plaka: tam enli şerit kesilince kalan 130 cm'e 190'lık parça sığmaz.
  await page.goto(`${PLAKA}?dil=tr`);
  await page.getByRole("radio", { name: "En × boy" }).check();
  await page.getByLabel("En (cm)").fill("300");
  await page.getByLabel("Boy (cm)").fill("60");
  await page.getByRole("button", { name: "Ölçü ekle" }).click();
  await page.getByLabel("En (cm)").nth(1).fill("150");
  await page.getByLabel("Boy (cm)").nth(1).fill("190");
  await expect(page.getByTestId("tas-plaka-sayisi")).toHaveText("2");
  for (const [dil, alan, metin] of [
    ["tr", "Kaplanacak alan (m²)", "Binlik ayırıcı kullanmadan yazın"],
    ["en", "Area to cover (m²)", "1250"],
    ["ar", /m²|م²/, "1250"],
  ] as const) {
    await page.goto(`${PLAKA}?dil=${dil}`);
    const girdi = page.locator('input[inputmode="decimal"]').first();
    if (dil !== "ar") await expect(page.getByLabel(alan as string)).toHaveCount(1);
    await girdi.fill(dil === "ar" ? "١٬٢٥٠" : "1.250");
    await expect(page.getByTestId("tas-sonuc")).toContainText(metin);
    await expect(page.getByTestId("tas-teklif")).toHaveCount(0);
    await saglam(page, `${dil} belirsiz sayı`);
    await girdi.fill("78,50");
    await expect(page.getByTestId("tas-teklif")).toBeVisible();
  }
});

test("örnek firma ölçülmez; ölçüm ucu bozuk isteği reddeder", async ({ page, request }) => {
  const istekler: string[] = [];
  page.on("request", (r) => r.url().includes("/api/tas-olcum") && istekler.push(r.url()));
  await page.goto(`${PLAKA}?gorunum=lobi`);
  await expect(page.getByTestId("tas-mekan")).toHaveAttribute("data-hazir", /./);
  await page.goto(TEKLIF);
  await expect(page.getByTestId("tas-ozet")).toBeVisible();
  expect(istekler).toEqual([]);
  const headers = { origin: new URL(page.url()).origin };
  expect((await request.post("/api/tas-olcum", { headers: { origin: "https://kotu.example" }, data: { company: "tas-a" } })).status()).toBe(403);
  expect((await request.post("/api/tas-olcum", { headers, data: { company: "tas-a" } })).status()).toBe(400);
  expect((await request.post("/api/tas-olcum", { headers, data: { company: "tas-a", slab: "p1", event: "open", locale: "en", sessionId: "abcd1234-ef" } })).status()).toBe(204);
});

test("cilalı taş net, honlu taş bulanık yansımayı indirir; görsel 375px'te taşmaz", async ({ page }) => {
  const inen: string[] = [];
  page.on("request", (r) => /tas\/mekan\//.test(r.url()) && inen.push(r.url().split("/").at(-1)!));
  for (const [plaka, olan, olmayan] of [["al-1187", "mutfak-parlak.webp", "mutfak-honlu.webp"], ["gr-2266", "mutfak-honlu.webp", "mutfak-parlak.webp"]]) {
    inen.length = 0;
    await page.goto(`/tas/ornek-tas/${plaka}?gorunum=mutfak`);
    await expect(page.getByTestId("tas-mekan")).toHaveAttribute("data-hazir", new RegExp(`^mutfak\\|${plaka}`));
    expect(inen).toContain(olan);
    expect(inen).not.toContain(olmayan);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("mekân görseli yüklenemezse açıklama çıkar, hesap çalışır", async ({ page }) => {
  await page.route("**/tas/mekan/banyo-isik.webp", (r) => r.abort());
  await page.goto(`${PLAKA}?dil=tr&gorunum=banyo`);
  await expect(page.getByRole("status")).toContainText("Mekân görseli yüklenemedi");
  await page.getByLabel("Kaplanacak alan (m²)").fill("10");
  await expect(page.getByTestId("tas-plaka-sayisi")).toHaveText("2");
  await page.getByRole("radio", { name: "Mutfak adası" }).check();
  await expect(page.getByTestId("tas-mekan")).toHaveAttribute("data-hazir", /^mutfak/);
});

test("yakından bakma penceresi açılır, kapanır", async ({ page }) => {
  await page.goto(`${PLAKA}?dil=tr`);
  await page.getByRole("button", { name: "Dokuya yakından bak" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Kapat" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("teklif özeti tek A4 sayfa, düğmesiz; bozuk bağlantı açıklanır", async ({ page }) => {
  for (const dil of DILLER) {
    await page.goto(`/tas/ornek-tas/teklif?plaka=al-1187&dizilim=ikili&fire=20&olcu=${Array(6).fill("280x110x2").join("_")}&dil=${dil}`);
    await expect(page.getByTestId("tas-ozet")).toBeVisible();
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g), dil).toHaveLength(1);
  }
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".yazdirma").first()).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.goto("/tas/ornek-tas/teklif?plaka=al-1187&m2=abc&dil=tr");
  await expect(page.getByTestId("tas-ozet-yok")).toBeVisible();
});

test("Arapça sayfada Arapça yazı tipi gerçekten kullanılır", async ({ page }) => {
  await page.goto("/tas/ornek-tas?dil=ar");
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family).join()))
    .toMatch(/Reem Kufi.*Plex Sans Arabic|Plex Sans Arabic.*Reem Kufi/);
});

test("müşterinin kendi alan adında taş showroom'u açılmaz", async ({ request }) => {
  expect((await request.get("/tas/ornek-tas", { headers: { host: "qr.ornek-makine.example" } })).status()).toBe(404);
});

test("bağlantı hazır görünümü açar; kurgusal stok dizine girmez", async ({ page, request }) => {
  await page.goto("/tas/ornek-tas/gs-0932?gorunum=lobi&dizilim=dortlu");
  await expect(page.getByTestId("tas-mekan")).toHaveAttribute("data-hazir", "lobi|gs-0932|dortlu");
  // Kurgusal stok arama motoruna girmez.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect((await request.get("/tas/yok")).ok()).toBe((await request.get("/p/yok-boyle-urun")).ok());
});
