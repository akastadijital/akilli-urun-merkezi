# Canlıya geçiş: baştan sona sıra

Kod hazır; buradaki adımlar hesap, ödeme ya da gizli anahtar ister. Sırayla yapılır, her adımın sonunda "doğru mu" denetimi vardır. Karar geçmişi: `docs/oneriler/2026-12-11-canliya-cikis.md`.

**Kural:** 6. adımın duman testi GEÇTİ demeden hiçbir QR basılmaz. QR'daki alan adı kalıcıdır; sonradan değişirse basılan bütün etiketler çöpe gider.

## 1. Alan adı
- Markanın kalıcı alan adını al. En az birkaç yıllık al ve otomatik yenilemeyi aç: süresi dolarsa basılı bütün QR'lar durur.
- Müşterinin gördüğü QR adresi `https://<alan adı>/p/<ürün>` olur; kısa ad daha seyrek, daha kolay okunan QR verir.

## 2. CANLI Supabase
1. Yeni proje aç: AB bölgesi, TEST projesinden ayrı. Ücretsiz proje etkinsizlikte durur; gerçek müşteride ücretli plan kullan.
2. Kurulum SQL'ini üret:
   ```powershell
   npm run canli '--' kurulum-sql --cikti canli-kurulum.sql
   ```
   Dosyanın içeriğini CANLI projenin SQL Editor'ına yapıştır, bir kez çalıştır.
   **Doğru mu:** `uygulanan_migration` sayısı `supabase/migrations` klasöründeki dosya sayısına eşit. Hata olursa hiçbiri uygulanmaz.
3. Güvenlik denetimi: `supabase/denetim.sql` içindeki iki sorguyu **ayrı ayrı** çalıştır (editör yalnızca son sorgunun sonucunu gösterir). **Doğru mu:** ikisi de satır döndürmez.

## 3. Yapay zekâ anahtarı
Anthropic Console'da CANLI için ayrı anahtar aç, aylık harcama sınırı ve uyarı koy. Uygulamanın kendi günlük çağrı sınırı da vardır (`docs/llm-kurulum.md`).

## 4. Sunucu
AB'de bir Linux sunucu (öneri: en az 4 GB bellek, Docker kurulu). Alan adının ve `www`'nin A kaydını sunucunun adresine yönlendir; 80 ve 443 açık olsun. Sunucuda:
```bash
git clone https://github.com/akastadijital/akilli-urun-merkezi.git
cd akilli-urun-merkezi/barindirma
cp ortam-ornegi.txt .env    # değerleri doldur
chmod 600 .env
docker compose up -d --build
```
HTTPS sertifikası kendiliğinden alınır ve yenilenir. Müşterinin kendi alan adı (`qr.firma.com`) için de ek iş yoktur: DNS'i sunucuya yönelir ve panelde kaydedilirse sertifikası ilk açılışta alınır.

- **Güncelleme:** `git checkout main && git pull && docker compose up -d --build`.
- **Yeni migration varsa** güncellemeden önce CANLI SQL Editor'da çalıştır, sonuna kaydını ekle (dosya adındaki sayı ve ad), yoksa panel eksik gösterir:
  `insert into supabase_migrations.schema_migrations (version, name) values ('<sayı>', '<ad>');`
- **Geri dönüş:** `git checkout <önceki sürümün kısa kodu> && docker compose up -d --build`.
- **Günlük:** `docker compose logs -f uygulama`.

## 5. Yedek ve geri yükleme provası
Üç ayrı şey yedeklenir; biri öbürünün yerine geçmez.

| Ne | Nasıl | Kaybolursa |
| --- | --- | --- |
| Veritabanı | Supabase ücretli planın günlük yedeği (Database → Backups; süresini planda kontrol et) | Panelden o güne dönülür. **Depodaki dosyalar bu yedekte yoktur** |
| İçerik ve dosyalar (PDF, 3D, görsel) | CANLI masaüstü uygulaması her gün kendiliğinden yedek alır; ayda bir birini şifreli harici diske kopyala | Yeni projede 2. adım, sonra panel → Veri → Yedek yükle |
| Sunucu | Üstünde kalıcı veri yoktur; `barindirma/.env` değerlerini parola kasasında tut | Yeni sunucuda 4. adım baştan, DNS yeni adrese |

**Prova (ilk müşteriden önce, sonra üç ayda bir):**
1. Boş, geçici bir Supabase projesi aç; 2. adımdaki SQL'i çalıştır.
2. En yeni yedek zip'ini o projeye bağlı bir panelden yükle. **Doğru mu:** sonuçta "Eksik dosyalar" ve "sorunlu işler" yok.
3. Bir ürün sayfası, PDF'i ve 3D modeli açılıyor; kılavuzun onay tarihi asıl tarih.
4. Tarihi, süreyi ve takılan şeyi `docs/durum.md`'ye yaz; geçici projeyi sil.

Yapılmamış prova, yedek yok demektir: müşteriye süre sözü vermeden önce en az bir prova tamamlanmış olmalı.

## 6. Duman testi
```powershell
npm run canli '--' duman https://<alan-adi> --canli
```
**Doğru mu:** son satır GEÇTİ. HTTPS, güvenlik başlıkları, panel parolası, ve site haritasının alan adı denetlenir. Asistan ve servis anahtarı henüz denenmiş değildir: yayında ürün olunca 8. bölümde denenir.

## 7. CANLI masaüstü uygulaması
TEST uygulamasıyla yan yana kurulan ayrı bir uygulamadır; anahtarları ve yedekleri ayrı durur. GitHub → Settings → Secrets and variables → Actions → **Variables** (secret değil, servis anahtarı buraya girmez):

| Değişken | Değer |
| --- | --- |
| `CANLI_SITE_URL` | `https://<alan-adi>` (sonda `/` yok) |
| `CANLI_SUPABASE_URL` | CANLI projenin adresi |
| `CANLI_SUPABASE_PUBLISHABLE` | CANLI projenin yayınlanabilir anahtarı |

Sonra Actions → **Masaüstü sürümü** → **Run workflow** (main). Bitince Releases'te `akilli-urun-merkezi-canli-setup-….exe` de çıkar. Adres yanlış biçimdeyse ya da TEST'i gösteriyorsa derleme bilerek durur. Kur; CANLI servis anahtarını, GitHub belirtecini (`BASLA.md`, Masaüstü uygulaması 3. adım) ve Anthropic anahtarını gir. **Doğru mu:** üst çubukta `CANLI` yazar.

## 8. İlk müşteri (hedef 48 saat)
1. Kılavuz PDF ya da Word, logo, ürün fotoğrafı ve servis numarası gelir. Firmalar → **Yeni firma**.
2. Taranmış kılavuzda sayfaları görüntüsüyle karşılaştır; en uzun iş budur.
3. Kontrol adımını bitir, onay bağlantısını üreticiye gönder. Reddederse 3. adımda PDF'i değiştir.
4. Onaydan sonra yayındaki ürünle bir kez daha (sohbet de denenir, kredi harcamaz): `npm run canli '--' duman https://<alan-adi> --urun <urun> --canli --sohbet`.
5. Tek bir QR bas, iki farklı telefonla (mobil veriyle) okut: sayfa, PDF, asistan, "Servise ulaşın". Sonra toplu baskı.

**İlk taş ihracatçısı:** panel → **Taş showroom**. Firma, plakalar (fotoğraf, ölçü, stok, isteğe bağlı fiyat), etiketler. Plaka QR'ını da önce tek tane basıp okut.

## Kod dışında gerekenler
Öncelik sırasıyla: alan adı ve marka · Supabase, sunucu ve yapay zekâ hesapları (ödeme) · satış e-postası/WhatsApp (`src/app/(site)/site.ts`) · avukat (gizlilik metni, hizmet sözleşmesi, onay metni, KVKK/GDPR veri işleyen sözleşmesi) · faturalama için şirket · ilk gerçek kılavuz · isteğe bağlı Resend hesabı (potansiyel müşteri bildirimi).
