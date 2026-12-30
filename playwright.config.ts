import { defineConfig, devices } from "@playwright/test";

// Mobil öncelikli: tüm testler 375px genişlikte (CLAUDE.md değişmez kuralı).
// Üretim derlemesi üzerinde çalışır; ortam değişkenleri boşsa uygulama örnek veriyle çalışır.
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  // Yerelde çok işçi + her sayfada yazılımla çizilen 3D işlemciyi doldurur, aynı makinedeki sunucu yavaşlar:
  // 10 sayfa açıkken /api/chat 15 sn'ye çıktı (boşta 15-80 ms). İşçi sayısı sınırlı, bekleme 10 sn.
  workers: process.env.CI ? undefined : 4,
  // Dört 3D sayfası aynı anda yazılımla çizilince tek başına 4 sn süren test 30 sn'yi aşabiliyor (yerelde ölçüldü); CI'da sınır 30 sn.
  timeout: process.env.CI ? 30_000 : 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // 3D model dokunulana kadar kendiliğinden döner; konum karşılaştıran testler sabit sahne ister. Dönüşün kendisi
    // e2e/viewer3d-studyo.spec.ts'te hareket açıkken sınanır.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    {
      name: "mobil-375",
      use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}/p/pk-200`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      // Testler örnek veriyle çalışmalı: yerel .env.local Supabase'i gerçek veriye bağlamasın.
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      // /admin testleri için yalnızca test kimliği (gerçek parola değil; e2e/admin.spec.ts).
      ADMIN_KULLANICI: "test-admin",
      ADMIN_PAROLA: "test-parola",
      // Geliştiricinin kabuğundaki belirteç e2e'ye sızmasın: Gelişim ekranı "GitHub belirteci yok" durumunu sınar.
      GITHUB_TOKEN: "",
      // Ortam boş kalmalı (kabuk/yerel değer sızmasın): üst çubuk GELİŞTİRME etiketini göstermeli.
      UYGULAMA_ORTAMI: "",
    },
  },
});
