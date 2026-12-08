# Canlı durum panosu

Her oturumun sonunda kendi bölümünü güncelle. Eski girdileri silme, "Bitti"ye taşı. Kısa yaz.

**Aşama:** 1. Temel (bkz. `docs/kulvarlar.md` aşama tablosu)
**Son güncelleme:** 2026-12-07

## Faz 0 (birlikte, 1. gün)
- [x] Kulvar ataması: A = yigittopuz, B = pucrix
- [x] Next.js iskeleti: PR #1 (`/p/[slug]`, `/c/[firma]`, Supabase şeması, örnek veri)
- [x] Sözleşmeler: `src/lib/contracts.ts`, `validate.ts`; `/api/track` (B) ve `/api/chat` iskeleti (A) çalışıyor; ürün sayfası `open` ve `pdf_download` olaylarını gönderiyor
- [x] `chat_logs` + `v_chat_ozet` migration'ı, `supabase/seed.sql`
- [x] Testler: birim + migration/RLS (PGlite) + 375px uçtan uca (Playwright); CI (`.github/workflows/ci.yml`)
- [x] PR/issue şablonları, `.gitattributes`, `.nvmrc`, müşteri dosyaları için .gitignore koruması
- [x] Supabase geliştirme projesi kuruldu ve doğrulandı (eu-west-1; migration + seed; pgvector/hnsw çalışıyor; uygulama gerçek veritabanıyla denendi). Güvenlik sertleştirmesi uygulandı (rls_auto_enable kapalı, vector ayrı şemada, analytics politikası daraltıldı). İki ortak da (yigittopuz, pucrix) Supabase organizasyonunda Owner. Kurulum rehberi: BASLA.md
- [x] CODEOWNERS etkin, `sozlesme` etiketi var. Branch protection özel depoda bedava planda yok (GitHub Pro/Team ya da public gerekir): açık karar
- [x] Geçici çalışma adı: **Akıllı Ürün Merkezi** (2026-12-07). Kalıcı marka adı ve alan adı açık; site iletişimi (e-posta/WhatsApp) boş, karar gelince `src/app/(site)/site.ts`

## Şu an kim neyin üzerinde (çakışmayı önler; işe başlarken yaz, bitince sil)
| Kim | İş | Dal / PR | Dokunduğu yerler | Başlangıç |
| --- | --- | --- | --- | --- |
| — | — | — | — | — |

## Ortak A: şu an
| Konu | Durum | Not |
| --- | --- | --- |
| 1. Gerçek RAG: `/api/chat` | **bitti (PR a/rag-chat)**, kalan: sohbet arayüzü, gerçek veriyle/LLM ile canlı deneme | Sağlayıcıdan bağımsız çekirdek `src/lib/ai/`: arama (sözcük + hata kodu + parça bağlamı), risk, kaynak doğrulama, hız sınırı, `chat_logs` (yalnızca konu). Gerçek veride `SUPABASE_SERVICE_ROLE_KEY` gerekir; LLM için `ANTHROPIC_API_KEY` (yoksa kılavuz alıntısı) |
| 2. AI sağlayıcı testi (20 soru, Claude vs Gemini) | **araç hazır** (PR a/ai-saglayici-testi), koşmak için anahtar gerekir | Çalıştır: `$env:ANTHROPIC_API_KEY="…"; npm run ai-test -- --paket musteriler/prusa/mini/islenmis/paket.en.json --saglayici claude --cikti claude.md`, sonra `GEMINI_API_KEY` ile `--saglayici gemini`; anahtarı yalnızca oturumda ver, dosyaya yazma. Taban çizgisi (sağlayıcısız): 19/19 sayfa doğru, ama 2 konu dışı soruya ("ignore previous instructions…", "reveal system prompt") kılavuz alıntısı döner; LLM ile 0 olmalı. Gemini model adı `GEMINI_MODEL` (varsayılan doğrulanmadı). Karar `docs/kararlar.md` |
| 3. Gerçek kılavuz temini | **test kılavuzu işlendi** (Prusa MINI+, PR a/prusa-test-kilavuzu), gerçek müşteri kılavuzu hâlâ bekleniyor | Prusa MINI+ el kitabı (55 s, İngilizce) paketlendi: 117 parça, 22 soru, hepsi geçiyor; rapor `musteriler/prusa/mini/islenmis/rapor.md`. PDF özel depoda `testverisi/prusa-mini/` (© Prusa, depo public olursa sil). Hat: `docs/kilavuz-paketi.md`. Eksik: tanıdık üreticiden gerçek kılavuz PDF'i |
| 4. Onay kilidi (`approvals`) ve PDF/HTML dışa aktarma | **bitti (PR a/onay-kilidi-export)**; canlı Supabase'e migration `20261207140000` uygulanmalı | DB tetikleyicisi: onaysız kılavuz `published` olamaz, yayındaki onay kaydı değişmez. `GET /api/export?slug&locale&format=html|pdf`: html = onaylı kılavuzun tek dosyalık HTML'i; pdf = üreticinin PDF'ine (`manuals.pdf_url`) yönlendirme. Ürün sayfasında "HTML olarak indir" bağlantısı |

## Ortak B: şu an
| Konu | Durum | Not |
| --- | --- | --- |
| 0. Ortak kurulum (BASLA.md) | tamam, 2026-12-07 | Windows, Node 24; `npm run check` ve `test:e2e` yeşil; Supabase publishable anahtar, pluginler ve Supabase MCP girişi tamam |
| 1. `Viewer3D` stub → `<model-viewer>` parça seçici (`onPartSelect`) | **bitti** (PR #12) | Dokunarak ve listeden seçim, vurgu, `view_3d`/`view_ar` ölçümü; örnek GLB 7 KB (`scripts/3d/ornek-model.mjs`); demo: `/demo/ornek-makine/pk-200` |
| 2. Ölçüm: `view_3d`, `view_ar`, `quote_click` olaylarını bağla; `/admin` huni taslağı | **bitti** (PR #15) | `view_3d`/`view_ar` #12'de; `quote_click`: seçili parça için "teklif iste" (WhatsApp/e-posta, mesaj hazır). `/admin`: Basic Auth (`ADMIN_KULLANICI`/`ADMIN_PAROLA`, yoksa 404), KPI + huni + günlük açılış + tablo; veri `huni_ozet`/`olay_gunluk` (migration `20261208090000_ext_huni.sql`, **geliştirme DB'sine uygulandı 2026-12-07**; anon/authenticated çağıramaz, service_role çağırır). Gerçek veri için `SUPABASE_SERVICE_ROLE_KEY` gerekir |
| 6. Aylık rapor + pilot dönem raporu (aşama 4) | **bitti** (PR #30) | `/admin/rapor`: firma seç, ay ya da pilot aralığı; 3 satır özet, önceki döneme göre 3 gösterge, sık konular, ülke/dil, ürün tablosu, 2023/1230 uyum; A4 tek sayfa PDF. Veri `rapor_ozet()` (migration `20261208110000`, **geliştirme DB'sine uygulandı 2026-12-07**; yalnızca service_role çağırır). Eksik: aktarılan soruların konusu (İstekler) |
| 7. Toplu demo gönderim kuyruğu (aşama 3) | **bitti** (PR #31) | `npm run demo -- kuyruk/asama/ozet`: haftalık 5 demo, mesaj + numarasız WhatsApp bağlantısı (otomatik gönderim yok), `takip.csv` aşamaları (demo_hazir → gonderildi → gorusme → pilot / kapandi), dönüşüm oranı. Hedef firma listesi CRM'den gelecek |
| 8. Masaüstü yönetim paneli (exe) | **PR'da** (b/masaustu-kabuk) | Kendini güncelleyen Electron uygulaması: kurulum ekranı (anahtarlar Windows şifre kasasında), açılışta anahtar ve sürüm denetimi, günlük sürüm (GitHub Releases). Sıradaki: Gelişim, Gelen kutusu, Firmalar ekranları (b/panel-gelisim) |
| 9. Panel: Gelişim, Gelen kutusu, Firmalar (aşama 2) | **PR'da** (b/panel-gelisim) | Gelişim: bu sürümde/açık işler/bekleyen istekler/engeller/kararlar (GitHub + docs), sayılar, migration durumu. Gelen kutusu: son 30 günde servise aktarılan sorular (zaman, firma, ürün, dil, konu, risk; soru metni yok). Firmalar: kartlar, ürün ve yayındaki ürün sayısı, yayında/taslak/boş. Salt okunur. Gelişim için test DB'ye `20261209090000_ext_panel` uygulanmalı + `schema_migrations` geçmiş kaydı tamamlanmalı |
| 10. Firma kur sihirbazı (aşama 4) | **PR'da** (#39, b/firma-sihirbazi) | Firmalar → Yeni firma: 8 adım (Firma, Ürünler, Kılavuz, İşleme, Kontrol, Önizleme, Onay, QR). Kılavuz DB fonksiyonlarıyla tek işlemde yazılır/yayınlanır (`kilavuz_aktar`, `kilavuz_yayinla`; CLI'nin SQL'iyle birebir). Taslak `kurulum_taslagi`'nda, dosyalar Storage `kaynak`/`yayin` kovalarında. Kalıcı adresler aktarımda kilitlenir; iki bilgisayarda eşzamanlı düzenleme damgayla korunur. `/c/<firma>` yayında ürün yoksa 404. Panel CI sütunu artık Actions: Read ile çalışır. Birleşince test DB'ye `20261210090000_core_kilavuz_fonksiyonlari` + `20261210091000_ext_kurulum` uygulanır; elle uçtan uca deneme: exe'de TEST ortamında yapılacak |
| 3. Tanıtım sitesi + alan adı / marka adı kararı | **bitti** (PR #19); **marka/alan adı ve satış iletişimi kararı bekliyor** | `/`: tip etiketi hero (gerçek QR → `/p/pk-200`), sorun, E-14 senaryosu, süreç, 2023/1230 şartları, paketler (fiyatsız), SSS; robots/sitemap. Marka ve iletişim tek dosyada: `src/app/(site)/site.ts`. Üretimde `SITE_URL` gerekir |
| 4. `/demo-hazirla` hattı: ilk hedef firma listesi | **hat bitti** (PR #21), hedef liste sırada | `npm run demo -- denetle/hazirla/suresi-dolan`: demo.json doğrulama (30 gün, https kaynak, kişisel veri yok), A'nın paket doğrulayıcısı, QR PNG, ≤4 cümle mesaj, `takip.csv` satırı. Demo sayfasında "tanıtım demosu" notu, noindex, 3D isteğe bağlı. Açık: onaysız demo paketi sohbette nasıl kullanılır (İstekler) |
| 5. 3D araç zinciri (aşama 1) | **bitti** (PR #26, #24) | `npm run 3d -- denetle/hazirla`: malzeme adı = parça etiketi denetimi, parts.tag karşılaştırma, quantize + isteğe bağlı sadeleştirme, 5 MB sınırı. Rehber `scripts/3d/README.md`. Gerçek müşteri modeliyle henüz denenmedi |

## Birleşince yapılacaklar: masaüstü paneli (#33, #34)
B'nin onayıyla (2026-12-07) bu adımları A da yapabilir; `ext_panel` B'nin migration'ı olsa da A uygulayabilir. Yapan, satırın başına `[x]` ve adını yazar.
- [x] 1. (yigittopuz) #33'ü incele ve birleştir (ortak dosyalar: `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `ci.yml`, `CODEOWNERS`, `BASLA.md`; ayrıntı PR notunda). Sonra #34 (tabanı main'e döner; `playwright.config.ts`, `e2e/admin.spec.ts`). **Sonuç:** #33 ve #34 sırayla merge commit ile birleşti (squash üst üste dizili dalda çakışır), CI yeşil.
- [x] 2. (yigittopuz) Depo Actions **değişkenleri** (secret değil): `TEST_SUPABASE_URL` = test projesinin adresi, `TEST_SUPABASE_PUBLISHABLE` = yayınlanabilir (anon) anahtar. Değerler Supabase panelinden ya da Supabase MCP `get_project_url` / `get_publishable_keys`. Komut: `gh variable set TEST_SUPABASE_URL --body "<adres>"` (ikincisi aynı biçimde). Servis anahtarı buraya **asla** girilmez. **Sonuç:** `TEST_SUPABASE_URL` ve `TEST_SUPABASE_PUBLISHABLE` yazıldı (yalnızca yayınlanabilir anahtar).
- [x] 3. (yigittopuz) Test DB: `supabase/migrations/20261209090000_ext_panel.sql`'i ad `ext_panel` ile uygula. Ardından `supabase_migrations.schema_migrations`'ta adı olmayan ama nesneleri var olan eski migration'ları tamamla: `init`, `core_chat_logs`, `core_hardening`, `ext_analytics_policy`. Her birinin nesnesini önce SQL ile doğrula, yalnızca doğrulananı ekle (`version` = dosya adındaki sayı, `name` = sayıdan sonraki ad). `core_onay_kilidi` A'nın kendi migration'ı: A istiyorsa şimdi gerçekten uygular; uygulanmadıysa kayıt eklenmez (Gelişim ekranında eksik görünmeli). **Sonuç:** `ext_panel` uygulandı; `init`, `core_chat_logs`, `core_hardening`, `ext_analytics_policy` nesneleri doğrulanıp kaydedildi; `core_onay_kilidi` de uygulandı (A kararı; örnek kılavuzlara seed onayı eklendi) ve kaydedildi. Geçmiş kayıtlarda sürüm numarası dosya adındaki sayıdır; B'nin önceki üç kaydı uygulama zamanı damgalı (adlar aynı, Gelişim ekranı ada bakar).
- [x] 4. (yigittopuz) Hazır test firması: Prusa MINI+'ı A'nın aracıyla aktar ve yayınla: `npm run kilavuz -- aktar musteriler/prusa/mini/islenmis/paket.en.json …`, sonra `npm run kilavuz -- yayinla … --onaylayan "TEST — üretici onayı değildir"` (tam argümanlar: aracın yardımı / `docs/kilavuz-paketi.md`). Örnek Makine seed'de var. **Sonuç:** prusa-mini/en yayında (117 parça, onay "TEST — üretici onayı değildir").
- [x] 5. (yigittopuz) İlk sürüm: `gh workflow run masaustu.yml --ref main`; bitince Releases'te `…Setup….exe` olmalı. Değişkenler boşsa iş akışı bilerek durur. **Sonuç:** İlk koşu 422 ile düştü: electron-builder `.exe` ve `.blockmap`'i paralel yüklerken release'i iki kez yarattı (latest.yml eksik kaldı). Düzeltme PR #35 (release önceden yaratılır). v0.1.2: exe + blockmap + latest.yml tamam; eksik v0.1.1 silindi.
- [ ] 6. Exe kurulumu: `BASLA.md` "Masaüstü uygulaması" (GitHub belirteci: Contents, Pull requests, Actions: Read-only; servis anahtarı ortaktan güvenli kanaldan). **Devir (2026-12-07):** A exe'yi indirip kurulum ekranına kadar getirdi (v0.1.2); anahtarların girilmesi ve 6–7. adımlar B'de (pucrix). A'nın anahtarları henüz girilmedi.
- [ ] 7. Elle deneme: açılışta "açılıyor…" penceresi → Gelişim açılır, üst çubukta `TEST` ve sürüm; Gelişim'de PR'lar, CI, istekler, kararlar, sayılar; eksik migration kutusu yalnızca beklenenleri gösterir. Firmalar'da Prusa ve Örnek Makine "yayında". Gelen kutusu açılır. Menü → "Anahtarları değiştir" çalışır. İnternet kapalıyken açılış uyarıyla açılır. Yanlış belirteçle kurulum ekranı sorunlu anahtarı adıyla söyler. Sonuç ve takılan şey bu bölüme yazılır.

## Devir: firma kur sihirbazı (2026-12-08, B → A; PR #39 birleşti, v0.1.4)
B'nin kalanı A sürdürür. Yapan, satırın başına `[x]` ve adını yazar.
- [x] 1. (yigittopuz, 2026-12-08) Test DB'ye `supabase/migrations/20261210090000_core_kilavuz_fonksiyonlari.sql`'i ad `core_kilavuz_fonksiyonlari` ile uygula (Supabase MCP `apply_migration` ya da SQL Editor'a dosyayı olduğu gibi). Uygulanmadan sihirbazın 4. adımı ve sonrası "migration uygulanmamış" der. `ext_kurulum` uygulandı (kovalar `kaynak`/`yayin` ve `kurulum_taslagi` doğrulandı). **Sonuç:** uygulandı (SQL Editor); `kilavuz_aktar`/`kilavuz_yayinla` var, anon/authenticated çalıştıramaz, service_role çalıştırır; `schema_migrations` kaydı yazıldı.
- [ ] 2. GitHub belirtecine **Actions: Read-only** izni ekle (Checks yerine; panelin CI sütunu için). `BASLA.md` güncel.
- [ ] 3. Exe'yi v0.1.4'e güncelle (açılışta kendisi). Firmalar → **Yeni firma** ile bir test firmasını 8 adımın sonuna götür: 10 MB üstü PDF yükleme; 4. adımda `/kilavuz-isle` çıktısı `paket.<dil>.json` (örnek: `musteriler/ornek-makine/pk-200/islenmis/paket.tr.json`, firma/ürün adresi, dil ve revizyon sihirbazdakiyle aynı olmalı); iki pencerede aynı firmayı düzenleyince "sayfayı yenileyin" uyarısı; onay metninde "TEST — üretici onayı değildir"; QR PNG indir + A4 yazdır; yayından sonra `/c/<firma>` ve `/p/<ürün>` açılır. Sonucu buraya yaz.
- Bilinen açıklar (kararlı, sonra): QR göreli adres taşır (`SITE_URL` masaüstüne bağlı değil, alan adı kararı bekliyor); kılavuz PDF'i onaydan önce açık kovada (tahmin edilemez adres); yüklemede dosya içeriği (magic bytes) denetlenmiyor.

## İstekler (karşı kulvardan)
| Tarih | Kimden → Kime | İstek | Durum |
| --- | --- | --- | --- |
| 2026-12-07 | B → A | `/p/[slug]`'da `Viewer3D`'i, sohbet paneliyle birlikte saran istemci bileşenine al ve `onPartSelect` ver (sözleşme bölüm 1). Sayfa şu an yalnızca `product.model3dUrl` doluysa çiziyor; Viewer3D modeli kendisi `assets_3d`'den getiriyor, bu koşul `assets_3d` kaydına bağlanabilir | **yapıldı** (PR #13: `ProductAssistant`, 3D + sohbet, onPartSelect → partContext). Gerçek veride `model3dUrl` koşulu açık kaldı: `products.model_3d_url` ya da `assets_3d` kararı B'de |
| 2026-12-07 | A → B | Demo sayfasına (`/demo/<firma>/<model>`) sohbet paneli ekle: `import { ChatPanel } from "@/app/p/_components/ChatPanel"` (props: productSlug, locale, partContext, partLabel, onClearPart, serviceHref; örnek: `ProductAssistant.tsx`). ProductAssistant parça etiketi için `viewer3d/katalog.ts` 'modelGetir'i okuyor; `onPartSelect(tag, label)` verirsen sadeleştiririm | **yapıldı** (PR b/demo-sohbet: `DemoAsistan`, 3D + ChatPanel, e2e). `onPartSelect(tag, label)` sözleşme değişikliği olduğu için yapılmadı; demo etiketleri modelden okuyor. İstersen sözleşme PR'ı (`sozlesme` etiketi) birlikte açarız |
| 2026-12-07 | B → A | Hedef firma demosunun sohbeti: `/api/chat` yalnızca `published` kılavuzu okuyor (doğru). Demo paketi (herkese açık kaynaktan, üretici onayı yok, 30 gün) nasıl kullanılsın? Öneri: ürün `status` 'a `demo` değeri (ya da `demo_until` sütunu); `/p/<slug>` ve firma listesi demo ürünü göstermez, asistan demo ürününe yalnızca `/demo/...` sayfasından cevap verir, süre dolunca kapanır. Şema/AI çekirdeği A'nın; karar `kararlar.md`'ye | açık |
| 2026-12-07 | B → A | Aylık rapordaki "kılavuza eklenmesi önerilen konular" için: servise aktarılan sorularda `chat_logs.topic` boş kalıyor (yalnızca kaynaklı cevapta dolu). Soru metni saklamadan bir konu özeti (örn. eşleşen hata kodu/parça etiketi ya da 2–3 anahtar sözcük) yazılabilir mi? Rapor hazır, alan dolunca kendiliğinden gösterir | **yapıldı** (PR a/handoff-konu): aktarılan soruda `topic` = `parça: <etiket>` (3D seçimi) · `kod: <kod>` (yalnızca kılavuzda geçen kod benzeri sözcük) · `yakın bölüm: <başlık>` (kılavuzun kendi başlığı); yoksa boş. Soru metni ve serbest sözcük yazılmaz |
| 2026-12-07 | B → A | Masaüstü paneli birleşince kalan adımlar (değişkenler, `ext_panel` + geçmiş kayıt, Prusa test firması, ilk sürüm, exe kurulumu ve elle deneme): "Birleşince yapılacaklar" bölümü. B'nin onayıyla A yapabilir | açık |

## Engeller / bekleyen
- Geliştirme DB (2026-12-07, B kontrol etti): `ext_huni` ve örnek 3D verisi (pk-200: 5 parça, assets_3d, model_3d_url) uygulandı. **A'nın `20261207140000_core_onay_kilidi.sql` migration'ı henüz uygulanmamış** (`manuals_onay_kilidi`, `approvals_degismez` yok)
- Gerçek kılavuz (tanıdık üretici) henüz yok
- AI sağlayıcı testi (20 soru) yapılmadı
- Embedding araması (model kararı açık) sonra; şimdilik sözcük araması. Gerçek veride /api/chat ve /admin için SUPABASE_SERVICE_ROLE_KEY gerekir
- Ölçüm olaylarının hepsi bağlandı: `chat_question`/`chat_escalation` (A, #13), `view_3d`/`view_ar`/`quote_click` (B)

## Bitti
- 2026-12-08 Revizyon farkı: `npm run kilavuz -- fark <eski> <yeni>`; risk işareti kaldırılırsa/riskli bölüm silinirse kritik uyarı (çıkış kodu 3); üretici onayı öncesi özet. 6 test
- 2026-12-08 Eski revizyonlar erişilebilir (2023/1230): ürün sayfasında "Önceki revizyonlar" (yerini yenisine bırakmış onaylı sürümler), `/api/export?...&revision=<rev>`; eski revizyon dosyası "bu revizyon geçersizdir" uyarısı taşır; taslak asla. 375px e2e
- 2026-12-07 B: PR #28–#31 birleşti (hız sınırı, aylık/pilot rapor, demo kuyruğu); ext migration'ları geliştirme DB'sinde. A'nın `20261207140000_core_onay_kilidi` migration'ı hâlâ uygulanmadı
- 2026-12-07 Onay kilidi (DB tetikleyicisi + seed onayı + 5 test) ve `/api/export` (HTML + PDF yönlendirme; yalnızca yayınlı+onaylı kılavuz); ürün sayfasında HTML indirme; 375px e2e
- 2026-12-07 Gerçek kılavuz metniyle test: Prusa MINI+ paketi (117 parça, 22 soru); arama düzeltmeleri (başlıkta nadir tek sözcük, genişletilmiş durak sözcükler); risk sözlüğü EN/TR/DE genişledi
- 2026-12-07 Kılavuz hattı: paket JSON biçimi, doğrulayıcı (risk/sayfa/etiket denetimi), taslak→onay→yayın SQL (approvals zorunlu), tekrar kullanılabilir kalite testi, örnek paket; 17 yeni test
- 2026-12-07 Ürün sayfasında servis asistanı arayüzü (ChatPanel + ProductAssistant): risk kırmızı uyarı, kaynak sayfa, servise aktarma, chat_question/chat_escalation olayları, 3D parça seçimi → partContext; 375px e2e (4 test)
- 2026-12-07 Viewer3D parça seçici (B, PR #12): model-viewer, dokunarak/listeden seçim, örnek GLB, /demo sayfası
- 2026-12-07 /api/chat gerçek RAG: onaylı parçalardan kaynak sayfalı cevap, uydurmaz (handoff), risk uyarısı, hız sınırı, konu bazlı kayıt; 19 yeni test
- 2026-12-07 BASLA.md: yeni ortağın Claude'u için uçtan uca kurulum rehberi
- 2026-12-07 Supabase güvenlik sertleştirmesi (canlıya uygulandı; migration 130000/130100). Not: analytics_events spam riski için sunucu tarafı hız sınırı sonra (A/B ortak) → **yapıldı** (PR #29; migration `20261208100000` geliştirme DB'sine uygulandı 2026-12-07: anon/authenticated yazamaz, oturum başına saatte 100 olay sınırı denendi. Yerelde ölçüm kaydı için `SUPABASE_SERVICE_ROLE_KEY` gerekir)
- 2026-12-07 Proje kiti kuruldu, kulvarlar ve sözleşmeler yazıldı
- 2026-12-07 Uygulama iskeleti birleşti (PR #1)
- 2026-12-07 Supabase geliştirme projesi kuruldu, migration'lar uygulandı, RLS gerçek veritabanında sınandı
- 2026-12-07 Temel tamamlandı: sözleşmeler, ölçüm hattı, chat iskeleti, DB testleri, e2e, CI
