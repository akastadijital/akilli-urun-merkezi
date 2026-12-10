# Firma kur sihirbazı (yönetim paneli, aşama 4): tasarım

Ana tasarım: `2026-12-07-yonetim-paneli-design.md` ("Firma kur sihirbazı" bölümü). Bu belge o bölümü uygulanabilir
hale getiren kararları ekler; çelişki olursa bu belge geçerlidir.

## Neden
Ortaklar bir firmayla anlaştığında firmayı, ürünlerini ve kılavuzunu kod bilmeden panelden kurabilmeli; bugün bu iş
komut satırı ve Supabase SQL Editor'a elle SQL yapıştırmakla yapılıyor. Başarı: test firması baştan sona panelden
kurulur, onaylanır, yayınlanır ve QR etiketi kaydedilir; iki bilgisayarda aynı durum görünür.

## Hedefler
- Firmalar ekranında "Yeni firma" → 8 adımlı sihirbaz; yarıda bırakılan kurulum firma kartından sürdürülür.
- Kılavuz yazma ve yayın tek işlemle (ya hep ya hiç), A'nın bugünkü kurallarıyla birebir.
- Onaysız yayın yok (veritabanındaki onay kilidi zaten zorlar); kalıcı adresler kayıt oluşunca kilitlenir.

## Hedef olmayanlar
- Kılavuzun uygulama içinde işlenmesi (aşama 5, A ile). İşleme adımı: Claude Code'da `/kilavuz-isle` + paketi yükle
  (ortaklar kabul etti, 2026-12-08).
- Taslak kılavuzla asistana soru sorma önizlemesi (`/api/chat` yalnızca yayındakini okur; A'nın çekirdeği). Bu sürümde
  önizleme = bölümler, sayfalar, risk işaretleri, hata kodları listesi.
- Canlı ortam ve R2 (test ortamında Supabase Storage).
- Yeni sürüm çıkınca yazma kilidi (ana tasarımda var; ayrı küçük iş, bu aşamada değil).

## Yaklaşım (seçildi: veritabanı fonksiyonları)
| | Ne | Neden / neden değil |
| --- | --- | --- |
| **1 (seçildi)** | `core_` migration'da iki fonksiyon; panel bunları çağırır | Tek işlem; kural veriye bağlı (kararlar.md onay kilidi gerekçesi); A'nın SQL'iyle aynı davranış |
| 2 | Panel tek tek insert eder | Yarıda kalan kılavuz riski |
| 3 | Veritabanı parolasıyla A'nın SQL'ini çalıştırmak | Yeni gizli anahtar, her şeyi yazabilen bağlantı |

Fonksiyonları B yazar; 2026-12-08 kulvar kararıyla A onayı gerekmez. Kulvarlar arası arayüz olduğu için
`docs/sozlesmeler.md`'ye eklenir, PR `sozlesme` etiketli.

## Kararlar

### Çekirdek fonksiyonlar (A'nın kulvarı, `<zaman>_core_kilavuz_fonksiyonlari.sql`)
- `kilavuz_aktar(paket jsonb, ek jsonb) returns jsonb`: `src/lib/manual/paket.ts` `aktarimSql` ile aynı davranış
  (firma/ürün yoksa `draft` aç, kılavuzu `draft` yaz, parçaları ve hata kodlarını yenile; yayınlanmış revizyonda
  hata). `ek`: sihirbazdan gelen ve pakette olmayanlar: `logo_url`, ürün `image_url`, kılavuz `pdf_url` (yüklenen
  dosyanın adresi, paketteki değerin yerine). Dönüş: `{urun_id, kilavuz_id, parca, hata_kodu}` sayıları.
- `kilavuz_yayinla(urun text, dil text, revizyon text, onaylayan text, not_ text) returns jsonb`: `yayinSql` ile aynı
  (onay kaydı + kılavuz ve ürün `published`; aynı dilin önceki yayını `superseded`).
- Paket doğrulaması uygulamada A'nın `denetle()` ile yapılır (A'nın kodu değişmez, yalnızca içe aktarılır);
  fonksiyon da kendi içinde zorunlu alanları denetler (çift güvence).
- Yalnızca `service_role` çağırabilir. Testler: `tests/db/migrations.test.ts` (PGlite) içinde aynı örnek paket hem
  `aktarimSql` hem `kilavuz_aktar` ile yazılınca aynı satırlar; yayınlanmış revizyonu yeniden aktarma hatası;
  onaysız yayın tetikleyiciyle reddedilir (onay kilidi migration'ı uygulanmış olmalı).

### Sihirbaz durumu (B, `<zaman>_ext_kurulum.sql`)
- Tablo `kurulum_taslagi`: `id`, `firma_slug` (benzersiz), `adim` (1–8), `veri jsonb` (adımlarda girilenler ve
  yüklenen dosya adresleri), `guncelleme timestamptz`. RLS açık, politika yok (yalnızca servis rolü). Kişisel veri
  yok; onaylayanın adı yalnızca `approvals`'a yazılır.
- Firmalar kartı: çekirdekte firma yoksa taslaktan "kurulumda: adım N" gösterir; tıklayınca sihirbaz o adımdan açılır.

### Dosyalar (test: Supabase Storage)
- `kaynak` kovası (özel): yüklenen kılavuz PDF'i ve logo/fotoğrafın aslı.
- `yayin` kovası (herkese açık okuma): logo, ürün fotoğrafı; `logo_url`, `image_url` bunu gösterir. Dosya adı
  tahmin edilemez (rastgele ek). Kovalar migration'la açılır (storage politikaları: yalnızca servis rolü yazar).
- Kılavuz PDF'i (2026-12-10'dan beri) yalnızca `kaynak` kovasında: onaydan önce açık adresi yok. `pdf_url` yayin
  biçiminde bir kimlik adresidir; dosya kısa ömürlü imzalı adresle verilir: yayında `/api/export?format=pdf`, panelde
  `/admin/kurulum/pdf`, onay bağlantısında `/onay/<jeton>/pdf` (`src/lib/export/pdf-depo.ts`).
- Sınırlar: PDF ≤ 50 MB, görsel ≤ 5 MB (png/jpg/webp/svg). Müşteri kaynak dosyası depoya (git) girmez.

### Adımlar
1. **Firma:** unvan, logo (zorunlu), servis WhatsApp/e-posta (testte boş bırakılabilir). Önerilen kalıcı adres
   `/c/<slug>` (unvandan), düzenlenebilir; benzersizlik anında denetlenir.
2. **Ürünler:** her ürün ad + model zorunlu, seri aralığı ve fotoğraf isteğe bağlı; `/p/<slug>` önerilir.
3. **Kılavuz:** ürün başına dil (tr/en/de) + revizyon + yayın tarihi + PDF yükle.
4. **İşleme:** ekranda net yönerge ("Claude Code'da `/kilavuz-isle` çalıştırın; çıkan `paket.<dil>.json` dosyasını
   buraya bırakın"). Yüklenen paket `denetle()` ile denetlenir; firma/ürün/dil/revizyon 1–3. adımlarla uyuşmazsa
   hangi alanın farklı olduğu söylenir. Uyarılar gösterilir, hata varsa ilerlenmez. "Taslak olarak aktar" →
   `kilavuz_aktar`. **Kalıcı adresler burada kilitlenir;** düğmeden önce açık uyarı.
5. **Kontrol:** risk işaretli bölümler, "üreticiye sor" maddeleri (paketteki uyarılar), hata kodları; her biri
   gözden geçirildi işaretlenir (yalnızca görünüm durumu, taslak tabloda).
6. **Önizleme:** bölümler sayfa numaralarıyla, risk uyarıları kırmızı; üreticiye gönderilecek özet (yazdır → PDF).
7. **Onay:** onaylayanın adı + unvanı. Test ortamında metin otomatik "TEST — üretici onayı değildir" ile başlar ve
   değiştirilemez. "Yayınla" → `kilavuz_yayinla`.
8. **QR:** ürün başına etiket: QR (`/p/<slug>`, mevcut `qr-png.ts`), ürün adı, model; PNG indir + A4 yazdır.
   Test ortamında etikette "TEST — basmayın".

### Arayüz
- Mevcut panel dili (sade görünüm). Üstte adım çubuğu (1–8, tamamlananlar işaretli), her adımda "Kaydet ve devam" ve
  "Geri". Hatalar alanın altında, Türkçe ve ne yapılacağını söyler.
- Yazma işlemleri sunucu tarafında (Next.js server actions, servis rolü); anahtar istemciye gitmez.

### Okuma kontrolünden sonra verilen kararlar (B'nin kararı, ortaklar okurken düzeltebilir)
- **Var olan firma/ürün ve `ek`:** `ek` boşsa `kilavuz_aktar` `aktarimSql` ile birebir aynı satırları yazar
  (eşdeğerlik testi bu durumla yapılır). `ek` doluysa yalnızca verilen alanları günceller (`logo_url`, `image_url`,
  `pdf_url`); diğer alanlara dokunmaz. Sihirbaz bu alanların sahibidir.
- **1. adımda adres zaten varsa:** sihirbaz "bu firma zaten var" der ve firmayı **ürün ekleme** kipinde açar: 1. adım
  salt okunur, 2. adımdan devam (var olan firmaya yeni ürün/kılavuz eklemek de bu yoldan yapılır).
- **Çok ürünlü firma:** 1–2. adımlar firma başına; 3–8. adımlar **ürün başına** yürür (her ürünün kendi adımı ve
  durumu). Firma adresi ilk ürün aktarılınca, her ürünün adresi kendi aktarımında kilitlenir. Firma, ürünlerinin
  hepsi yayınlanınca "yayında" olur; arada "kurulumda: 2/3 ürün yayında" görünür. `kurulum_taslagi.veri`
  ürün başına adım tutar.
- **Migration sırası:** proje kuralı geçerli: migration'lar test DB'ye PR birleşince uygulanır. 4–8. adımların uçtan
  uca denemesi A çekirdek fonksiyonları onaylayıp birleştirdikten sonra yapılır; 1–3. adımlar beklemez. Onay kilidi
  test DB'de uygulanmış (2026-12-08 denetlendi).
- **`/c/<firma>` taslakken:** sayfa yalnızca yayındaki ürünleri listeler; taslak firma için ad ve logo görünür, ürün
  listesi boş. Test ortamı internette yayında olmadığı için kabul; canlı öncesi A'ya istek: yayında ürünü olmayan
  firmada `/c` 404 dönsün (`docs/durum.md` İstekler).
- **Storage kovaları:** migration `storage` şeması varsa kovaları ve politikaları açar (PGlite'ta atlanır, testte bu
  dal ayrıca denetlenir).

## İnşa edene bırakılanlar
- Server action ve bileşen ayrımı, dosya yükleme ayrıntısı (Storage'a sunucudan yükleme), adım çubuğu görünümü.
- `kurulum_taslagi.veri` iç şeması (adım başına alt nesneler).

## Sıra
1. Çekirdek fonksiyonlar + testler + sözleşme (A onayı gereken PR; erken açılır).
2. `ext_kurulum` + Storage kovaları + adımlar 1–3 ve Firmalar kartı (A'yı beklemez).
3. Adımlar 4–8 (fonksiyonlar birleşince).
