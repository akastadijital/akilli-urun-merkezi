# Kulvarlar: iki yazılımcı ortak, çakışmasız iş bölümü

> **2026-12-08:** Aşağıdaki sahiplik yalnızca ilk geliştirme dönemi içindi. Artık iki ortak da her klasörde çalışabilir, karşı tarafın onayı gerekmez. Çakışmayı önleyen kural: işe başlamadan `docs/durum.md` "Şu an kim neyin üzerinde" tablosuna yaz, dalı erken taslak PR olarak aç, her adımda push et (`docs/kararlar.md`). Aşağıdaki tablo "kim neyi daha iyi biliyor" rehberi olarak kalır.

Satış/saha için ayrı ortak yok. İki ortak da yazılımcı. Satış, ürün-öncülüğünde ve otomatik yürür (aşağıda "Satış-lite"). Çakışmayı önlemenin tek yolu: **her klasörün tek sahibi var.**

## Kim ne yapar

| | **Ortak A: Çekirdek** (QR + kılavuz + AI) | **Ortak B: Deneyim ve büyüme** (3D/AR + ölçüm + demo motoru) |
| --- | --- | --- |
| Ürün | QR ürün sayfası, kalıcı adresler, dil algılama, PDF/HTML dışa aktarma, onay kilidi, revizyon geçmişi | `<model-viewer>` parça seçici, AR yerleştirme, 3D dosya hattı (Blender + gltf-transform) |
| AI | Kaynaklı asistan, risk kuralları, WhatsApp servis aktarımı, 20 soruluk sağlayıcı testi | AI ile ilgili tek işi: parça seçimini sohbete bağlayan arayüz (`onPartSelect`) |
| Veri | Çekirdek şema: `products`, `manuals`, `manual_chunks`, `approvals`, sohbet kayıtları | Ölçüm: `analytics_events`, `assets_3d`, `parts`, huni ve rapor tabloları |
| Hat | Kılavuz işleme ve çeviri hattı (`/kilavuz-isle`), müşteri kılavuzlarının yayını | Demo üretme hattı (`/demo-hazirla`), aylık rapor (`/aylik-rapor`) |
| Yüz | Ürün sayfası iskeleti | Tanıtım sitesi, `/demo/*`, iç panel (`/admin`) |
| Satış payı | Teknik görüşmeler, kılavuz/AI canlı demo | Hedef listeler, demo gönderimi, CE danışmanı ilişkisi |
| Skill / ajan | `kilavuz-isle`, `ceviri-denetle`, `ceviri-denetleyici`, `guvenlik-denetleyici`, `yetki-denetleyici` | `demo-hazirla`, `aylik-rapor` |

## Klasör sahipliği (kural: sahibi olmayan sadece PR ile dokunur)

| Klasör | Sahip |
| --- | --- |
| `src/app/p/`, `src/app/c/`, `src/app/api/chat/`, `src/app/api/export/` | A |
| `src/lib/ai/`, `src/lib/manual/` | A |
| `scripts/kilavuz/`, `musteriler/` | A |
| `supabase/migrations/*_core_*` | A |
| `src/modules/viewer3d/`, `src/modules/olcum/` | B |
| `src/app/demo/`, `src/app/admin/`, `src/app/(site)/` | B |
| `scripts/demo/`, `scripts/3d/`, `demolar/`, `satis/`, `masaustu/` | B |
| `supabase/migrations/*_ext_*` | B |
| `src/app/api/track/` | B |
| `src/lib/data.ts`, `src/lib/demo-data.ts`, `src/app/error.tsx` | A |
| **Ortak:** `package.json`, lockfile, kök `layout.tsx`, `CLAUDE.md`, `.claude/`, `.mcp.json`, `.github/`, `docs/`, `src/lib/{contracts,validate,supabase,types,i18n}.ts`, `supabase/seed.sql`, `0001_init.sql`, `tests/`, `e2e/`, `playwright.config.ts`, `vitest.config.mts` | İkisi; değişiklik karşı tarafın onayıyla |

Tam, makinece okunur liste: `.github/CODEOWNERS`.

Kurallar:
- Migration dosyaları zaman damgasıyla adlandırılır (`20261207_core_products.sql`, `20261208_ext_analytics.sql`); numara çakışması olmaz. Karşı tarafın tablosunu değiştirme, istek aç.
- Bağımlılık ekleme (`npm i`) küçük ayrı PR'dır; hemen birleştirilir ki lockfile çakışmasın.
- Branch adı: `a/<konu>` veya `b/<konu>`. Her gün main'i çek (`git pull --rebase origin main`).
- Oturum başında Claude'a kulvarını söyle: "Ben A'yım" / "Ben B'yim". Claude karşı kulvarın klasörünü değiştirmeden önce durup sorar.

## Kulvarların buluştuğu yerler (sözleşmeler)

Ayrıntı `docs/sozlesmeler.md`. Üç temas noktası var; geri kalan her şey bağımsız.

1. **Slotlar:** A'nın ürün sayfası B'nin modüllerini yalnızca `src/modules/viewer3d` ve `src/modules/olcum` içindeki `index.ts` üzerinden alır. B modül hazır değilken A'nın iskeleti stub ile çalışır.
2. **Parça seçimi:** B, `onPartSelect(parcaEtiketi)` olayını verir; A bunu sohbet bağlamına koyar.
3. **Ölçüm:** A her önemli olayda `track()` çağırır; olayın tablosu ve şeması B'nindir. A sohbet kaydını `v_chat_ozet` görünümü olarak B'ye okumaya açar.

## Başlangıç (1. gün, birlikte)

Next.js iskeleti hazır (PR #1). Birlikte kısa oturum: kulvar ataması, `docs/sozlesmeler.md` onayı, CODEOWNERS etkinleştirme. Sonra ayrılıp paralel çalışılır; B, A'yı beklemeden stub'larla ilerler.

## Aşamalara göre dağılım

| Aşama | A | B |
| --- | --- | --- |
| 1. Temel | Veri modeli, kalıcı adresler, gerçek kılavuz temini, AI sağlayıcı testi | Site + alan adı, hedef firma/CE danışmanı listeleri, 3D araç zinciri denemesi |
| 2. Amiral gemisi demo | Kaynaklı AI, PDF indirme, risk uyarısı, WhatsApp aktarımı | Parçaya tıklanabilen örnek 3D model, `track()` altyapısı |
| 3. Demo hattı | Kılavuz hattını hızlandır (demo için hafif mod) | `/demo-hazirla` otomasyonu, `/demo/<firma>/<model>`, QR üretimi, toplu demo gönderim kuyruğu |
| 4. Pilotlar | Onay kilidi, dışa aktarma, revizyon geçmişi | Pilot raporu, `/admin` huni ve aylık rapor |
| 5+ | Müşteri paneli, çok dilli genişleme | 3D/AR eklenti satışı, yönetici karnesi |

## Satış-lite (saha ekibi yok)

Saha ziyareti (OSB turu) kapsam dışı. Yerine:
- **Demo kendi kendini satar:** `/demo-hazirla` bir firma için bir iş gününde demo çıkarır (B sahibi). Gönderim haftada 5 demo.
- **Haftalık satış bloğu:** Haftada 4 saat, her ortak 2 saat; takvimde sabit. Telefon takibi, mesaj gönderimi, görüşme. Gönderimi sırayla yapan ortak notu `satis/takip.csv`'ye yazar.
- **CE danışmanı kanalı:** Ayda 1 görüşme hedefi (B). Tek danışman çok müşteridir; saha ziyaretinin yerini bu tutar.
- **Kapanış:** Görüşmede demo canlı gösterilir (A teknik soruları cevaplar), teklif/sözleşme şablonu ortak.
- **Ölçü:** Gönderilen demo → görüşme → pilot oranı. Dönüşüm düşükse önce mesajı ve demo kalitesini düzelt, sonra gerekirse saha/satış desteği ekle (bkz. `docs/kararlar.md`).

## Haftalık ritim

Pazartesi 20 dk: önceki hafta, bu hafta, sözleşme değişikliği var mı. Cuma: main'e birleşmemiş dalları temizle.
