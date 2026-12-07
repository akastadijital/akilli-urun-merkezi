# Masaüstü kabuğu ve Gelişim ekranı — uygulama planı (tasarım aşama 1–2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** İki ortağın bilgisayarına kurulan, açılışta kendini güncelleyen bir Windows uygulaması. İçinde mevcut
panel (Ölçüm, Raporlar) ile yeni Gelişim, Gelen kutusu ve Firmalar (salt okunur) ekranları çalışır.

**Architecture:** `masaustu/` altında ayrı paketli bir Electron uygulaması. Next.js'in `standalone` derlemesini
Electron'un `utilityProcess`'i ile `127.0.0.1`'de rastgele bir bağlantı noktasında başlatır ve pencerede
`/admin/gelisim`'i açar. Gizli anahtarlar `safeStorage` ile şifrelenip kullanıcı klasöründe saklanır ve sunucuya
ortam değişkeni olarak verilir. Sürümler GitHub Actions'ta günde bir kez derlenip GitHub Releases'e konur.
`electron-updater` özel depodan, kullanıcının salt okunur belirteciyle günceller.

**Tech Stack:** Electron, electron-builder (NSIS), electron-updater, Next.js 16 (`output: "standalone"`),
TypeScript, Vitest, Playwright, Supabase (service role), GitHub REST API.

**Spec:** `docs/superpowers/specs/2026-12-07-yonetim-paneli-design.md`

## Global Constraints

- Kulvar: B. Branch `b/masaustu-kabuk` (aşama 1) ve `b/panel-gelisim` (aşama 2); migration adı `<zaman>_ext_*`.
- Gizli anahtar (servis anahtarı, GitHub belirteci, Anthropic) **exe'de, depoda, `app-update.yml`'de, düz dosyada
  asla yok**. Yalnızca `safeStorage` ile şifreli dosya. `.env*` dosyaları okunmaz, yazılmaz.
- `publish` yapılandırmasında belirteç yok; `private: true`, belirteç çalışma anında `setFeedURL` ile verilir.
- `NEXT_PUBLIC_*` değerleri derlemede gömülür (Next.js kuralı). Masaüstü derlemesi test ortamının
  `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` (yayınlanabilir, gizli değil) değerleriyle, depo
  **Actions değişkenlerinden** (secret değil) derlenir. Kurulum ekranı bunları sormaz.
- Yerel sunucu yalnızca `127.0.0.1`'e bağlanır (`HOSTNAME=127.0.0.1`).
- `src/proxy.ts` (ortak dosya) değişmez. Electron her açılışta rastgele `ADMIN_KULLANICI`/`ADMIN_PAROLA` üretip
  sunucuya verir ve pencere isteklerine `Authorization` başlığını ekler.
- Kökteki `next.config.ts` (ortak) yalnızca `output: process.env.MASAUSTU_DERLEME === "1" ? "standalone" : undefined`
  eklemesiyle değişir; web derlemesi ve e2e etkilenmez. PR notunda belirtilir.
- Kök `package.json`'a bağımlılık eklenmez; Electron bağımlılıkları `masaustu/package.json`'da.
- Üst çubukta her ekranda ortam etiketi: `TEST` / `CANLI` / `GELİŞTİRME` (masaüstü dışı).
- Panel en dar pencere 1024 px tasarlanır ama 375 px'te kırılmaz (Playwright 375 projesi geçer).
- Yeni tablo/fonksiyon = RLS/yetki + `tests/db/migrations.test.ts` testi.
- PR öncesi `npm run check` temiz, arayüz değiştiyse `npm run test:e2e`; `masaustu/` için `npm test --prefix masaustu`.
- Kısa Türkçe arayüz metni; düğme ne yapıyorsa onu söyler.

## Review Focus

1. **Kurulumda yanlış ya da süresi dolmuş anahtar:** uygulama sunucuyu bozuk anahtarla başlatmaz, hangi anahtarın
   geçersiz olduğunu söyler (Task 4, `anahtarDogrula` testleri).
2. **Sunucu başlamıyor** (bağlantı noktası, eksik dosya, çökme): boş pencere değil; hata ekranı ve günlüğün son
   satırları (Task 3, `sunucuyuBekle` zaman aşımı testi).
3. **Açılışta internet yok ya da GitHub'a ulaşılamıyor:** uygulama açılır, üstte "güncelleme denetlenemedi" uyarısı
   (Task 5, `guncellemeKarari` testi).
4. **GitHub belirteci eksik / hız sınırı / ağ hatası:** Gelişim'in yalnızca GitHub bölümleri "okunamadı" der;
   veritabanı bölümleri yine görünür (Task 8, `gelisimVerisi` testi).
5. **`docs/durum.md` biçimi değişmiş** (tablo yok, başlık adı farklı): ayrıştırıcı çökmez, bölüm "okunamadı" der
   (Task 7, `durumAyristir` testi).

---

## Dosya haritası

```
next.config.ts                                   (değişir: koşullu standalone)
masaustu/
  package.json, tsconfig.json, electron-builder.yml, vitest.config.mts
  scripts/sunucu-hazirla.mjs                     standalone + .next/static + public → masaustu/sunucu/
  src/main.ts                                    uygulama yaşam döngüsü (yalnızca birleştirir)
  src/anahtarlar.ts (+ .test.ts)                 şifreli anahtar kasası
  src/sunucu.ts (+ .test.ts)                     ortam değişkenleri, bağlantı noktası, başlatma, bekleme
  src/yetki.ts (+ .test.ts)                      rastgele Basic Auth + başlık
  src/dogrula.ts (+ .test.ts)                    anahtar doğrulama (Supabase, GitHub)
  src/guncelleme.ts (+ .test.ts)                 güncelleme kararı + electron-updater bağlantısı
  src/kurulum/kurulum.html, kurulum.css, preload.ts   ilk açılış ve "anahtarları değiştir" ekranı
  src/hata/hata.html                             sunucu başlamazsa
.github/workflows/masaustu.yml                   günlük sürüm (Windows) + masaustu testleri
.github/workflows/ci.yml                         (değişir: masaustu testleri işi)
supabase/migrations/20261209090000_ext_panel.sql uygulanan_migrationlar()
tests/db/migrations.test.ts                      (değişir)
src/modules/gelisim/                             github.ts, durum.ts, migration.ts, veri.ts, ortam.ts (+ testler, fixtures/)
src/modules/panel/                               gelen-kutusu.ts, firmalar.ts (+ testler)
src/app/admin/layout.tsx                         üst çubuk: ortam etiketi, sürüm, gezinme
src/app/admin/gelisim/page.tsx
src/app/admin/gelen-kutusu/page.tsx
src/app/admin/firmalar/page.tsx
e2e/panel.spec.ts
BASLA.md, docs/durum.md, docs/kararlar.md, docs/kulvarlar.md, .github/CODEOWNERS (masaustu/ → @pucrix)
```

---

## Aşama 1 — Kabuk (branch `b/masaustu-kabuk`)

### Task 1: Next.js'i masaüstü için standalone derlemek

**Files:**
- Modify: `next.config.ts`
- Create: `masaustu/package.json`, `masaustu/scripts/sunucu-hazirla.mjs`, `masaustu/.gitignore` (`sunucu/`, `dist/`, `cikti/`, `node_modules/`)

**Interfaces:**
- Produces: `npm run sunucu --prefix masaustu` → `masaustu/sunucu/server.js` (+ `.next/static`, `public`) hazır.

- [ ] **Step 1:** `next.config.ts`'e `output: process.env.MASAUSTU_DERLEME === "1" ? "standalone" : undefined` ekle.
- [ ] **Step 2:** `masaustu/package.json`: `"name": "akilli-urun-merkezi-masaustu"`, `"version": "0.1.0"`,
  `"main": "dist/main.js"`, `"private": true`. Betikler: `"sunucu": "node scripts/sunucu-hazirla.mjs"`,
  `"derle": "tsc -p ."`, `"test": "vitest run"`, `"paketle": "npm run sunucu && npm run derle && electron-builder --win nsis"`.
  devDependencies: `electron` (paketlediği Node ≥ 22.12 olan en güncel kararlı), `electron-builder`, `typescript`,
  `vitest`; dependencies: `electron-updater`.
- [ ] **Step 3:** `sunucu-hazirla.mjs`: kökte `MASAUSTU_DERLEME=1 npm run build` çalıştırır (çevredeki
  `NEXT_PUBLIC_*` değerleri geçer), sonra `.next/standalone/` → `masaustu/sunucu/`, `.next/static/` →
  `masaustu/sunucu/.next/static/`, `public/` → `masaustu/sunucu/public/` kopyalar (önce `sunucu/`'yu siler).
- [ ] **Step 4: Doğrula.** Çalıştır: `npm run sunucu --prefix masaustu`, ardından
  `PORT=3200 HOSTNAME=127.0.0.1 ADMIN_KULLANICI=a ADMIN_PAROLA=b node masaustu/sunucu/server.js` ve
  `curl -s -o /dev/null -w "%{http_code}" -u a:b http://127.0.0.1:3200/admin` → `200`. `npm run check` temiz;
  `npm run build` (web) `.next/standalone` üretmez.
- [ ] **Step 5: Commit** `masaustu: Next.js standalone sunucu derlemesi`.

### Task 2: Şifreli anahtar kasası

**Files:** Create `masaustu/src/anahtarlar.ts`, `masaustu/src/anahtarlar.test.ts`, `masaustu/tsconfig.json`, `masaustu/vitest.config.mts`

**Interfaces:**
- Produces:
  ```ts
  export interface Anahtarlar { supabaseServis: string; githubBelirteci: string; anthropic?: string; kim: "A" | "B" }
  export interface Sifreleyici { kullanilabilir(): boolean; sifrele(d: string): Buffer; coz(b: Buffer): string }
  export function anahtarKasasi(dosya: string, s: Sifreleyici): {
    oku(): Anahtarlar | null; yaz(a: Anahtarlar): void; sil(): void }
  export const ANAHTAR_DOSYASI = "anahtarlar.bin" // app.getPath("userData") altında
  ```

- [ ] **Step 1: Failing tests** (`anahtarlar.test.ts`, sahte `Sifreleyici` = ters çeviren):
  - `yaz` sonra `oku` aynı nesneyi döner; dosya içeriğinde `supabaseServis` değeri düz metin olarak **geçmez**.
  - dosya yoksa `oku()` → `null`; bozuk dosyada `oku()` → `null` (fırlatmaz).
  - `kullanilabilir()` false iken `yaz` → `Error("Windows şifreleme kullanılamıyor")`.
  - `sil()` sonra `oku()` → `null`.
- [ ] **Step 2:** `npm test --prefix masaustu` → FAIL (modül yok).
- [ ] **Step 3:** Uygula: JSON → `sifrele` → dosya; `main.ts`'te gerçek sifreleyici `safeStorage`'ın
  `isEncryptionAvailable/encryptString/decryptString`'i ile kurulur (bu dosyada değil, test edilebilirlik için).
- [ ] **Step 4:** Testler PASS.
- [ ] **Step 5: Commit** `masaustu: şifreli anahtar kasası`.

### Task 3: Yerel sunucuyu başlatmak ve beklemek

**Files:** Create `masaustu/src/sunucu.ts`, `masaustu/src/sunucu.test.ts`, `masaustu/src/yetki.ts`, `masaustu/src/yetki.test.ts`

**Interfaces:**
- Consumes: `Anahtarlar` (Task 2).
- Produces:
  ```ts
  // yetki.ts
  export function rastgeleYetki(): { kullanici: string; parola: string }       // 32 bayt, base64url
  export function yetkiBasligi(y: { kullanici: string; parola: string }): string // "Basic …"
  // sunucu.ts
  export interface SunucuAyari { port: number; surum: string; ortam: "test" | "canli";
    guncelleme: "guncel" | "denetlenemedi"; yetki: { kullanici: string; parola: string } }
  export function sunucuOrtami(a: Anahtarlar, s: SunucuAyari): Record<string, string>
  export function bosPortBul(): Promise<number>                                 // 127.0.0.1, port 0
  export function sunucuyuBekle(url: string, yetki: string, zamanAsimiMs: number,
    getir?: typeof fetch): Promise<void>                                        // 250 ms aralıkla /admin
  export function sunucuyuBaslat(sunucuKlasoru: string, ortam: Record<string, string>): {
    surec: Electron.UtilityProcess; gunluk: () => string[] }                    // son 200 satır
  ```

- [ ] **Step 1: Failing tests:**
  - `sunucuOrtami` çıktısı tam şu anahtarları içerir: `PORT`, `HOSTNAME="127.0.0.1"`, `NODE_ENV="production"`,
    `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_TOKEN`, `GITHUB_DEPO="akastadijital/akilli-urun-merkezi"`,
    `ADMIN_KULLANICI`, `ADMIN_PAROLA`, `UYGULAMA_ORTAMI`, `UYGULAMA_SURUMU`, `GUNCELLEME_DURUMU`,
    `UYGULAMA_KULLANICI` ("A"/"B"); `anthropic` yoksa `ANTHROPIC_API_KEY` **hiç yok**, varsa var.
  - `rastgeleYetki()` iki çağrıda farklı; `yetkiBasligi({kullanici:"a",parola:"b"})` → `"Basic YTpi"`.
  - `sunucuyuBekle`: sahte `getir` 3. çağrıda 200 → çözülür; hep bağlantı hatası → `zamanAsimiMs` sonunda
    `Error("Sunucu 30 sn içinde açılmadı")` (30000 ile çağrılınca metin bu).
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Uygula. `sunucuyuBaslat`: `utilityProcess.fork(join(klasor,"server.js"), [], { env: ortam, cwd: klasor, stdio: "pipe" })`,
  stdout/stderr satırlarını halkalı 200 satırlık diziye yaz.
- [ ] **Step 4:** PASS.
- [ ] **Step 5: Commit** `masaustu: yerel sunucu başlatma ve yetki`.

### Task 4: Kurulum ekranı ve anahtar doğrulama

**Files:** Create `masaustu/src/dogrula.ts`, `masaustu/src/dogrula.test.ts`, `masaustu/src/kurulum/kurulum.html`, `kurulum.css`, `preload.ts`

**Interfaces:**
- Produces:
  ```ts
  export type DogrulamaSonucu = { tamam: true } | { tamam: false; alan: "supabaseServis" | "githubBelirteci" | "anthropic"; mesaj: string }
  export function anahtarDogrula(a: Anahtarlar, supabaseUrl: string, getir?: typeof fetch): Promise<DogrulamaSonucu>
  // preload: window.kurulum.kaydet(a: Anahtarlar): Promise<DogrulamaSonucu>; window.kurulum.mevcut(): Promise<{ kim?: "A"|"B"; githubVar: boolean; anthropicVar: boolean }>
  ```

- [ ] **Step 1: Failing tests** (sahte `getir`):
  - Supabase: `GET {url}/rest/v1/products?select=id&limit=1`, başlıklar `apikey` ve `Authorization: Bearer <servis>`;
    401 → `{tamam:false, alan:"supabaseServis", mesaj:"Supabase servis anahtarı geçersiz."}`.
  - GitHub: `GET https://api.github.com/repos/akastadijital/akilli-urun-merkezi/releases?per_page=1`, `Authorization: Bearer <belirteç>`;
    401/404 → `alan:"githubBelirteci"`, `mesaj:"GitHub belirteci bu depoyu okuyamıyor (Contents: Read gerekir)."`.
  - Anthropic verilmişse `GET https://api.anthropic.com/v1/models` (`x-api-key`, `anthropic-version: 2023-06-01`);
    401 → `alan:"anthropic"`. Verilmemişse çağrı **yapılmaz**.
  - Ağ hatası → `mesaj` "Bağlantı kurulamadı: …" (alan, ilk denenen).
  - Üçü de 200 → `{tamam:true}`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula.
- [ ] **Step 4:** Kurulum sayfası: tek sütun form: "Ben" (A / B seçimi), Supabase servis anahtarı, GitHub belirteci,
  Anthropic anahtarı (isteğe bağlı), "Kaydet ve başlat". Hatalı alanın altında mesaj; anahtarlar ekranda geri
  gösterilmez (yalnızca "kayıtlı" rozeti). Her alanın yanında nereden alınacağını söyleyen tek satır
  (BASLA.md bölümüne bağlantı). `contextIsolation: true`, `nodeIntegration: false`.
- [ ] **Step 5:** PASS; **Commit** `masaustu: kurulum ekranı ve anahtar doğrulama`.

### Task 5: Uygulama yaşam döngüsü ve güncelleme

**Files:** Create `masaustu/src/guncelleme.ts`, `masaustu/src/guncelleme.test.ts`, `masaustu/src/main.ts`, `masaustu/src/hata/hata.html`, `masaustu/electron-builder.yml`

**Interfaces:**
- Consumes: Task 2–4.
- Produces:
  ```ts
  export type GuncellemeKarari = "baslat" | "guncelle" | "uyariylaBaslat"
  export function guncellemeKarari(d: { mevcut: string; enYeni: string | null; hata: boolean }): GuncellemeKarari
  export function guncelleyiciKur(token: string): import("electron-updater").AppUpdater
  ```

- [ ] **Step 1: Failing tests:** `{mevcut:"0.1.5",enYeni:"0.1.6",hata:false}` → `guncelle`;
  eşit → `baslat`; `enYeni:null, hata:true` → `uyariylaBaslat`; `mevcut` daha yeni (yerel derleme) → `baslat`.
  Semver karşılaştırması sayısal (`0.1.10 > 0.1.9`).
- [ ] **Step 2:** FAIL. **Step 3:** `guncellemeKarari` uygula; `guncelleyiciKur`:
  `autoUpdater.setFeedURL({ provider: "github", owner: "akastadijital", repo: "akilli-urun-merkezi", private: true, token })`,
  `autoDownload = false`.
- [ ] **Step 4:** `main.ts` akışı (test yok, yalnızca birleştirir):
  1. tek örnek kilidi (`requestSingleInstanceLock`);
  2. anahtar yoksa kurulum penceresi → kaydedilince devam;
  3. `checkForUpdates()` (10 sn zaman aşımı) → `guncellemeKarari`; `guncelle` ise "Güncelleniyor…" penceresi,
     indir, `quitAndInstall()`;
  4. `rastgeleYetki`, `bosPortBul`, `sunucuyuBaslat`, `sunucuyuBekle(…, 30000)`; hata → `hata.html` (mesaj +
     günlüğün son 50 satırı + "Yeniden dene" + "Anahtarları değiştir");
  5. `session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ["http://127.0.0.1:" + port + "/*"] })` ile
     `Authorization` ekle; pencere 1280×800, en az 1024×640, `http://127.0.0.1:<port>/admin/gelisim`;
  6. pencere dışı bağlantılar `shell.openExternal`; menüde "Anahtarları değiştir", "Güncellemeyi denetle";
  7. saatte bir `checkForUpdates`; yeni sürüm görülürse pencereye "Yeni sürüm hazır — yeniden başlat" bildirimi
     (yazma kilidi aşama 3 planında; bu aşamada yazan ekran yok).
  8. çıkışta sunucu sürecini öldür.
- [ ] **Step 5:** `electron-builder.yml`: `appId: tr.akilliurunmerkezi.panel`, `productName: "Akıllı Ürün Merkezi"`,
  `files: [dist/**, src/kurulum/**, src/hata/**, package.json]`, `extraResources: [{from: sunucu, to: sunucu}]`,
  `win.target: nsis (x64)`, `nsis.oneClick: false`, `publish: [{provider: github, owner: akastadijital, repo: akilli-urun-merkezi, private: true, releaseType: release}]`
  (belirteç **yok**). Sunucu klasörü `process.resourcesPath/sunucu`.
- [ ] **Step 6: Doğrula (elle):** `npm run paketle --prefix masaustu` → `masaustu/cikti/*Setup*.exe`. Kur, aç:
  kurulum ekranı → yanlış servis anahtarı "geçersiz" der; doğru anahtarlarla `/admin/gelisim` (bu aşamada 404
  normal) yerine `/admin` açılıyor mu; menüden "Anahtarları değiştir" kurulum ekranını açıyor mu; Görev
  Yöneticisi'nde uygulama kapanınca `node`/sunucu süreci kalmıyor mu. GitHub'a erişim yokken (ağ kapalı) üstte
  uyarıyla açılıyor mu.
- [ ] **Step 7:** PASS; **Commit** `masaustu: yaşam döngüsü ve otomatik güncelleme`.

### Task 6: Sürüm iş akışı, CI ve belgeler

**Files:** Create `.github/workflows/masaustu.yml`; Modify `.github/workflows/ci.yml`, `BASLA.md`, `docs/kararlar.md`, `docs/kulvarlar.md`, `.github/CODEOWNERS`, `docs/durum.md`

- [ ] **Step 1:** `masaustu.yml`: tetik `schedule: "0 3 * * *"` ve `workflow_dispatch`; `permissions: contents: write`;
  `runs-on: windows-latest`. İlk adım: son yayımlanan sürümün commit'i (`gh release view --json targetCommitish`)
  main'in ucuna eşitse ve tetik `schedule` ise **dur**. Sürüm `0.1.${{ github.run_number }}`
  (`npm version … --no-git-tag-version --prefix masaustu`). Çevre: `NEXT_PUBLIC_SUPABASE_URL: ${{ vars.TEST_SUPABASE_URL }}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY: ${{ vars.TEST_SUPABASE_PUBLISHABLE }}`, `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}`.
  Adımlar: `npm ci`, `npm ci --prefix masaustu`, `npm test --prefix masaustu`,
  `npm run paketle --prefix masaustu -- --publish always`.
- [ ] **Step 2:** `ci.yml`'ye `masaustu` işi (ubuntu): `npm ci --prefix masaustu && npm test --prefix masaustu && npm run derle --prefix masaustu`.
- [ ] **Step 3:** Depo değişkenleri `TEST_SUPABASE_URL` ve `TEST_SUPABASE_PUBLISHABLE`: **kullanıcıya sor**, onay
  gelirse `gh variable set` ile koy (değerler `get_project_url` / `get_publishable_keys`'ten; secret değil).
- [ ] **Step 4:** `BASLA.md`'ye "Masaüstü uygulaması" bölümü: Releases'ten `…Setup….exe` indir; Windows uyarısında
  "Ek bilgi → Yine de çalıştır"; GitHub ince ayarlı belirteç oluşturma (yalnızca bu depo, Contents: Read-only,
  90 gün); Supabase servis anahtarını ortaktan güvenli kanaldan al; kurulum ekranını doldur.
- [ ] **Step 5:** `kararlar.md`: "2026-12-07 Yönetim paneli yerel, kendini güncelleyen Electron uygulaması; test
  dosyaları Supabase Storage, canlıda R2" (gerekçe: tasarım belgesi). `kulvarlar.md` ve `CODEOWNERS`: `/masaustu/ @pucrix`.
  `durum.md` B satırı.
- [ ] **Step 6:** `workflow_dispatch` ile bir kez çalıştır (`gh workflow run masaustu.yml`), Releases'te
  `latest.yml` ve exe görünüyor; kurulu uygulama bir sonraki sürümü buluyor (ikinci çalıştırmadan sonra yeniden
  başlatma bildirimi).
- [ ] **Step 7: Commit, PR** `Masaüstü uygulaması: kabuk, kurulum, otomatik güncelleme` (not: ortak dosyalar
  `next.config.ts`, `ci.yml`, `BASLA.md`, `CODEOWNERS`).

---

## Aşama 2 — Gelişim, Gelen kutusu, Firmalar (branch `b/panel-gelisim`, aşama 1 birleştikten sonra)

### Task 7: Uygulanan migration'lar ve ayrıştırıcılar

**Files:** Create `supabase/migrations/20261209090000_ext_panel.sql`; Modify `tests/db/migrations.test.ts`;
Create `src/modules/gelisim/durum.ts`, `migration.ts`, `durum.test.ts`, `migration.test.ts`, `fixtures/durum.md`

**Interfaces:**
- Produces:
  ```ts
  // SQL: public.uygulanan_migrationlar() returns setof text  (security definer, search_path='', yalnızca service_role)
  export interface IstekSatiri { tarih: string; yon: string; istek: string; durum: string }
  export interface DurumOzeti { istekler: IstekSatiri[] | null; engeller: string[] | null; kararlar: { tarih: string; baslik: string }[] | null }
  export function durumAyristir(durumMd: string, kararlarMd: string, kararSayisi?: number /* 5 */): DurumOzeti
  export function migrationAdi(dosya: string): string            // "20261208090000_ext_huni.sql" → "ext_huni"; "0001_init.sql" → "init"
  export function migrationFarki(depo: string[], uygulanan: string[]): { eksik: string[] } // ada göre
  ```

- [ ] **Step 1: Failing tests:**
  - DB: `uygulanan_migrationlar` var; `anon` ve `authenticated` çalıştıramaz, `service_role` çalıştırabilir;
    `supabase_migrations.schema_migrations` yoksa boş küme döner (PGlite'ta durum bu), varsa `name`'leri döner
    (testte şema + tablo oluşturup iki satır ekle).
  - `durumAyristir(fixture)`: "İstekler" tablosundan 3 satır; durumu "açık" olanlar başta; "Engeller /
    bekleyen" maddeleri; `kararlar.md`'nin ilk tablosundan (`| Tarih | Karar | Gerekçe | Kim |`, en yeni üstte) ilk 5
    satırın `tarih` ve `baslik` (= Karar sütunu); "## Açık kararlar" altındaki maddeler sayılmaz. Başlık yoksa ilgili alan `null` (fırlatmaz).
  - `migrationAdi` iki örnek; `migrationFarki(["init","core_onay_kilidi","ext_huni"], ["ext_huni","init"])` → `{eksik:["core_onay_kilidi"]}`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. SQL: `plpgsql`, gövdede `to_regclass('supabase_migrations.schema_migrations')`
  null ise boş döner, değilse `return query execute 'select name from supabase_migrations.schema_migrations'`.
- [ ] **Step 4:** PASS (`npm run check`). **Step 5: Commit**.

### Task 8: Gelişim verisi (GitHub + veritabanı)

**Files:** Create `src/modules/gelisim/github.ts`, `veri.ts`, `ortam.ts`, `github.test.ts`, `veri.test.ts`, `fixtures/pulls.json`

**Interfaces:**
- Consumes: Task 7.
- Produces:
  ```ts
  export interface PrSatiri { numara: number; baslik: string; yazar: string; kulvar: "A" | "B" | "ortak";
    tarih: string; url: string; ci: "basarili" | "basarisiz" | "suruyor" | "yok" }
  export function prSatiri(ham: unknown): PrSatiri               // kulvar: headRefName "a/"→A, "b/"→B, diğer→ortak
  export function githubOku(depo: string, belirtec: string, getir?: typeof fetch): Promise<{
    birlesen: PrSatiri[]; acik: PrSatiri[]; durumMd: string; kararlarMd: string; migrationDosyalari: string[] }>
  export type Bolum<T> = { durum: "tamam"; veri: T } | { durum: "yok"; neden: string }
  export interface GelisimVerisi { github: Bolum<{ birlesen: PrSatiri[]; acik: PrSatiri[]; ozet: DurumOzeti }>;
    sayilar: Bolum<{ firma: number; urun: number; yayindakiKilavuz: number }>;
    migration: Bolum<{ eksik: string[] }> }
  export function gelisimVerisi(): Promise<GelisimVerisi>        // env: GITHUB_TOKEN, GITHUB_DEPO
  export function ortamBilgisi(): { ortam: "TEST" | "CANLI" | "GELİŞTİRME"; surum: string | null; guncelleme: "guncel" | "denetlenemedi" | null; kim: "A" | "B" | null }
  ```

- [ ] **Step 1: Failing tests:**
  - `prSatiri`: fixture'daki `b/demo-kuyruk` → `kulvar:"B"`; birleşmemiş kapalı PR'lar `birlesen`'e girmez.
  - `githubOku` sahte `getir` ile: `GET /repos/{depo}/pulls?state=closed&per_page=30&sort=updated&direction=desc`,
    `GET /repos/{depo}/pulls?state=open`, açık PR başına `GET /repos/{depo}/commits/{sha}/check-runs`,
    `GET /repos/{depo}/contents/docs/durum.md` ve `docs/kararlar.md` (`Accept: application/vnd.github.raw`),
    `GET /repos/{depo}/contents/supabase/migrations`. Hepsine `Authorization: Bearer`.
  - `gelisimVerisi`: `GITHUB_TOKEN` yoksa `github` ve `migration` → `{durum:"yok", neden:"GitHub belirteci yok"}`,
    `sayilar` yine dolu; GitHub 403 (hız sınırı) → `neden` "GitHub hız sınırı; birkaç dakika sonra yenileyin";
    servis anahtarı yoksa `sayilar` ve `migration` → `yok`.
  - `ortamBilgisi`: `UYGULAMA_ORTAMI` yoksa `GELİŞTİRME`, `"test"` → `TEST`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula; sonuçlar sunucuda 60 sn önbellek (`use cache` + `cacheLife` projede
  kullanılıyorsa onunla, yoksa modül içi zaman damgalı önbellek). **Step 4:** PASS. **Step 5: Commit**.

### Task 9: Panel düzeni ve Gelişim ekranı

**Files:** Create `src/app/admin/layout.tsx`, `src/app/admin/gelisim/page.tsx`, `e2e/panel.spec.ts`; Modify `src/app/admin/page.tsx` (başlık "Ölçüm"; kendi `<main>` sarmalayıcısı layout'la çakışmasın)

**Interfaces:** Consumes `gelisimVerisi`, `ortamBilgisi`.

- [ ] **Step 1:** Görsel taslak: `frontend-design` yönergesiyle üst çubuk + Gelişim ekranını tasarla; ekran
  görüntüsünü kullanıcıya göster, onay al (tasarım belgesi: "ortaklara ekran örneği gösterilir").
- [ ] **Step 2: Failing e2e** (`panel.spec.ts`, mevcut `httpCredentials` kalıbıyla; GitHub belirteci yok):
  - `/admin/gelisim`: üst çubukta `GELİŞTİRME` etiketi; gezinmede sırayla "Gelişim", "Firmalar", "Ölçüm",
    "Raporlar", "Gelen kutusu"; GitHub bölümünde "GitHub belirteci yok" metni; sayfa 375 px'te yatay kaydırma
    üretmiyor (`document.documentElement.scrollWidth <= 375`).
  - `/admin` ve `/admin/rapor` mevcut testleri geçmeye devam eder.
- [ ] **Step 3:** FAIL. **Step 4:** Uygula. Gelişim bölümleri: "Bu sürümde" (sürüm + son 10 birleşen PR),
  "Açık işler" (açık PR'lar + CI), "Bekleyen istekler" (durumu açık olan İstekler), "Engeller", "Son kararlar",
  "Sayılar", "Veritabanı" (eksik migration varsa uyarı kutusu, adlarıyla). "Son açılıştan beri yeni" vurgusu:
  `localStorage` `gelisim-son-goruntuleme` zaman damgası (yalnızca görünüm durumu; istemci bileşeni).
  Her bölüm kendi `Bolum.durum === "yok"` mesajını gösterir.
- [ ] **Step 5:** PASS (`npm run test:e2e`, `npm run check`). **Step 6: Commit**.

### Task 10: Gelen kutusu ve Firmalar (salt okunur)

**Files:** Create `src/modules/panel/gelen-kutusu.ts`, `firmalar.ts`, `gelen-kutusu.test.ts`, `firmalar.test.ts`,
`src/app/admin/gelen-kutusu/page.tsx`, `src/app/admin/firmalar/page.tsx`; Modify `e2e/panel.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Aktarim { zaman: string; firma: string; urun: string; urunSlug: string; dil: string | null; konu: string | null; risk: boolean }
  export function gelenKutusu(gun?: number /* 30 */): Promise<Bolum<Aktarim[]>>   // v_chat_ozet handoff=true, en yeni önce, en çok 200
  export interface FirmaKarti { slug: string; ad: string; logo: string | null; urun: number; yayindaUrun: number; adim: "yayında" | "taslak" | "boş" }
  export function firmalar(): Promise<Bolum<FirmaKarti[]>>
  export function aktarimEsle(sohbet: {created_at:string;product_id:string;locale:string|null;topic:string|null;risk:boolean}[],
    urunler: {id:string;slug:string;name:string;company:string}[]): Aktarim[]           // saf, test edilir
  ```

- [ ] **Step 1: Failing tests:** `aktarimEsle`: bilinmeyen `product_id` satırı atlanır; `topic` null → `konu: null`
  (ekranda "—"); sıralama en yeni önce. `firmalar` adım: yayında ürünü olan → `yayında`; ürünü olup hiçbiri
  yayında değil → `taslak`; ürünsüz → `boş`. Servis anahtarı yoksa ikisi de `{durum:"yok"}`.
  e2e: `/admin/gelen-kutusu` ve `/admin/firmalar` örnek veriyle (anahtarsız) "Sunucu anahtarı yok" mesajını
  gösterir, 375 px'te taşmaz.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula (iki sorgu, uygulama içinde eşle; `v_chat_ozet`'ten gömme yok).
  Gelen kutusu tablosu: Zaman, Firma, Ürün, Dil, Konu, Risk (risk = kırmızı rozet + "Risk" metni; renk tek
  başına değil). Firmalar: kart ızgarası, adım rozeti, ürün sayısı; "Yeni firma" düğmesi yok (aşama 4).
- [ ] **Step 4:** PASS. **Step 5:** Migration birleştikten sonra test veritabanına uygula
  (`apply_migration`, ad `ext_panel`) ve geçmiş kayıt eksiklerini tamamla: nesneleri var olan ama
  `schema_migrations`'ta adı olmayan migration'lar (`init`, `core_chat_logs`, `core_hardening`,
  `ext_analytics_policy`) için önce nesnelerin varlığını SQL ile doğrula, sonra yalnızca doğrulananları ekle;
  `core_onay_kilidi` uygulanmadığı için **eklenmez** (Gelişim'de eksik görünmeli). Bu adım kullanıcıya sorularak
  yapılır.
- [ ] **Step 6: Hazır test firmaları.** Prusa MINI+ test veritabanında yoksa A'nın mevcut aracıyla aktar ve yayınla
  (`npm run kilavuz -- aktar musteriler/prusa/mini/islenmis/paket.en.json --cikti …` ve
  `yayinla … --onaylayan "TEST — üretici onayı değildir"`); Örnek Makine zaten seed'de. Kullanıcıya sorularak,
  çekirdek tablolara yazdığı için PR notunda A'ya bildirilir. Firmalar ekranında ikisi "yayında" görünmeli.
- [ ] **Step 7:** `durum.md` B satırı; **Commit, PR** `Panel: Gelişim, Gelen kutusu, Firmalar`; birleşince yeni
  sürüm (`gh workflow run masaustu.yml`) ve kurulu uygulamada üç ekranı gerçek veriyle doğrula.

---

## Sonraki planlar (bu planın dışında)

- Aşama 3: Demolar ve 3D (durumun veritabanına, dosyaların Supabase Storage'a taşınması; yazma kilidi).
- Aşama 4: Firma kur sihirbazı (A'nın klasörüne dokunan PR'larla).
- Aşama 5: Uygulama içinde kılavuz işleme (A ile).
