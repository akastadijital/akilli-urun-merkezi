# Veri modeli

Tek doğru kaynak: `supabase/migrations/` (tablolar, RLS, görünümler) ve örnek veri `supabase/seed.sql`. Bu dosya yalnızca kulvar sahipliğini ve henüz yazılmamış eklemeleri tutar; şemayı burada çoğaltma.

## Sahiplik

| Tablo / görünüm | Sahip |
| --- | --- |
| `companies`, `products`, `manuals`, `manual_chunks`, `error_codes`, `approvals`, `chat_logs` | A |
| `v_chat_ozet` | A tanımlar, B okur |
| `hiz_siniri` (dağıtık hız sınırı sayaçları; yalnızca `hiz_siniri_say` yazar, anahtar HMAC özeti) | A |
| `analytics_events`, `assets_3d`, `parts` | B |

## Migration'lar
- `0001_init.sql`: ilk şema (ortak başlangıç).
- `20261207120000_core_chat_logs.sql` (A): `chat_logs`, `v_chat_ozet`, `error_codes.cause/solution_steps`. Ham soru metni tutulmaz, yalnızca konu özeti (açık karar: `docs/kararlar.md`).
- `20261208090000_ext_huni.sql` (B): `huni_ozet(baslangic, bitis)` ve `olay_gunluk(baslangic, bitis)` fonksiyonları: `/admin` paneli için yalnızca oturum SAYILARI döner; yalnızca servis rolü çağırır (anon/authenticated'dan EXECUTE kaldırıldı).
- `20261218090000_core_llm_kullanim.sql` (A): `chat_logs`a soru başına LLM jeton sütunları (model, çağrı, giriş, çıkış, önbellek okuma/yazma; LLM çağrısı yoksa boş) ve `llm_kullanim_gunluk(gun_sayisi)` günlük özet (yalnızca service_role). Maliyet ölçümü; cevabı etkilemez, kişisel veri değil.
- `20261210090000_core_kilavuz_fonksiyonlari.sql` (A): `kilavuz_aktar(paket, ek)` ve `kilavuz_yayinla(...)` fonksiyonları: `aktarimSql`/`yayinSql` ile aynı kural, panel ve CLI ortak kullanır; yalnızca servis rolü çağırır.
- `20261223090000_core_ceviri.sql` (A): kılavuz çevirisi. `manuals.source_locale/source_revision`, `translation_items` (bölüm/hata kodu başına çeviri: `auto`, `review` = insan bakmalı, `human`), çeviri yayın kuralları, `kilavuz_aktar` 7 dil, `onay_istegi_oku` özgün metni de döner.
- `20261224090000_core_alan_adi.sql` (A): `companies.custom_domain` biçim + tekillik, `domain_verified_at` (alan adı değişince düşer; doluysa QR o adresi taşır).
- `20261225090000_core_bayi_ilgi.sql` (A): `dealers` (bayi; kod değişmez), `lead_contacts` (üreticinin satış adresi), `leads` (AR yerleştirme / teklif; kişisel veri yok), `ilgi_kaydet()`. Üç tablo da yalnızca servis rolüne açık.
- `20261226090000_core_ceviri_terimleri.sql` (A): `translation_terms` (kılavuz + dil başına terim listesi `[{kaynak, hedef}]`; çeviri bütün bölümlerde aynı adı kullanır). Yalnızca `service_role`.
- `20261228090000_core_degisiklik_kaydi.sql` (A): `change_log` (değişiklik kaydı: kim, işlem, tablo, kaydın adı, firma/ürün adresi, `{"alan": [eski, yeni]}`). Tetikleyiciler yazar (firma, ürün, kılavuz, taslak bölümü, toplu bölüm/arıza kodu aktarımı adetle, parça, 3D, bayi, satış adresi, onay, elle düzeltilen çeviri); değiştirilemez, silinemez, yalnızca servis rolü okur. Yeni içerik tablosu eklenirse tetikleyici oraya da konur.
- `20261227090000_core_bolum_olcumu.sql` (A): `analytics_events.manual_id/section_no` (yalnızca `section_view` olayında, ikisi birden) ve `rapor_bolumleri(firma, baslangic, bitis)`: en çok okunan bölümler, oturum sayısıyla. Yalnızca `service_role`.
- `20261229090000_core_musteri_baglantisi.sql` (A): `customer_links` (müşteri sayfası bağlantısı: jetonun SHA-256 özeti, bitiş, iptal, son açılış; firma başına tek açık bağlantı), `musteri_baglantisi_olustur()`, `musteri_baglantisi_oku()`. Yalnızca `service_role`.
- `20261230090000_core_talepler.sql` (A): `requests` (numaralı talep: `servis`, `parca`, `basili`; müşterinin isteği `istek`, metni ve PDF yolu yalnızca onda). Son kullanıcının mesajı ve kimliği yok. Yalnızca `service_role`.
- `20261231090000_core_yalniz_3d.sql` (A): `showroom_approvals` (yalnız 3D yayının üretici onayı), `yalniz_3d_yayinla()`; `products_yayin_kilidi` bu onayı da tanır. Yalnızca `service_role`. Yedekten onayıyla ve asıl tarihiyle döner.
- `20270101090000_core_parca_gorunusleri.sql` (A): `part_looks` (parça başına 3D modelden çizilen görünüşlerin parmak izleri ve küçük resmi; hangi GLB ve model sürümüyle yapıldığı). Türetilmiş veridir: yedeğe ve değişiklik kaydına girmez, panelden yeniden hazırlanır. Fotoğraf saklanmaz. Yalnızca `service_role`.
- `20270102090000_core_teslim_kaydi.sql` (A): `deliveries` (hangi seri numaralı makineyle hangi kılavuz revizyonu verildi; tarih, isteğe bağlı müşteri **firma**). Bir satır = bir makine + bir revizyon; yeni revizyon iletilince yeni satır olur, eskisi durur. Yalnızca yayınlanmış kılavuz; kaydı olan ürün ve kılavuz silinemez. Yalnızca `service_role` okur, ekler, siler (güncelleme yok); toplu giriş ve silme `change_log`'a seri listesiyle düşer.
- `20270103090000_core_firma_teslimi.sql` (A): `handovers` (firmaya hangi paket ne zaman verildi; `contents` = o anda yayındaki ürün · dil · revizyon ve 3D dosyaları). Seri numarası kaydından (`deliveries`) ayrıdır. Yalnızca `service_role` okur, ekler, siler (güncelleme yok); değişiklik kaydına ve yedeğe girer.
- `20270104090000_core_tas_showroom.sql` (A): `stone_companies`, `stone_slabs` (taş showroom'unun gerçek stoku; `companies`/`products`'tan bağımsız). anon yalnızca yayındaki firmayı ve taslak olmayan plakalarını okur; yazma `service_role`. Firma adresi ve yayınlanmış plakanın adresi değişmez, yayınlanmış plaka silinmez (arşivlenir). `m2_cents` boşsa "fiyat sorunuz". Değişiklik kaydına ve yedeğe girer; kendi tetikleyicisi vardır (`tas_degisiklik_kaydet`).
- `20270105090000_core_onay_kaniti.sql` (A): `showroom_approvals.note`; `yalniz_3d_yayinla(…, kanit)` kanıtsız yayınlamaz; `onay_istegi_oku` süresi dolmuş bağlantıda ad, unvan ve notu vermez. Kılavuz onayının kanıtı `approvals.note`'ta "Kanıt: …" (`src/lib/onay-kaniti.ts`).
- `20270106090000_core_saklama_suresi.sql` (A): `eski_kayitlari_sil()` (yalnızca `service_role` ve pg_cron `saklama-suresi`, her gece 03.23 UTC). Süreler `src/lib/saklama.ts`, SQL ve gizlilik metninde aynı olmalı (`tests/db/saklama.test.ts`).
- `20270107090000_core_onay_veritabani.sql` (A): `approvals.request_id` (onaylanmış bağlantı kaydı), `approvals.restored_at` (yedekten dönme zamanı; `approved_at` asıl tarih kalır), `approvals_kural` tetikleyicisi (red, kanıt, bağlantı), `approval_requests.text_hash` (üreticinin okuduğu metnin özeti), `kilavuz_reddi()`; `kilavuz_yayinla(…, istek, asil_tarih)`, `kilavuz_eskit(…, asil_tarih)`; `onay_istegi_durumu` şu anki içeriğin reddini `red` alanında verir.
- `20270108090000_core_istek_dosyasi_saklama.sql` (A): `suresi_gecen_istekler()` ve `istek_sil(no)`; PDF ekli isteğin dosyasını ve kaydını uygulama sunucusu günde bir siler (`src/modules/talep/saklama.ts`). Yalnızca `service_role`.
- `20270109090000_core_3d_onay.sql` (A): `model_drafts` (onay bekleyen 3D: özel kovadaki GLB yolu ve/veya parça listesi), `model_approvals` (her 3D sürümünün onayı: GLB özeti, parçalar, ölçü, onaylayan, kanıt; değişmez), `model_unapproved` (kuraldan önce yayınlanmış, onay kaydı olmayan model). `uc3d_kilidi` tetikleyicisi yayındaki ürünün `products.model_3d_url`, `assets_3d` ve `parts` (etiket, ad, çeviri, numara) yazımını son onaya uymuyorsa reddeder; yayın yalnızca `model_yayinla()` ile, tek işlemde. `yalniz_3d_yayinla()` artık "uygulamayı güncelleyin" der. Üç tablo da yalnızca `service_role`; `model_unapproved`'a yalnız bu migration yazar ve yedeğe girmez (yedekten dönen onaysız model taslak olur). Onay tabloları, `parts` ve `assets_3d` TRUNCATE edilemez; onayı olan ürün silinemez. Açık kovada onaysız kalan GLB'yi günlük temizlik kaldırır (`src/modules/panel/glb-temizlik.ts`; aslı özel kovada durur). Taslak ürünlerdeki modeller taslağa taşınır (dosya yerinde kalır).
- `20270110090000_core_tas_kanit_olcum.sql` (A): `stone_evidence` (ihracatçının bildirimi: `full` = kim, nasıl, gün, nerede; `stock` = kısa kaynak ve gün; değişmez, silinmez, yalnız `service_role` okur ve ekler; `sira` giriş sırasıdır) ve `stone_events` (anonim sayım; 13 ay, `eski_kayitlari_sil`). `stone_slabs` üç kanıt numarası (`evidence_id`, `price_evidence_id`, `stock_evidence_id`) ve kanıtın gününden hesaplanan `price_verified_on`, `stock_verified_on` alır. `tas_plaka_kaniti` tetikleyicisi yayına çıkışı ve yayındaki değişikliği yeni kanıt olmadan reddeder (hata `hint` = `kanit`); bağlanan kayıt plakanın şimdiki kayıtlarından sonra girilmiş olmalıdır. `tas_guncel(firma, kod)` alıcıya gösterilebilecek stok ve fiyatı verir (30 gün; yalnız `service_role`, security definer değil). `tas_plaka_kaydet` ve `tas_dogrula` kanıtla plakayı tek işlemde yazar. `tas_para_kilidi` fiyatlı plaka taslak değilken para birimini kilitler (`hint` = `para`). `stone_companies` ve `stone_slabs` truncate edilemez. anon `stone_slabs`'ı artık sütun sütun okur (stok, fiyat, tarih ve kanıt numarası yok): yeni sütun kendiliğinden açılmaz, alıcı görecekse `grant` listesine eklenir. `tas_olcum_ozeti(firma, bas, bit)` dönem özetidir. `stone_evidence` yedeğe ve değişiklik kaydına girer, `stone_events` girmez.

## Planlanan eklemeler (henüz yok)

**B, `<zaman>_ext_*.sql`**
- `analytics_events`: yeni olay adları gerekirse kısıtı genişlet (`TRACK_EVENT_NAMES` ile birlikte).
- `parts`: `label` ana ad; `labels` (jsonb: en, de, fr, it, es, ar) isteğe bağlı çeviriler; `sku` parça numarası; `stock_status`/`lead_days`/`stock_date` stok (30 günden eskisi gösterilmez).
- Demo motoru tablosu (firma, kaynak URL'ler, demo URL, silinme tarihi = +30 gün).

**A**
- `chat_logs` yazımı için sunucuda servis rolü istemcisi (`SUPABASE_SERVICE_ROLE_KEY`, yalnızca sunucu).
- `manual_chunks.embedding` boyutu (1024) embedding modeline göre değişebilir; AI sağlayıcı testinden sonra karar.

## Yayın akışı
Kılavuz önce `draft`; `approvals` kaydıyla `published` olur (`docs/kilavuz-paketi.md`). Anonim yalnızca published/superseded kılavuzu okur, parçaları hiç okuyamaz.

## Kurallar
- Hiçbir tabloda son kullanıcının adı, telefonu, e-postası yok.
- `manual_chunks.part_tag` ile `parts.tag` aynı değeri taşır: iki kulvarın en kritik bağı (testle korunur).
- Herkese açık okuma yalnızca `published` ürünler ve kılavuzları için (RLS); `manual_chunks`, `error_codes`, `approvals`, `chat_logs` tarayıcıdan okunmaz.
- Yeni tablo = RLS açık + politika + `tests/db/migrations.test.ts`'e erişim testi.
