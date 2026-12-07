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

## Ortak A: şu an
| Konu | Durum | Not |
| --- | --- | --- |
| 1. Gerçek RAG: `/api/chat` | **bitti (PR a/rag-chat)**, kalan: sohbet arayüzü, gerçek veriyle/LLM ile canlı deneme | Sağlayıcıdan bağımsız çekirdek `src/lib/ai/`: arama (sözcük + hata kodu + parça bağlamı), risk, kaynak doğrulama, hız sınırı, `chat_logs` (yalnızca konu). Gerçek veride `SUPABASE_SERVICE_ROLE_KEY` gerekir; LLM için `ANTHROPIC_API_KEY` (yoksa kılavuz alıntısı) |
| 2. AI sağlayıcı testi (20 soru, Claude vs Gemini) | sırada | karar `docs/kararlar.md`; gerçek kılavuz gerekir |
| 3. Gerçek kılavuz temini | **test kılavuzu işlendi** (Prusa MINI+, PR a/prusa-test-kilavuzu), gerçek müşteri kılavuzu hâlâ bekleniyor | Prusa MINI+ el kitabı (55 s, İngilizce) paketlendi: 117 parça, 22 soru, hepsi geçiyor; rapor `musteriler/prusa/mini/islenmis/rapor.md`. PDF özel depoda `testverisi/prusa-mini/` (© Prusa, depo public olursa sil). Hat: `docs/kilavuz-paketi.md`. Eksik: tanıdık üreticiden gerçek kılavuz PDF'i |
| 4. Onay kilidi (`approvals`) ve PDF/HTML dışa aktarma | **bitti (PR a/onay-kilidi-export)**; canlı Supabase'e migration `20261207140000` uygulanmalı | DB tetikleyicisi: onaysız kılavuz `published` olamaz, yayındaki onay kaydı değişmez. `GET /api/export?slug&locale&format=html|pdf`: html = onaylı kılavuzun tek dosyalık HTML'i; pdf = üreticinin PDF'ine (`manuals.pdf_url`) yönlendirme. Ürün sayfasında "HTML olarak indir" bağlantısı |

## Ortak B: şu an
| Konu | Durum | Not |
| --- | --- | --- |
| 0. Ortak kurulum (BASLA.md) | tamam, 2026-12-07 | Windows, Node 24; `npm run check` ve `test:e2e` yeşil; Supabase publishable anahtar, pluginler ve Supabase MCP girişi tamam |
| 1. `Viewer3D` stub → `<model-viewer>` parça seçici (`onPartSelect`) | PR'da (b/viewer3d-parca-secici) | Dokunarak ve listeden seçim, vurgu, `view_3d`/`view_ar` ölçümü; örnek GLB 7 KB (`scripts/3d/ornek-model.mjs`); demo: `/demo/ornek-makine/pk-200` |
| 2. Ölçüm: `view_3d`, `view_ar`, `quote_click` olaylarını bağla; `/admin` huni taslağı | sırada | `src/modules/olcum/`, `src/app/admin/` |
| 3. Tanıtım sitesi + alan adı / marka adı kararı | PR'da (b/tanitim-sitesi); **marka/alan adı ve satış iletişimi kararı bekliyor** | `/`: tip etiketi hero (gerçek QR → `/p/pk-200`), sorun, E-14 senaryosu, süreç, 2023/1230 şartları, paketler (fiyatsız), SSS; robots/sitemap. Marka ve iletişim tek dosyada: `src/app/(site)/site.ts`. Üretimde `SITE_URL` gerekir |
| 5. 3D araç zinciri (aşama 1) | **PR'da** (b/3d-arac-zinciri, bağımlılık #24) | `npm run 3d -- denetle/hazirla`: malzeme adı = parça etiketi denetimi, parts.tag karşılaştırma, quantize + isteğe bağlı sadeleştirme, 5 MB sınırı. Rehber `scripts/3d/README.md`. Gerçek müşteri modeliyle henüz denenmedi |
| 4. `/demo-hazirla` hattı: ilk hedef firma listesi | sırada | `satis/takip.csv` |

## İstekler (karşı kulvardan)
| Tarih | Kimden → Kime | İstek | Durum |
| --- | --- | --- | --- |
| 2026-12-07 | B → A | `/p/[slug]`'da `Viewer3D`'i, sohbet paneliyle birlikte saran istemci bileşenine al ve `onPartSelect` ver (sözleşme bölüm 1). Sayfa şu an yalnızca `product.model3dUrl` doluysa çiziyor; Viewer3D modeli kendisi `assets_3d`'den getiriyor, bu koşul `assets_3d` kaydına bağlanabilir | **yapıldı** (PR #13: `ProductAssistant`, 3D + sohbet, onPartSelect → partContext). Gerçek veride `model3dUrl` koşulu: **karar verildi** (kararlar.md): kaynak `assets_3d`, `model_3d_url` aynı GLB'yi gösteren işaret; seed ikisini de yazar (PR b/ornek-3d-veri) |
| 2026-12-07 | A → B | Demo sayfasına (`/demo/<firma>/<model>`) sohbet paneli ekle: `import { ChatPanel } from "@/app/p/_components/ChatPanel"` (props: productSlug, locale, partContext, partLabel, onClearPart, serviceHref; örnek: `ProductAssistant.tsx`). ProductAssistant parça etiketi için `viewer3d/katalog.ts` 'modelGetir'i okuyor; `onPartSelect(tag, label)` verirsen sadeleştiririm | açık |

## Engeller / bekleyen
- Gerçek kılavuz (tanıdık üretici) henüz yok
- AI sağlayıcı testi (20 soru) yapılmadı
- Embedding araması (model kararı açık) sonra; şimdilik sözcük araması. Gerçek veride /api/chat için SUPABASE_SERVICE_ROLE_KEY gerekir
- `view_3d`, `view_ar`, `quote_click`, `chat_question`, `chat_escalation` olayları ilgili özellikler yazılınca bağlanacak

## Bitti
- 2026-12-07 Onay kilidi (DB tetikleyicisi + seed onayı + 5 test) ve `/api/export` (HTML + PDF yönlendirme; yalnızca yayınlı+onaylı kılavuz); ürün sayfasında HTML indirme; 375px e2e
- 2026-12-07 Gerçek kılavuz metniyle test: Prusa MINI+ paketi (117 parça, 22 soru); arama düzeltmeleri (başlıkta nadir tek sözcük, genişletilmiş durak sözcükler); risk sözlüğü EN/TR/DE genişledi
- 2026-12-07 Kılavuz hattı: paket JSON biçimi, doğrulayıcı (risk/sayfa/etiket denetimi), taslak→onay→yayın SQL (approvals zorunlu), tekrar kullanılabilir kalite testi, örnek paket; 17 yeni test
- 2026-12-07 Ürün sayfasında servis asistanı arayüzü (ChatPanel + ProductAssistant): risk kırmızı uyarı, kaynak sayfa, servise aktarma, chat_question/chat_escalation olayları, 3D parça seçimi → partContext; 375px e2e (4 test)
- 2026-12-07 /api/chat gerçek RAG: onaylı parçalardan kaynak sayfalı cevap, uydurmaz (handoff), risk uyarısı, hız sınırı, konu bazlı kayıt; 19 yeni test
- 2026-12-07 BASLA.md: yeni ortağın Claude'u için uçtan uca kurulum rehberi
- 2026-12-07 Supabase güvenlik sertleştirmesi (canlıya uygulandı; migration 130000/130100). Not: analytics_events spam riski için sunucu tarafı hız sınırı sonra (A/B ortak)
- 2026-12-07 Proje kiti kuruldu, kulvarlar ve sözleşmeler yazıldı
- 2026-12-07 Uygulama iskeleti birleşti (PR #1)
- 2026-12-07 Supabase geliştirme projesi kuruldu, migration'lar uygulandı, RLS gerçek veritabanında sınandı
- 2026-12-07 Temel tamamlandı: sözleşmeler, ölçüm hattı, chat iskeleti, DB testleri, e2e, CI
