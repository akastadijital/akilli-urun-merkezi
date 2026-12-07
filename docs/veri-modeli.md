# Veri modeli

Tek doğru kaynak: `supabase/migrations/0001_init.sql` (tablolar, RLS). Bu dosya yalnızca kulvar sahipliğini ve henüz yazılmamış eklemeleri tutar; şemayı burada çoğaltma.

## Sahiplik

| Tablo | Sahip |
| --- | --- |
| `companies`, `products`, `manuals`, `manual_chunks`, `error_codes`, `approvals` | A |
| `analytics_events`, `assets_3d`, `parts` | B |

## Planlanan eklemeler (henüz yok)

**A, `<zaman>_core_chat_logs.sql`**
- `chat_logs`: `id`, `product_id`, `session_id`, `locale`, `topic` (konu özeti), `grounded` (kaynaklı mı), `risk`, `handoff`, `created_at`. Ham soru metni varsayılan olarak tutulmaz, yalnızca konu özeti (açık karar).
- `v_chat_ozet`: `chat_logs`'un metinsiz görünümü; B okur.
- `error_codes` için `cause`, `solution_steps` kolonları (`/kilavuz-isle` bunları üretiyor; şu an tabloda yok).

**B, `<zaman>_ext_*.sql`**
- `analytics_events`: IP saklanmadan `country`; gerekirse yeni olay adları (`TrackEventName` ile birlikte).
- `parts`: görünen ad için dil kırılımı (şu an tek `label`).
- Demo motoru tablosu (firma, kaynak URL'ler, demo URL, silinme tarihi = +30 gün).

## Kurallar
- Hiçbir tabloda son kullanıcının adı, telefonu, e-postası yok.
- `manual_chunks.part_tag` ile `parts.tag` aynı değeri taşır: iki kulvarın en kritik bağı.
- Herkese açık okuma yalnızca `published` ürünler ve onaylı kılavuz parçaları için (RLS).
- `manual_chunks.embedding` boyutu (1024) embedding modeline göre değişebilir; AI sağlayıcı testinden sonra A karar verir.
