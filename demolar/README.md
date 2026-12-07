# Kişisel satış demoları (sahip: B)

Hedef firmanın **herkese açık** katalog/kılavuzundan, o firmanın makinesiyle çalışan demo. Akış: `/demo-hazirla` (`.claude/skills/demo-hazirla/SKILL.md`). Her demo **30 gün** yaşar, sonra silinir.

```
demolar/<firma>/
  demo.json               demo tanımı (aşağıda); doğrulayıcı: src/modules/demo/tanim.ts
  <model>/paket.<dil>.json   kılavuz paketi, A'nın biçimi (docs/kilavuz-paketi.md); hafif işleme, risk işaretleme zorunlu
  kaynaklar.md            kullanılan herkese açık kaynaklar ve seçim gerekçesi
  qr.png, mesaj.md        `npm run demo -- hazirla` üretir
```

Kaynak PDF'ler buraya da **commit edilmez**; yalnızca URL'leri `demo.json` ve `kaynaklar.md`'de durur.

## `demo.json` (`surum: 1`)

```json
{
  "surum": 1,
  "firma": { "slug": "firma-adi", "ad": "Firma Adı A.Ş.", "web": "https://firma.com.tr" },
  "model": "model-slug",
  "makine": "XY-300 dolum makinesi",
  "secimGerekcesi": "Katalogda en çok seçenekli, ihracat sayfasında öne çıkan model.",
  "diller": ["tr", "de"],
  "kaynaklar": [{ "url": "https://firma.com.tr/katalog.pdf", "aciklama": "Ürün kataloğu 2026" }],
  "olusturma": "2026-12-07",
  "silinme": "2027-01-06",
  "yetkili": null
}
```

Kurallar (doğrulayıcı zorlar): kaynaklar ve web `https`; `silinme` en geç `olusturma + 30 gün`; `yetkili` yalnızca ad (e-posta/telefon yazılmaz), boş bırakılabilir; dizin adı = `firma.slug`; paketin firma/ürün slug'ı demo ile aynı.

## Demoyu veritabanına almak (sohbet çalışsın)
Demo, onaysız kaynaktan hazırlandığı için **yayınlanmaz** (onay kilidi). Taslak olarak aktarılır ve süreli işaretlenir; sohbet yalnızca `/demo/<firma>/<model>` sayfasında bu taslaktan cevap verir (karar: `docs/kararlar.md` 2026-12-08):

```
npm run kilavuz -- aktar demolar/<firma>/<model>/paket.tr.json --demo-bitis <demo.json'daki silinme> --cikti demo.sql
```
`demo.sql`'i Supabase SQL Editor'da çalıştır. `/p/<slug>` ve `/c/<firma>` bu ürünü göstermez. Süre dolunca ürünü sil.

## Komutlar

```
npm run demo -- denetle demolar/<firma>
npm run demo -- hazirla demolar/<firma> --site https://<site> [--takip]
npm run demo -- suresi-dolan
```

- `hazirla`: QR PNG + en fazla 4 cümlelik gönderim mesajı; `--takip` ile `satis/takip.csv`'ye `demo_hazir` satırı (aynı link varsa eklemez).
- `suresi-dolan`: silinme günü gelmiş demoları listeler; dizini ve veritabanındaki demo kaydını kaldırın.

## Haftalık gönderim (satış bloğu)

```
npm run demo -- kuyruk            # bu haftanın 5 demosu: mesaj, QR yolu, numarasız WhatsApp bağlantısı
npm run demo -- asama <firma> gonderildi [--kanal linkedin]
npm run demo -- asama <firma> gorusme | pilot | kapandi [--not "…"]
npm run demo -- ozet              # gönderilen → görüşme → pilot oranı
```

- Mesajlar **otomatik gönderilmez**; ortak, satış bloğunda elle gönderir ve `asama` ile işler. Telefon/e-posta saklanmaz.
- Kuyruk: aşaması `demo_hazir`, `demo.json`'u geçerli ve silinmeye en az 3 gün kalan demolar, en eski önce.
- `takip.csv`'ye CRM'den gelen satırlar da yazılabilir; `demo_url`'si olmayan satırlar kuyruğa girmez.

## Açık konu
Asistan yalnızca **yayınlanmış** (üretici onaylı) kılavuzdan cevap verir. Hedef firmanın onayı olmayan demo paketinin sohbette nasıl kullanılacağı A ile birlikte karara bağlanacak (`docs/durum.md` İstekler). O zamana kadar demo sohbeti yalnızca örnek ürünle (`ornek-makine/pk-200`) çalışır.
