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
- [x] Supabase geliştirme projesi kuruldu ve doğrulandı (eu-west-1; migration + seed; pgvector/hnsw çalışıyor; uygulama gerçek veritabanıyla denendi). Güvenlik sertleştirmesi uygulandı (rls_auto_enable kapalı, vector ayrı şemada, analytics politikası daraltıldı). Diğer ortak (GitHub: pucrix) Supabase organizasyonuna Developer olarak davet edildi (2026-12-07); kabul bekleniyor. Kurulum rehberi: BASLA.md
- [x] CODEOWNERS etkin, `sozlesme` etiketi var. Branch protection özel depoda bedava planda yok (GitHub Pro/Team ya da public gerekir): açık karar
- [ ] Marka adı / alan adı kararı ya da geçici çalışma adı

## Ortak A: şu an
| Konu | Durum | Not |
| --- | --- | --- |
| 1. Gerçek RAG: `/api/chat` iskeletini onaylı kılavuz parçalarından cevaba çevir (kaynak sayfa, uydurma yok, risk → kırmızı uyarı) | sırada | `src/lib/ai/`; `chat_logs` yazımı servis rolüyle; hız sınırı |
| 2. AI sağlayıcı testi (20 soru, Claude vs Gemini) | sırada | karar `docs/kararlar.md`; gerçek kılavuz gerekir |
| 3. Gerçek kılavuz temini (tanıdık üretici) | sırada | `/kilavuz-isle` ile işlenir; kaynak PDF commit edilmez |
| 4. Onay kilidi (`approvals`) ve PDF/HTML dışa aktarma | sırada | `/api/export` |

## Ortak B: şu an
| Konu | Durum | Not |
| --- | --- | --- |
| 0. Ortak kurulum (BASLA.md) | tamam, 2026-12-07 | Windows, Node 24; `npm run check` ve `test:e2e` yeşil. Supabase publishable anahtar ve pluginler bekliyor |
| 1. `Viewer3D` stub → `<model-viewer>` parça seçici (`onPartSelect`) | sırada | `src/modules/viewer3d/`; 3D dosya <5 MB; örnek model |
| 2. Ölçüm: `view_3d`, `view_ar`, `quote_click` olaylarını bağla; `/admin` huni taslağı | sırada | `src/modules/olcum/`, `src/app/admin/` |
| 3. Tanıtım sitesi + alan adı / marka adı kararı | sırada | `src/app/(site)/` |
| 4. `/demo-hazirla` hattı: ilk hedef firma listesi | sırada | `satis/takip.csv` |

## İstekler (karşı kulvardan)
| Tarih | Kimden → Kime | İstek | Durum |
| --- | --- | --- | --- |
| | | | |

## Engeller / bekleyen
- Gerçek kılavuz (tanıdık üretici) henüz yok
- AI sağlayıcı testi (20 soru) yapılmadı
- `/api/chat` iskelet: gerçek RAG, hız sınırı ve `chat_logs` yazımı (servis rolü istemcisi) A'nın ilk işi
- `view_3d`, `view_ar`, `quote_click`, `chat_question`, `chat_escalation` olayları ilgili özellikler yazılınca bağlanacak

## Bitti
- 2026-12-07 BASLA.md: yeni ortağın Claude'u için uçtan uca kurulum rehberi
- 2026-12-07 Supabase güvenlik sertleştirmesi (canlıya uygulandı; migration 130000/130100). Not: analytics_events spam riski için sunucu tarafı hız sınırı sonra (A/B ortak)
- 2026-12-07 Proje kiti kuruldu, kulvarlar ve sözleşmeler yazıldı
- 2026-12-07 Uygulama iskeleti birleşti (PR #1)
- 2026-12-07 Supabase geliştirme projesi kuruldu, migration'lar uygulandı, RLS gerçek veritabanında sınandı
- 2026-12-07 Temel tamamlandı: sözleşmeler, ölçüm hattı, chat iskeleti, DB testleri, e2e, CI
