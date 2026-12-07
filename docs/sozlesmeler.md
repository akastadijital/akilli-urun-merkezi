# Kulvarlar arası sözleşmeler

İki ortağın kodu yalnızca burada tanımlı yüzeylerden birbirine dokunur. Bunları değiştirmek iki tarafın onayını ister (PR'da karşı ortak reviewer). Tipler `src/lib/contracts.ts` dosyasındadır (ortak dosya); mevcut `src/lib/types.ts` (Locale, Product…) olduğu gibi kullanılır.

## 1. Ürün sayfası slotları (A kullanır, B sağlar)

```ts
// src/modules/viewer3d/index.ts  (sahip: B)
export function Viewer3D(props: Viewer3DProps): JSX.Element | null; // 3D yoksa null, A sekmeyi gizler

// src/modules/olcum/index.ts  (sahip: B)
export function track(e: TrackEvent): void;
```

- B hazır değilken ikisi de stub'dır (`null` / boş). A'nın sayfası bu yüzden bloklanmaz.
- `track()` kişisel veri taşıyamaz (CLAUDE.md değişmez kuralı). Olay adları `analytics_events.event` kısıtıyla birebir aynıdır: `open`, `pdf_download`, `chat_question`, `chat_escalation`, `view_3d`, `view_ar`, `quote_click`. Yeni olay = B migration ile kısıtı genişletir, sonra `TrackEventName`'e eklenir.

## 2. Parça seçimi → sohbet (B'den A'ya)

B `onPartSelect(tag)` çağırır; `tag`, `parts.tag` değeridir. A bunu `ChatRequest.partContext` olarak gönderir ve yalnızca `manual_chunks.part_tag = tag` olan bölümleri öncelikli arar. Etiketler kılavuz hattında (A) `manual_chunks.part_tag` olarak üretilir, 3D parçayla (B) `parts.tag` üzerinden eşlenir. Yazım standardı: küçük harf, alt çizgi, ASCII (`basinc_sensoru`).

## 3. Veri (gerçek şema: `supabase/migrations/0001_init.sql`)

| Tablo / görünüm | Sahip | Diğer taraf |
| --- | --- | --- |
| `companies`, `products`, `manuals`, `manual_chunks`, `error_codes`, `approvals` | A | B salt okur |
| `chat_logs` (yeni, A ekler) | A | B yalnızca `v_chat_ozet` ile okur |
| `analytics_events`, `assets_3d`, `parts` | B | A yalnızca `track()` ile yazar |
| `v_chat_ozet` (yeni görünüm: tarih, ürün, locale, kaynaklı mı, handoff, risk, konu; metin yok) | A tanımlar | B rapor için okur |

- `products.id` her yerde yabancı anahtar. Şema değişikliği isteği: `docs/durum.md` "İstekler" tablosu veya GitHub issue (etiket `sozlesme`).
- `0001_init.sql` ortak başlangıçtır. Sonrası: `<zaman>_core_*.sql` (A), `<zaman>_ext_*.sql` (B).

## 4. Sohbet API cevabı (A sahibi; B `/admin` ve demo arayüzü okur)

`ChatAnswer` (`src/lib/contracts.ts`): `answer`, `sources[]`, `risk`, `handoff`. Alan eklemek serbest (geriye uyumlu); silmek veya yeniden adlandırmak sözleşme değişikliğidir.

## 5. Demo sayfası (B) ↔ çekirdek (A)

`/demo/<firma>/<model>` B'nindir ama çekirdeğin bileşenlerini (sohbet paneli, kılavuz indirme) A'nın export ettiği haliyle kullanır; kopyalamaz. A bu bileşenlerin prop imzasını değiştirirse B'ye haber verir.
