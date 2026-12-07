# Akıllı Ürün Merkezi

B2B üreticiler için tek QR'dan açılan ürün sayfası: yönetmeliğe uygun çok dilli dijital kılavuz, kaynaklı AI servis asistanı, 3D/AR ve ölçüm.

- **Yeni ortak mısın?** Claude Code'a bu depoyu ve [`BASLA.md`](BASLA.md) linkini ver; kurulumu kendisi yapar.
- Proje tanıtımı: [`docs/proje-tanitim.md`](docs/proje-tanitim.md)
- **Önce oku:** ortak bağlam [`docs/baglam.md`](docs/baglam.md), canlı durum [`docs/durum.md`](docs/durum.md)
- İş bölümü (A/B kulvarları): [`docs/kulvarlar.md`](docs/kulvarlar.md), arayüz sözleşmeleri: [`docs/sozlesmeler.md`](docs/sozlesmeler.md)
- Claude Code kurulumu (yerel ve bulut): [`KURULUM.md`](KURULUM.md)
- Proje kuralları: [`CLAUDE.md`](CLAUDE.md) · Kararlar: [`docs/kararlar.md`](docs/kararlar.md)

## Geliştirme

Node 22 gerekir (`.nvmrc`).

```
npm ci
cp .env.example .env.local   # Supabase bilgileri boşsa örnek veriyle çalışır
npm run dev                  # http://localhost:3000/p/pk-200
```

| Komut | Ne yapar |
| --- | --- |
| `npm run check` | lint + tür denetimi + birim ve veritabanı testleri (PR öncesi zorunlu) |
| `npm test` | Vitest: doğrulayıcılar, API'ler, migration + RLS testi (PGlite) |
| `npm run test:e2e` | Playwright, telefon (375px). İlk kez: `npx playwright install chromium` |
| `npm run build` | Üretim derlemesi |

CI (`.github/workflows/ci.yml`) her PR'da bunların hepsini çalıştırır.

## Veri

Şema: `supabase/migrations/` (sırayla). Örnek veri: `supabase/seed.sql`. Supabase kurulumu adım adım: [`KURULUM.md`](KURULUM.md) "Supabase geliştirme projesi".

## Klasörler

| Klasör | Sahip |
| --- | --- |
| `src/app/p`, `src/app/c`, `src/app/api/chat`, `src/lib/data.ts` | A (çekirdek) |
| `src/modules/*`, `src/app/api/track`, `scripts/demo`, `scripts/3d` | B (deneyim ve büyüme) |
| `src/lib/contracts.ts`, `src/lib/validate.ts`, `docs/`, `tests/`, `e2e/` | ortak |

Tam liste: [`docs/kulvarlar.md`](docs/kulvarlar.md).
