# Masaüstü paneli: ekip içi iş aracı (2026-12-30)

**Neden:** Uygulamayı müşteri kullanmaz; iki ortak müşteri işini burada yapıp hazır teslim eder. Bugün panel geliştirme haberleriyle (Gelişim) açılıyor, bir müşterinin işi altı ayrı ekrana dağılıyor, üreticinin onayı ya da reddi yalnızca o ürünün 7. adımında görünüyor, teslim küçük bir bağlantı ve kaydı yok, yayındaki ürüne yeni kılavuz sürümü panelden eklenemiyor.

**Kullanıcı onayı:** plan ve ekran taslağı gösterildi, 2026-12-30'da "evet başla hepsini yap".

## Ne değişiyor
1. **İşler** (`/admin/isler`, açılış ekranı): "Sıra bizde" ve "Üreticiden bekliyoruz". Her satır bir iş; düğmesi doğrudan o adımı açar. İş listesi saklanmaz, her açılışta kayıtlardan hesaplanır (`src/modules/isler/liste.ts`, saf).
2. **Firma sayfası = iş dosyası:** üstte o firmanın işleri, ürün tablosu (kılavuz, onay, 3D, uyum, sıradaki adım), teslim listesi; ayarlar altta kapalı. Kurulumdaki firma da aynı sayfada.
3. **Teslim:** tek kontrol listesi ve tek düğme: paketi indirir, inince teslimi kaydeder. Yeni tablo `handovers` (firma, zaman, teslim edilen kılavuz ve modellerin listesi). Teslimden sonra değişen içerik İşler'de çıkar. Yanlış kayıt geri alınır.
4. **Yeni kılavuz sürümü:** yayındaki ürün sihirbazın 3. adımına yeniden girer; adres, ad ve model kilitli. Eski sürüm yenisi onaylanana kadar yayında kalır.
5. **Menü** solda gruplu (dar ekranda üstte), `Ctrl+K` arama, geniş ve sık düzen, kısa açıklamalar.

## Değişmeyen
Müşteri yüzleri (`/p`, `/c`, `/tas`, `/onay`, `/musteri`, bayi), kalıcı adresler, onay kilidi, değişiklik kaydı, `/admin` parolası. Mevcut ekranların hiçbiri kaldırılmaz.

## Yaklaşımlar
- **Seçilen:** var olan ekranların üstüne iş listesi ve firma dosyası. En az kod, hiçbir akış baştan yazılmaz.
- Ayrı bir görev tablosu (elle görev açma): kayıtlarla ayrışır, güncel tutmak ek iş. Alınmadı.
- Yalnızca menüyü düzenlemek: dağınıklığı çözmez. Alınmadı.

## Hata durumları
Veritabanı okunamazsa ekran nedenini söyler, boş liste "iş yok" sanılmaz. `handovers` migration'ı uygulanmamışsa paket yine iner; teslim işleri listelenmez ve ekran bunu söyler. Paket inmezse teslim kaydedilmez.
