# Firma kur sihirbazı Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Panelde "Yeni firma" → 8 adımlı sihirbazla firma, ürün ve kılavuzu kod bilmeden kurup onaylatıp yayınlamak ve QR etiketini almak.

**Architecture:** Kılavuz yazma ve yayın iki çekirdek veritabanı fonksiyonuyla tek işlemde (`kilavuz_aktar`, `kilavuz_yayinla`; B yazar, A onaylar, ayrı PR). Sihirbazın ilerleyişi B'nin `kurulum_taslagi` tablosunda; dosyalar Supabase Storage'da (`kaynak` özel, `yayin` açık). Ekranlar `/admin` altında Next.js server action'larla, servis rolüyle yazar.

**Tech Stack:** Next.js 16 (App Router, `cacheComponents`), TypeScript, Tailwind v4, Supabase (Postgres + Storage, supabase-js), PGlite (DB testleri), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-firma-kur-sihirbazi-design.md` (ana tasarım: `docs/superpowers/specs/2026-12-07-yonetim-paneli-design.md`).

## Global Constraints

- Kulvar B. Çekirdek fonksiyon migration'ı `<zaman>_core_kilavuz_fonksiyonlari.sql` A'nın kulvarındadır: ayrı branch `b/kilavuz-fonksiyonlari`, PR `sozlesme` etiketli, A onaylar; `docs/sozlesmeler.md` bölüm 4'e eklenir.
- Diğer işler `b/firma-sihirbazi` dalında (`b/firma-urunleri` üzerine dizili; o dal tasarım belgesini ve firma ürün listesini taşır).
- Migration'lar test DB'ye yalnızca PR birleşince uygulanır (kullanıcı onayıyla). 4–8. adımların uçtan uca denemesi çekirdek PR birleşince.
- `kilavuz_aktar(paket jsonb, ek jsonb)` `ek` boşken `aktarimSql` ile birebir aynı satırları yazar; `ek` yalnızca `logo_url`, `image_url`, `pdf_url` alanlarını (verilenleri) günceller. `kilavuz_yayinla` `yayinSql` ile aynı davranır.
- Çekirdek fonksiyonlar ve `kurulum_taslagi` yalnızca `service_role`; yeni tablo = RLS + `tests/db/migrations.test.ts` testi.
- Test ortamında onay metni "TEST — üretici onayı değildir" ile başlar ve değiştirilemez; QR etiketinde "TEST — basmayın".
- Ortam: `ortamBilgisi().ortam` (`TEST` / `CANLI` / `GELİŞTİRME`); `CANLI` dışındaki her ortam test kuralıyla çalışır.
- Dosya sınırları: PDF ≤ 50 MB (`application/pdf`), görsel ≤ 5 MB (png/jpg/webp/svg). Dosya adı rastgele ek taşır.
- Kalıcı adresler (`/c/<slug>`, `/p/<slug>`): slug `^[a-z0-9][a-z0-9-]{0,79}$`; firma adresi ilk ürün aktarılınca, ürün adresi kendi aktarımında kilitlenir; kilitli adres düzenlenemez.
- Son kullanıcı kişisel verisi yok; onaylayanın adı yalnızca `approvals`'a yazılır.
- Gizli anahtar istemciye gitmez (server action / sunucu modülü). `.env*` okunmaz, yazılmaz.
- A'nın kodu (`src/lib/manual/`, `scripts/kilavuz/`) değiştirilmez, yalnızca içe aktarılır (`denetle`, `aktarimSql`, `yayinSql`, tipler).
- Arayüz: mevcut sade panel dili (`src/app/admin/_panel/*`), kısa Türkçe, düğme ne yapıyorsa onu söyler; 375 px'te sayfa taşmaz.
- PR öncesi `npm run check` temiz, arayüz değiştiyse `npm run test:e2e`.

## Review Focus

1. **Aynı firma iki bilgisayarda aynı anda düzenlenir:** son kaydeden kazanır ama kilitli adres ve aktarılmış ürün asla geri alınmaz; taslak `guncelleme` damgasıyla eski formdan gelen kayıt reddedilir ("Bu kurulum başka bilgisayarda değişti; sayfayı yenileyin"). (Task 2 testi)
2. **Paket ile sihirbaz uyuşmuyor** (başka firma/ürün slug'ı, dil, revizyon): hangi alanın farklı olduğu tek tek söylenir, aktarım yapılmaz. (Task 5 testi)
3. **Aynı revizyon ikinci kez aktarılır / yayınlanmış revizyon yeniden aktarılır:** çoğaltmaz; yayınlanmışsa anlaşılır Türkçe hata. (Task 1, Task 5 testleri)
4. **Büyük ya da yanlış dosya** (60 MB PDF, .docx, boş dosya): yüklenmeden reddedilir, sınır söylenir. (Task 3 testi)
5. **Adres çakışması** (öneri slug'ı başka firmada ya da başka taslakta var): anında söylenir, kaydedilmez; var olan firma adresi "ürün ekleme" kipine yönlendirir. (Task 2, Task 4 testleri)

---

### Task 1: Çekirdek fonksiyonlar `kilavuz_aktar`, `kilavuz_yayinla` (ayrı PR, A onayı)

**Branch:** `b/kilavuz-fonksiyonlari` (main'den).

**Files:**
- Create: `supabase/migrations/20261210090000_core_kilavuz_fonksiyonlari.sql`
- Modify: `tests/db/migrations.test.ts` (yeni `describe`), `docs/sozlesmeler.md` (bölüm 4), `docs/veri-modeli.md` (migration listesi)

**Interfaces:**
- Produces (SQL, yalnızca `service_role`):
  ```sql
  kilavuz_aktar(paket jsonb, ek jsonb default '{}') returns jsonb
    -- dönüş: {"urun_id": uuid, "kilavuz_id": uuid, "parca": int, "hata_kodu": int}
    -- ek anahtarları (hepsi isteğe bağlı): "logo_url", "image_url", "pdf_url"
  kilavuz_yayinla(urun text, dil text, revizyon text, onaylayan text, not_ text default null) returns jsonb
    -- dönüş: {"kilavuz_id": uuid, "eskiyen": int}
  ```
  Paket JSON alan adları `src/lib/manual/paket.ts` `Paket` tipiyle aynı (`firma.slug`, `urun.seriAraligi`, `kilavuz.yayinTarihi`, `parcalar[].sayfaBaslangic`, `hataKodlari[].olasiNeden` …).

- [ ] **Step 1: Failing tests** (`describe("çekirdek kılavuz fonksiyonları")`; her test kendi temiz PGlite'ını açar ya da benzersiz slug'lı paket kullanır):
  - Eşdeğerlik: `musteriler/ornek-makine/pk-200/islenmis/paket.tr.json` (slug'ları testte `esdeger-…` yapılmış kopya) bir veritabanında `aktarimSql(p)`, ötekinde `select kilavuz_aktar($1::jsonb)` ile yazılır; `companies`, `products`, `manuals`, `manual_chunks`, `error_codes` satırları (id ve zaman damgaları hariç, sıralı) eşit.
  - Aynı paket iki kez `kilavuz_aktar` → parça sayısı değişmez (çoğaltmaz); dönüşte `parca` = paket parça sayısı.
  - `ek = {"logo_url":"L","image_url":"I","pdf_url":"P"}` → yalnızca bu üç alan değişir, firma adı vb. aynı; firma/ürün önceden varken de güncellenir.
  - Yayınlanmış revizyon yeniden aktarılınca hata (`/yayınlanmış/`).
  - `kilavuz_yayinla` ile `yayinSql` eşdeğerliği (approvals satırı, kılavuz ve ürün `published`, önceki revizyon `superseded`).
  - `onaylayan` boş → hata; taslak yok → hata (`/Taslak kılavuz bulunamadı/`).
  - `anon` ve `authenticated` iki fonksiyonu da çalıştıramaz; `service_role` çalıştırır.
- [ ] **Step 2:** `npx vitest run tests/db` → FAIL (fonksiyon yok).
- [ ] **Step 3:** Migration'ı yaz: `plpgsql`, `security invoker`, `set search_path = public`; davranışı `aktarimSql`/`yayinSql` ile aynı (o fonksiyonları satır satır izle: firma/ürün `on conflict do nothing`, kılavuz upsert, parçaları ve hata kodlarını sil-yeniden yaz, yayınlanmışsa `raise exception` metinleri aynı). Zorunlu alan eksikse `raise exception 'Paket eksik: <alan>'`. `revoke ... from public, anon, authenticated` (`pg_roles` korumalı DO bloğu, `ext_aylik_rapor` kalıbı) + `grant ... to service_role`. Dosya başında Türkçe açıklama: sahip A, yazan B, sözleşme bölüm 4.
- [ ] **Step 4:** `npm run check` → PASS.
- [ ] **Step 5:** `docs/sozlesmeler.md` bölüm 4'e iki fonksiyonun imzası ve "panel (B) çağırır, kuralların sahibi A; `paket.ts` değişirse fonksiyon da değişir" notu; `docs/veri-modeli.md`'ye migration satırı.
- [ ] **Step 6: Commit** `core: kilavuz_aktar ve kilavuz_yayinla fonksiyonları (sözleşme)`.

---

### Task 2: Kurulum taslağı tablosu, Storage kovaları ve taslak modülü

**Branch:** `b/firma-sihirbazi` (`b/firma-urunleri` üzerine).

**Files:**
- Create: `supabase/migrations/20261210091000_ext_kurulum.sql`, `src/modules/kurulum/taslak.ts`, `src/modules/kurulum/taslak.test.ts`, `src/modules/kurulum/adres.ts`, `src/modules/kurulum/adres.test.ts`
- Modify: `tests/db/migrations.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // adres.ts
  export function slugOner(ad: string): string            // "Örnek Makine A.Ş." → "ornek-makine"; Türkçe harfler çevrilir, şirket ekleri (a.ş., ltd., şti., san., tic.) atılır, en çok 80
  export const SLUG_KALIBI: RegExp                          // ^[a-z0-9][a-z0-9-]{0,79}$
  export function adresDenetle(slug: string, dolu: Set<string>): string | null   // hata metni ya da null
  // taslak.ts
  export interface UrunTaslagi { slug: string; ad: string; model: string; seri?: string; foto?: string;
    adim: 3 | 4 | 5 | 6 | 7 | 8; kilitli: boolean;
    kilavuz?: { dil: "tr" | "en" | "de"; revizyon: string; tarih: string; pdf?: string };
    kontrol?: Record<string, true>; yayinda?: boolean }
  export interface KurulumVeri { firma: { slug: string; ad: string; logo?: string; whatsapp?: string; eposta?: string };
    firmaKilitli: boolean; urunEkleme: boolean; urunler: UrunTaslagi[] }
  export interface KurulumTaslagi { firmaSlug: string; adim: number /* 1–8 */; veri: KurulumVeri; guncelleme: string }
  export function taslakOku(firmaSlug: string): Promise<Bolum<KurulumTaslagi | null>>
  export function taslakKaydet(t: KurulumTaslagi, beklenenGuncelleme: string | null): Promise<{ tamam: true; guncelleme: string } | { tamam: false; neden: string }>
  export function taslaklar(): Promise<Bolum<KurulumTaslagi[]>>
  export function doluAdresler(): Promise<{ firmalar: Set<string>; urunler: Set<string> }>   // çekirdek + diğer taslaklar
  ```
  `adim` (firma düzeyi, tasarımdaki 1–8): firmada ulaşılan en ileri adım; ürün başına adım `UrunTaslagi.adim`'da. Firmalar kartı "kurulumda: adım N" için bunu okur.

- [ ] **Step 1: Failing tests:**
  - `slugOner("Örnek Makine San. ve Tic. A.Ş.") === "ornek-makine"`, `slugOner("Çağ Isı Şti.") === "cag-isi"`, 100 karakterlik ad → 80'i aşmaz, sonda `-` yok.
  - `adresDenetle("ornek-makine", new Set(["ornek-makine"]))` → "Bu adres kullanılıyor"; `"A_b"` → kalıp hatası; geçerli → null.
  - DB: `kurulum_taslagi` var, RLS açık; `anon` okuyamaz/yazamaz; `firma_slug` benzersiz.
  - DB: Storage dalı: `storage` şeması yoksa migration hata vermez (PGlite); testte `create schema storage; create table storage.buckets(id text primary key, name text, public boolean); create table storage.objects(...)` minimal taklitle migration yeniden çalışınca `kaynak` (public=false) ve `yayin` (public=true) kovaları oluşur.
  - `taslakKaydet` sahte supabase ile: `beklenenGuncelleme` veritabanındakinden farklıysa `{tamam:false, neden:"Bu kurulum başka bilgisayarda değişti; sayfayı yenileyin."}`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. Migration: tablo (`id uuid pk`, `firma_slug text unique not null`, `adim int not null check (adim between 1 and 8)`, `veri jsonb not null`, `guncelleme timestamptz not null default now()`), RLS açık, politika yok; `to_regnamespace('storage')` varsa kovaları `insert … on conflict do nothing` ile aç, `kaynak` özel. `taslakKaydet`: güncellemeyi `update … where firma_slug = $1 and guncelleme = $2` ile yap (iyimser kilit), etkilenen satır 0 ise çakışma; yeni taslakta insert.
- [ ] **Step 4:** PASS (`npm run check`). **Step 5: Commit** `panel: kurulum taslağı tablosu, kovalar, adres önerisi`.

---

### Task 3: Dosya yükleme modülü

**Files:** Create `src/modules/kurulum/dosya.ts`, `src/modules/kurulum/dosya.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type DosyaTuru = "pdf" | "gorsel" | "paket"
  export const SINIRLAR: Record<DosyaTuru, { bayt: number; tipler: string[] }>   // pdf 50 MB application/pdf; gorsel 5 MB png/jpeg/webp/svg+xml; paket 20 MB application/json
  export function dosyaDenetle(d: { ad: string; tip: string; boyut: number }, tur: DosyaTuru): string | null
  export function dosyaYukle(d: File, tur: "pdf" | "gorsel", firmaSlug: string): Promise<{ tamam: true; adres: string } | { tamam: false; neden: string }>
  // yayin kovasına <firmaSlug>/<rastgele 12 hex>-<güvenli ad> yazar; kaynak kovasına aslını; dönen adres yayin kovasının açık URL'i
  ```
- [ ] **Step 1: Failing tests:** 60 MB PDF → "PDF en çok 50 MB olabilir."; `.docx` tipi → "Yalnızca PDF yüklenebilir."; 0 bayt → "Dosya boş."; `dosyaYukle` sahte storage istemcisiyle iki kovaya yazar, yol `ornek-makine/` ile başlar ve 12 hex ek taşır; servis anahtarı yoksa `{tamam:false, neden:"Sunucu anahtarı yok"}`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula (`getServiceSupabase().storage.from(kova).upload`, `getPublicUrl`). **Step 4:** PASS. **Step 5: Commit** `panel: kurulum dosya yükleme`.

---

### Task 4: Sihirbaz iskeleti ve adımlar 1–3; Firmalar'da "Yeni firma" ve kurulumdaki firmalar

**Files:**
- Create: `src/app/admin/kurulum/[firma]/page.tsx`, `src/app/admin/kurulum/yeni/page.tsx`, `src/app/admin/kurulum/_bilesen/AdimCubugu.tsx`, `src/app/admin/kurulum/_bilesen/FirmaFormu.tsx`, `UrunlerFormu.tsx`, `KilavuzFormu.tsx`, `src/app/admin/kurulum/eylemler.ts` (server actions), `src/modules/kurulum/form.ts`, `src/modules/kurulum/form.test.ts`
- Modify: `src/app/admin/firmalar/page.tsx`, `src/modules/panel/firmalar.ts` (+ testi), `e2e/panel.spec.ts`

**Interfaces:**
- Consumes: Task 2 (`taslakOku`, `taslakKaydet`, `taslaklar`, `doluAdresler`, `slugOner`, `adresDenetle`), Task 3 (`dosyaYukle`, `dosyaDenetle`).
- Produces:
  ```ts
  // form.ts (saf, test edilir)
  export type AlanHatalari = Record<string, string>
  export function firmaFormuDenetle(g: { ad: string; slug: string; logoVar: boolean; whatsapp?: string; eposta?: string }, dolu: Set<string>, canli: boolean): AlanHatalari
  export function urunFormuDenetle(urunler: { ad: string; model: string; slug: string }[], dolu: Set<string>): AlanHatalari   // anahtar: "urunler.<i>.<alan>"
  export function kilavuzFormuDenetle(g: { dil: string; revizyon: string; tarih: string; pdfVar: boolean }): AlanHatalari
  // firmalar.ts: FirmaKarti'ya  kurulum?: { adim: string }  ("kurulumda: adım 2" / "kurulumda: 1/3 ürün yayında")
  ```
  Yollar: `/admin/kurulum/yeni` (adım 1, boş), `/admin/kurulum/<firma>?adim=<1|2>` ya da `?urun=<slug>&adim=<3..8>`.
- [ ] **Step 1: Failing tests:**
  - `firmaFormuDenetle`: ad boş → `ad: "Firma unvanı gerekli."`; logo yok → `logo: "Logo gerekli."`; `canli=false` iken servis kanalı boş geçer, `canli=true` iken ikisi de boşsa `whatsapp: "Canlıda en az bir servis kanalı gerekli."`; e-posta biçimi yanlış → hata; dolu slug → `slug: "Bu adres kullanılıyor."`.
  - `urunFormuDenetle`: ürün yok → `urunler: "En az bir ürün ekleyin."`; aynı slug iki üründe → ikincisinde hata.
  - `kilavuzFormuDenetle`: dil tr/en/de dışı, tarih `YYYY-MM-DD` değil, PDF yok → ayrı hatalar.
  - `firmalar` eşlemesi: çekirdekte olmayan taslak firma kart olarak "kurulumda: adım 2" ile listelenir; çekirdekteki firmaya ait taslak kartına `kurulum` eklenir.
  - e2e (anahtarsız): `/admin/firmalar`'da "Yeni firma" bağlantısı var; `/admin/kurulum/yeni` 200, adım çubuğunda 8 adım adı ("Firma", "Ürünler", "Kılavuz", "İşleme", "Kontrol", "Önizleme", "Onay", "QR"), "Sunucu anahtarı yok" mesajı, 375 px taşma yok.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. Sayfalar gelişim kalıbında (statik başlık → `Suspense` → `await connection()`). Adım 1'de ad yazılınca slug önerisi doldurulur (istemci tarafı yalnızca öneri; denetim sunucuda). Var olan çekirdek firma slug'ı girilirse "Bu firma zaten var — ürün ekle" bağlantısı (`urunEkleme: true`, 1. adım salt okunur). Kilitli adres alanı `readOnly` ve yanında "kilitli" yazısı. Server action'lar: `firmaKaydet`, `urunleriKaydet`, `kilavuzKaydet` → doğrula → dosya yükle → `taslakKaydet` (çakışmada formu hatayla döndür) → sonraki adıma `redirect`.
- [ ] **Step 4:** PASS (`npm run check`, `npm run test:e2e`). **Step 5: Commit** `panel: firma kur sihirbazı adım 1–3`.

---

### Task 5: Adım 4 (İşleme: paket yükle + aktar) ve adım 5 (Kontrol)

**Files:**
- Create: `src/modules/kurulum/paket-uyum.ts`, `paket-uyum.test.ts`, `src/modules/kurulum/cekirdek.ts`, `cekirdek.test.ts`, `src/app/admin/kurulum/_bilesen/IslemeAdimi.tsx`, `KontrolAdimi.tsx`
- Modify: `src/app/admin/kurulum/eylemler.ts`, `src/app/admin/kurulum/[firma]/page.tsx`

**Interfaces:**
- Consumes: A'nın `denetle`, `Paket` (`@/lib/manual/paket`); Task 1 fonksiyon adları; Task 2–4.
- Produces:
  ```ts
  // paket-uyum.ts
  export function paketUyumu(p: Paket, firma: KurulumVeri["firma"], urun: UrunTaslagi): string[]   // farklı alanlar için Türkçe satırlar; boş = uyumlu
  // cekirdek.ts
  export function kilavuzAktar(p: Paket, ek: { logo_url?: string; image_url?: string; pdf_url?: string }):
    Promise<{ tamam: true; parca: number; hataKodu: number } | { tamam: false; neden: string }>
  export function kilavuzYayinla(g: { urun: string; dil: string; revizyon: string; onaylayan: string; not?: string }):
    Promise<{ tamam: true } | { tamam: false; neden: string }>
  export function taslakIcerik(urunSlug: string, dil: string, revizyon: string):
    Promise<Bolum<{ parcalar: { baslik: string; sayfa: string; risk: boolean; metin: string }[]; hataKodlari: { kod: string; anlam: string; sayfa: number }[] }>>
  ```
- [ ] **Step 1: Failing tests:**
  - `paketUyumu`: paket `firma.slug` farklı → `"Firma adresi farklı: pakette X, sihirbazda Y"`; dil, revizyon, ürün slug'ı için ayrı satırlar; hepsi aynıysa `[]`.
  - `kilavuzAktar` sahte `rpc` ile: `rpc("kilavuz_aktar", { paket, ek })` çağrılır, `ek.pdf_url` sihirbazdaki PDF adresi; PostgREST `PGRST202` → `"Kılavuz fonksiyonları veritabanında yok: çekirdek migration'ı (A) uygulanmamış."`; `raise exception` mesajı (`/yayınlanmış/`) Türkçe olduğu gibi döner; anahtar yok → "Sunucu anahtarı yok".
  - `kilavuzYayinla` sahte `rpc` ile aynı kalıp.
  - Eylem (saf yardımcıya çıkarılmış): aktarım başarılı olunca taslakta `firmaKilitli=true`, ilgili ürün `kilitli=true`, `adim=5`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. Adım 4 ekranı: yönerge kutusu ("Claude Code'da `/kilavuz-isle` çalıştırın; çıkan `paket.<dil>.json` dosyasını buraya bırakın"), dosya seç (Task 3 `paket` sınırı), `denetle()` sonucunda hatalar (ilerleme yok) ve uyarılar listesi, `paketUyumu` satırları; "Taslak olarak aktar" düğmesinden önce kalıcı adres uyarısı ("Bu adımdan sonra /c/… ve /p/… değiştirilemez."). Adım 5: `taslakIcerik` ile risk işaretli parçalar, paket uyarıları ("üreticiye sor"), hata kodları; her maddede "Gözden geçirildi" onay kutusu (`kontrol` alanına yazılır); hepsi işaretlenmeden "Devam" pasif.
- [ ] **Step 4:** PASS. **Step 5: Commit** `panel: sihirbaz adım 4–5 (paket aktarımı, kontrol)`.

---

### Task 6: Adım 6 (Önizleme), 7 (Onay + yayın), 8 (QR)

**Files:**
- Create: `src/modules/kurulum/onay.ts`, `onay.test.ts`, `src/app/admin/kurulum/_bilesen/OnizlemeAdimi.tsx`, `OnayAdimi.tsx`, `QrAdimi.tsx`, `src/app/admin/kurulum/[firma]/qr/[urun]/route.ts`
- Modify: `src/app/admin/kurulum/eylemler.ts`, `e2e/panel.spec.ts`

**Interfaces:**
- Consumes: Task 5 (`taslakIcerik`, `kilavuzYayinla`), `qrPng` (`@/modules/demo/qr-png`), `ortamBilgisi`.
- Produces:
  ```ts
  export const TEST_ONAY_ONEKI = "TEST — üretici onayı değildir"
  export function onaylayanMetni(ortam: "TEST" | "CANLI" | "GELİŞTİRME", ad: string, unvan: string): string
    // CANLI: "Ad Soyad, Unvan"; diğerleri: "TEST — üretici onayı değildir: Ad Soyad, Unvan"
  export function onayDenetle(ad: string, unvan: string): AlanHatalari
  ```
  QR rotası: `GET /admin/kurulum/<firma>/qr/<urun>` → `image/png` (`qrPng(<site>/p/<urun>)`, `Content-Disposition: attachment; filename="<urun>-qr.png"`); site adresi `SITE_URL` yoksa `http://localhost` yerine ürün sayfasının kalıcı yolu `/p/<urun>` ve test uyarısı.
- [ ] **Step 1: Failing tests:** `onaylayanMetni("TEST","Ayşe Kaya","Teknik Müdür")` = `"TEST — üretici onayı değildir: Ayşe Kaya, Teknik Müdür"`; `CANLI` önek yok; `GELİŞTİRME` önekli; boş ad/unvan → alan hataları. e2e (anahtarsız): `/admin/kurulum/ornek-makine?urun=pk-200&adim=8` 200 ve "Sunucu anahtarı yok"; QR rotası anahtarsız da PNG döner (`content-type: image/png`).
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. Önizleme: bölümler sayfa aralığıyla, riskli bölümler kırmızı kenarlı "Risk" etiketiyle, hata kodları tablosu; "Yazdır" (tarayıcı yazdırma, `print:` stilleri panel çubuğunu gizler). Onay: ad + unvan alanları, test ortamında öneki gösteren salt okunur önizleme; "Yayınla" → `kilavuzYayinla` → ürün `yayinda=true`, firma ürünlerinin hepsi yayındaysa taslak "tamamlandı" (Firmalar kartında `kurulum` kalkar). QR: etiket önizlemesi (QR, ürün adı, model, `CANLI` dışında "TEST — basmayın"), "PNG indir" (rota) ve "A4 yazdır".
- [ ] **Step 4:** PASS (`npm run check`, `npm run test:e2e`). **Step 5: Commit** `panel: sihirbaz adım 6–8 (önizleme, onay, QR)`.

---

### Task 7: Belgeler ve istekler

**Files:** Modify `docs/durum.md`, `docs/kararlar.md`, `BASLA.md` (yalnızca "Masaüstü uygulaması" bölümüne bir satır)

- [ ] **Step 1:** `docs/durum.md` B tablosuna satır 10 "Firma kur sihirbazı (aşama 4)" (durum, PR'lar, 4–8 için çekirdek PR'ın birleşmesi gerektiği). İstekler'e B → A: (1) `b/kilavuz-fonksiyonlari` PR'ını incele/onayla; (2) canlı öncesi yayında ürünü olmayan firmada `/c/<firma>` 404.
- [ ] **Step 2:** `docs/kararlar.md` en üste: "Panel kılavuzu veritabanı fonksiyonlarıyla yazar (`kilavuz_aktar`, `kilavuz_yayinla`); B yazar, A onaylar — tek işlem, kural veride".
- [ ] **Step 3:** `BASLA.md` Masaüstü bölümüne: "Yeni firma: Firmalar → Yeni firma; kılavuz işleme adımında Claude Code'da `/kilavuz-isle` çalıştırılır."
- [ ] **Step 4:** `npm run check`. **Step 5: Commit** `durum: firma kur sihirbazı`.

---

## Sonra (bu planın dışında, kullanıcı onayıyla)
- PR'lar: `b/kilavuz-fonksiyonlari` → main (A onayı); `b/firma-sihirbazi` → main. Birleşince test DB'ye migration'lar (`apply_migration`), yeni sürüm, kurulu uygulamada Prusa'yla uçtan uca deneme.
