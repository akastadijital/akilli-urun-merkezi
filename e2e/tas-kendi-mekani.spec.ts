// Sahip: A. "Kendi mekânınızda görün": alıcının fotoğrafında plaka (375px). Yüzey ucunun cevabı burada verilir; model depoda yoktur.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PLAKA = "/tas/ornek-tas/al-1187";

/** Duvar, gri tezgâh ve tezgâhın önünde kırmızı kutu. */
async function foto(page: Page, karanlik = false): Promise<Buffer> {
  const b64 = await page.evaluate((k) => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 900;
    const x = c.getContext("2d")!;
    x.fillStyle = k ? "#111" : "#cfcac2";
    x.fillRect(0, 0, 1200, 900);
    for (let i = 0; i < 1200; i += 60) {
      x.fillStyle = k ? "#181818" : "#b5aca0";
      x.fillRect(i, 0, 3, 400);
    }
    x.fillStyle = k ? "#222" : "#8d8d8d";
    x.beginPath();
    x.moveTo(300, 420);
    x.lineTo(900, 420);
    x.lineTo(1080, 680);
    x.lineTo(120, 680);
    x.fill();
    x.fillStyle = "#c01818";
    x.fillRect(560, 480, 90, 90);
    return c.toDataURL("image/jpeg", 0.92).split(",")[1];
  }, karanlik);
  return Buffer.from(b64, "base64");
}
/** Tezgâhın maskesi, kutu hariç */
const MASKE = Buffer.from(
  Uint8Array.from({ length: 65536 }, (_, i) => {
    const x = ((i % 256) / 256) * 1200, y = (Math.floor(i / 256) / 256) * 900, t = (y - 420) / 260;
    return t >= 0 && t <= 1 && x > 300 - 180 * t && x < 900 + 180 * t && !(x > 560 && x < 650 && y > 480 && y < 570) ? 255 : 0;
  }),
);

async function ac(page: Page, dil = "tr", karanlik = false) {
  await page.goto(`${PLAKA}?dil=${dil}`);
  const dosya = await foto(page, karanlik);
  await page.getByTestId("tas-kendi-ac").click();
  await page.locator("[data-testid=tas-kendi-mekani] input[type=file]").first().setInputFiles({ name: "mutfak.jpg", mimeType: "image/jpeg", buffer: dosya });
}
const dokun = async (page: Page, x: number, y: number) => {
  const k = (await page.getByTestId("tas-foto-sonuc").boundingBox())!;
  await page.mouse.click(k.x + k.width * x, k.y + k.height * y);
};
/** Sonuç tuvalindeki noktanın rengi */
const renk = (page: Page, x: number, y: number) =>
  page.getByTestId("tas-foto-sonuc").evaluate((c: HTMLCanvasElement, [a, b]) => [...c.getContext("2d")!.getImageData(c.width * a, c.height * b, 1, 1).data.slice(0, 3)], [x, y]);

test("fotoğraf → dokunuş → taş; kutu önde kalır, plaka ve dizilim değişir, hesap dolar", async ({ page }) => {
  let govde: Record<string, unknown> = {};
  await page.route("**/api/tas-yuzey", (r) => {
    govde = r.request().postDataJSON();
    return r.fulfill({ body: MASKE, contentType: "application/octet-stream" });
  });
  await ac(page, "en");
  await expect(page.getByText("Tap the surface you want to cover with stone.")).toBeVisible();
  await dokun(page, 0.3, 0.7);
  const sonuc = page.getByTestId("tas-foto-sonuc");
  await expect(sonuc).toHaveAttribute("data-hazir", "al-1187|duz");
  expect(Object.keys(govde).sort()).toEqual(["jpeg", "sessionId", "x", "y"]);

  // Taş tezgâhta, kutu ve duvar yerinde
  const [r, g, b] = await renk(page, 0.5, 0.58);
  expect(r).toBeGreaterThan(g + 80);
  expect(g).toBeLessThan(70);
  const ilk = await renk(page, 0.3, 0.7);
  expect(Math.abs(ilk[0] - 141) + Math.abs(ilk[2] - 141)).toBeGreaterThan(12);
  expect(b).toBeLessThan(70);

  await page.getByRole("button", { name: "Bookmatch", exact: true }).click();
  await expect(sonuc).toHaveAttribute("data-hazir", "al-1187|ikili");
  const baska = page.getByRole("group", { name: "Slabs in stock" }).getByRole("button").nth(2);
  await baska.click();
  await expect(sonuc).not.toHaveAttribute("data-hazir", /al-1187/);
  expect(await renk(page, 0.3, 0.7)).not.toEqual(ilk);

  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByRole("slider", { name: "Compare before and after" }).fill("50");
  await expect(sonuc).toHaveCSS("clip-path", "inset(0px 0px 0px 50%)");

  // Başka plaka seçildi: onun sayfası, fotoğraftaki ölçüyle dolu açılır.
  await page.getByRole("button", { name: "Calculate with this slab and size" }).click();
  await expect(page).not.toHaveURL(/al-1187/);
  await expect(page.getByTestId("tas-kendi-mekani")).toHaveCount(0);
  await expect(page.getByLabel("Width (cm)")).toHaveValue(/^\d+$/);
  await expect(page.getByLabel("Length (cm)")).toHaveValue("60");
  await expect(page.getByTestId("tas-plaka-sayisi")).toBeVisible();
});

test("sunucu yüzeyi bulamazsa köşelerle ve parmakla elle yapılır", async ({ page }) => {
  await page.route("**/api/tas-yuzey", (r) => r.fulfill({ status: 503, json: { error: "unavailable" } }));
  await ac(page);
  await dokun(page, 0.3, 0.7);
  await expect(page.getByText("Yüzey bulunamadı.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Köşeler", exact: true }).click();
  const sonuc = page.getByTestId("tas-foto-sonuc");
  await expect(sonuc).toHaveAttribute("data-hazir", "al-1187|duz");
  // Klavyeyle de taşınır
  const kose = page.getByRole("button", { name: "Sol ön köşe" });
  const once = (await kose.boundingBox())!.x;
  await kose.press("ArrowRight");
  await expect.poll(async () => (await kose.boundingBox())!.x).toBeGreaterThan(once);
  // Çıkar: parmakla silinen yer fotoğrafa döner
  await page.getByRole("button", { name: "Çıkar", exact: true }).click();
  const k = (await sonuc.boundingBox())!;
  await page.mouse.move(k.x + k.width * 0.5, k.y + k.height * 0.68);
  await page.mouse.down();
  await page.mouse.move(k.x + k.width * 0.6, k.y + k.height * 0.68, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await renk(page, 0.55, 0.68))[0] - 141)).toBeLessThan(6);
  await page.getByRole("button", { name: "Geri al" }).click();
  await page.getByRole("button", { name: "Bu plaka ve ölçüyle hesapla" }).click();
  await expect(page.getByTestId("tas-plaka-sayisi")).toBeVisible();
  await expect(page.getByLabel("Boy (cm)")).toHaveValue("60");
});

for (const dil of ["tr", "en", "ar"] as const) {
  test(`${dil}: ekran taşmaz, erişilebilir, doğru yönde; karanlık fotoğraf uyarır`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/api/tas-yuzey", (r) => r.fulfill({ body: MASKE, contentType: "application/octet-stream" }));
    await page.goto(`${PLAKA}?dil=${dil}`);
    await page.getByTestId("tas-kendi-ac").click();
    const denetle = async (ad: string) => {
      const sonuc = await new AxeBuilder({ page }).include("[data-testid=tas-kendi-mekani]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(sonuc.violations.map((v) => `${ad}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")}`)).toEqual([]);
      const olcum = await page.evaluate(() => {
        const d = document.querySelector("[data-testid=tas-kendi-mekani]")!;
        return {
          tasma: d.scrollWidth - d.clientWidth,
          kucuk: [...d.querySelectorAll<HTMLElement>("button, label:has(input[type=file]), input:not([type=file])")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 80)),
        };
      });
      expect(olcum, ad).toEqual({ tasma: 0, kucuk: [] });
    };
    await expect(page.getByTestId("tas-kendi-mekani").locator("> div")).toHaveAttribute("dir", dil === "ar" ? "rtl" : "ltr");
    await denetle(`${dil} başlangıç`);
    await page.locator("[data-testid=tas-kendi-mekani] input[type=file]").first().setInputFiles({ name: "m.jpg", mimeType: "image/jpeg", buffer: await foto(page, true) });
    await expect(page.getByText({ tr: "Fotoğraf karanlık", en: "The photo is dark", ar: "الصورة مظلمة" }[dil], { exact: false })).toBeVisible();
    await dokun(page, 0.3, 0.7);
    await expect(page.getByTestId("tas-foto-sonuc")).toHaveAttribute("data-hazir", "al-1187|duz");
    await denetle(`${dil} sonuç`);
    await page.getByTestId("tas-kendi-mekani").getByRole("button", { name: { tr: "Köşeler", en: "Corners", ar: "الزوايا" }[dil], exact: true }).click();
    await denetle(`${dil} köşeler`);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("tas-kendi-mekani")).toHaveCount(0);
  });
}
