# Kılavuz paketi: PDF'ten yayına

Müşteri kılavuzu → `/kilavuz-isle` → **paket** (JSON) → doğrula → taslak olarak aktar → üretici onayı → yayın. Sahip: A.

```
musteriler/<firma>/<model>/
  kaynak/                 ham PDF; .gitignore'da, ASLA commit edilmez (özel R2 kovasında durur)
  islenmis/
    paket.<dil>.json      işlenmiş kılavuz (commit edilir; müşteri onaylı içerik)
    test-sorulari.<dil>.json   asistan kalite soruları (commit edilir)
    rapor.md              işleme raporu (eksikler, "ÜRETİCİYE SOR"lar)
```

Örnek (uydurma "ÖRNEK" içerik): `musteriler/ornek-makine/pk-200/islenmis/`.

## Paket biçimi (`surum: 1`)

```json
{
  "surum": 1,
  "firma": { "slug": "ornek-makine", "ad": "Örnek Makine A.Ş." },
  "urun": { "slug": "pk-200", "ad": "Paketleme Makinesi", "model": "PK-200", "seriAraligi": "2026-0001 – 2026-9999" },
  "kilavuz": { "dil": "tr", "revizyon": "Rev. 1.1", "yayinTarihi": "2026-12-08", "pdfUrl": "https://…" },
  "parcalar": [
    { "baslik": "…", "sayfaBaslangic": 12, "sayfaBitis": 13, "metin": "…", "parcaEtiketi": "basinc_sensoru", "risk": true }
  ],
  "hataKodlari": [ { "kod": "E-12", "anlam": "…", "olasiNeden": "…", "cozumAdimlari": "…", "sayfa": 20 } ]
}
```

Kurallar (doğrulayıcı `src/lib/manual/paket.ts` zorlar; hata varsa aktarım **durur**):
- Her parçada gerçek **sayfa numarası** (asistan her cevapta kaynak sayfa gösterir).
- `parcaEtiketi`: `parts.tag` ile aynı yazım (küçük harf, rakam, alt çizgi) ya da `null`.
- **Risk:** metinde risk sözcüğü (voltaj, basınç/LOTO, emniyet/devre dışı, sıcak yüzey, kimyasal…) geçip `risk:false` ise durur. İnsan gözden geçirdiyse `riskGozdenGecirildi: true` eklenir.
- Hata kodları benzersiz; kod hiçbir parçada geçmiyorsa uyarı (arama bulamaz). "EKSİK / ÜRETİCİYE SOR" işareti uyarı verir.
- Kılavuzda olmayan bilgi eklenmez.

## Komutlar (Supabase anahtarı gerekmez)

```
npm run kilavuz -- denetle musteriler/<firma>/<model>/islenmis/paket.tr.json
npm run kilavuz -- aktar   musteriler/<firma>/<model>/islenmis/paket.tr.json --cikti aktar.sql
npm run kilavuz -- kalite  musteriler/<firma>/<model>/islenmis/paket.<dil>.json --cikti kalite.md
npm run kilavuz -- uyari-denetimi musteriler/<firma>/<model>/islenmis/paket.<dil>.json [--saglayici claude] --cikti adaylar.json
npm run kilavuz -- uyari-ekle      musteriler/<firma>/<model>/islenmis/paket.<dil>.json adaylar.json --cikti paket.<dil>.json
npm run kilavuz -- fark    musteriler/<firma>/<model>/islenmis/<eski>.json musteriler/<firma>/<model>/islenmis/<yeni>.json --cikti fark.md
npm run kilavuz -- yayinla --urun <slug> --dil tr --revizyon "Rev. 1.1" --onaylayan "<üretici teknik sorumlusu>" --not "Kanıt: <nasıl>, <tarih>. <nerede duruyor>" --cikti yayin.sql
```

Üretilen SQL, Supabase → SQL Editor'a yapıştırılıp çalıştırılır (gerekirse "destructive" uyarısı onaylanır: taslak parçaların yenilenmesi).
- **aktar:** firmayı/ürünü yoksa `draft` açar, kılavuzu `draft` yazar, parçaları ve hata kodlarını yeniler. Tekrar çalıştırmak çoğaltmaz. Yayınlanmış revizyon yeniden aktarılamaz (yeni revizyon numarası gerekir). Taslak, tarayıcıdan görünmez ve asistan tarafından kullanılmaz.
- **kalite:** onaydan önce üreticiye verilecek liste ve 0-100 puan. Sayfa atlaması (hiçbir bölümde olmayan sayfa), çok kısa/uzun bölüm, "EKSİK" işareti, riskli bölüm yok / `riskGozdenGecirildi` istisnaları, metinde geçip tabloda olmayan hata kodu, çözüm adımsız kod, aralık dışı kod sayfası. Kritik bulguda çıkış kodu 3. Puan: kritik -15, dikkat -4 (aynı koddan en çok 4), bilgi 0; 85+ ve kritiksiz = iyi. Teknik/hukuki onay değildir. Sihirbazın 5. adımında da aynı özet görünür (bilgi amaçlı, devam etmeyi engellemez).
- **karne:** `npm run kilavuz -- karne <kilavuz.pdf> [--model "<etiketteki ad>"]`; panelde Uyum → "Kılavuz karnesi çıkar". İşlemeden önce, müşterinin elindeki PDF'te 2023/1230 EK III 1.7.4.2'nin istediği 24 bilgiden hangisi var, hangi sayfada, hangisi eksik. Otomatik sonuç taslaktır: üreticiye vermeden önce her madde kılavuzla karşılaştırılır, karar ve not panelde düzeltilir, sonra yazdırılır. Uygunluk belgesi değildir.
- **uyari-denetimi / uyari-ekle:** yayın öncesi eksik uyarı denetimi. Kılavuzun yakınında uyarı olmadan anlattığı tehlikeli adımları (gerilim, sıcak yüzey, hareketli parça, basınç… taşıyan talimat) listeler; `--saglayici` verilirse yapay zekâ her biri için "gerekli mi" ve uyarı metni önerir. İnsan `adaylar.json`'da her adayı `kabul` true/false yapar, `uyari-ekle` kabul edilenleri talimatın önüne "⚠ EK UYARI:" satırıyla yazar (parça riskli olur). Üretici onay sayfasında eklenen uyarıları ayrıca görür. **Sihirbazda** aynı denetim 5. adımda (Kontrol) "Uyarısız tehlikeli adımlar" olarak çıkar: "Yapay zekâdan uyarı önerisi al", her adımda "Uyarıyı kılavuza ekle" ya da "Gerek yok"; hepsi bitmeden Devam açılmaz. Uyarı yalnızca taslak kılavuza eklenir.
- **fark:** iki revizyon paketini karşılaştırır (eklenen/silinen/değişen bölüm, taşınan sayfa, hata kodu değişikliği). Risk işareti kaldırılır ya da riskli bölüm silinirse "Onaydan önce mutlaka bakın" altında öne çıkar ve çıkış kodu 3 olur. Yeni revizyonu üreticiye onaya sunarken fark.md'yi ekleyin.
- **yayinla:** `approvals` kaydı (onaylayan ve onayın kanıtı zorunlu; TEST onayında kanıt gerekmez) + kılavuzu ve ürünü `published` yapar; aynı dilin önceki yayını `superseded` olur (erişilebilir kalır). Üretici onayı olmadan SQL üretilmez.
- Sıra: PDF işle → `denetle` → `uyari-denetimi` (+ `uyari-ekle`) → soru dosyası → CI (`npm run check`, kalite testi) → `aktar` → üreticiye önizleme/onay → `yayinla`.

- **Çeviri:** yayındaki kılavuz panelde çevrilir (Firmalar → ürün → "Kılavuzu çevir"; 7 dil). fr/it/es/ar için paket dosyası hazırlanmaz.

## Kalite testi
`src/lib/manual/kalite.test.ts`, `musteriler/*/*/islenmis/paket.*.json` dosyalarının hepsini bulur; yanındaki `test-sorulari.<dil>.json` ile asistana (arama + risk + kaynak sayfa) karşı sınar. Her kılavuzda en az 20 soru: ≥8 hata kodu, ≥4 risk konusu, ≥3 kılavuz dışı (beklenen: servise aktarma). Biçim: `{ "soru", "beklenenSayfa": 20 | null, "risk": false, "handoff": false }`. Test geçmeden aktarım yapılmaz.

**`risk` etiketi (2026-12-10, dayanaklı uyarı kuralı):** cevap kullanıcıya makinede elle iş yaptırıyorsa (ayar, sökme, temizlik, boşaltma, parça değiştirme, sigorta/şalter kontrolü) ve kılavuz o iş için önlem yazıyorsa `true`. Yalnızca bilgi veren, "bunu yapmayın" diyen ya da yalnızca kumanda/menü kullandıran cevapta `false`. Canlı setlerdeki (`test-sorulari-canli.*`, `-zor`, `-usta`, `-risk`) etiketler buna göre gözden geçirildi; CI dosyaları (`test-sorulari.<dil>.json`) LLM'siz alıntı yolunu ölçer.

**Kapalı sınav seti (`test-sorulari-kapali.<dil>.json`, 2027-01-02):** yalnız PDF'ten yazıldı; geliştirirken açılmaz, kurallar ona göre ayarlanmaz. Toplu ölçüm onu yalnız `--sec kapali` ile koşar. Bir kez koşulup cevapları incelenince görülmüş sayılır: sonraki bağımsız ölçüm için yenisi yazılır.

## Bilinen sınırlar
- Veritabanı, yayının onay kaydı olmadan yapılmasını kendisi engellemez (kural bu hat ve süreçte); sıkılaştırma için trigger sonra düşünülebilir.
- Sözcük araması; embedding sonra (model kararı açık). Çeviri paketleri her dil için ayrı dosya (`paket.en.json`, …).
