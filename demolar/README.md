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

## Komutlar

```
npm run demo -- denetle demolar/<firma>
npm run demo -- hazirla demolar/<firma> --site https://<site> [--takip]
npm run demo -- suresi-dolan
```

- `hazirla`: QR PNG + en fazla 4 cümlelik gönderim mesajı; `--takip` ile `satis/takip.csv`'ye `demo_hazir` satırı (aynı link varsa eklemez).
- `suresi-dolan`: silinme günü gelmiş demoları listeler; dizini ve veritabanındaki demo kaydını kaldırın.

## Açık konu
Asistan yalnızca **yayınlanmış** (üretici onaylı) kılavuzdan cevap verir. Hedef firmanın onayı olmayan demo paketinin sohbette nasıl kullanılacağı A ile birlikte karara bağlanacak (`docs/durum.md` İstekler). O zamana kadar demo sohbeti yalnızca örnek ürünle (`ornek-makine/pk-200`) çalışır.
