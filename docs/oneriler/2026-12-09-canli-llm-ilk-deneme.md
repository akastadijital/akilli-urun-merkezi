# Canlı LLM ilk deneme: ustanın diliyle sorular (2026-12-09, B)

**Ne denendi:** Masaüstü paneli v0.1.18, `prusa-mini` (EN, r2), Claude Haiku 5.5 (`claude-haiku-5-5`), Akasta Console org, $5 ön ödemeli kredi. Sorular arızanın adını vermeden, makineyi kullanan ustanın gördüğünü anlatır. Her soru ayrı sohbette (sayfa yenilenerek). Beklenen bölüm/sayfa `paket.en.json`'dan doğrulandı.

**Kısa sonuç:** LLM bağlantısı çalışıyor, güvenli ve dürüst: hiçbir cevapta uydurma yok, bilmediğini servise aktarıyor. Ama ustaya çözüm verme oranı düşük: **8 sorunun 5'inde doğru bölüm** bulundu, yalnızca **2'sinde** cevabı LLM yazdı. Üç ayrı sorun var: (1) arama ustanın sözcüklerini kılavuzun sözcüklerine bağlayamıyor, (2) uydurma sayı denetimi madde numaralarını reddediyor, (3) kırmızı uyarı neredeyse her cevapta çıkıyor.

## Sonuç tablosu

| # | Soru (özet) | Beklenen | Gelen | Bölüm doğru | Biçim | Uydurma | Risk uyarısı |
|---|---|---|---|---|---|---|---|
| 1 | Alt yüzey dalgalı, nozul plakayı kazıyor | s. 19–21 İlk katman kalibrasyonu (Live Z) | 1. deneme: s. 42 dokulu PEI, "parçalar bunu açıklamıyor" · 2. deneme: servise aktarma | ❌ | LLM / aktarma | yok | gereksiz (1. denemede) |
| 2 | Yuvarlak bardak yumurta gibi çıktı | s. 53 Gevşek kayışlar | s. 53 | ✅ | alıntı (LLM reddedildi) | yok | **gereksiz** |
| 3 | Uzun ince parçalar yarıda plakadan kalkıyor | s. 43 Yapışmayı artırma | servise aktarma (yakın: 9.12.2 nozul) | ❌ | aktarma | yok | yok |
| 4 | Tıkırtı, ince akıyor, üst pencerede talaş | s. 44 Ekstrüder dişlisi | s. 44 + s. 47, adımlar doğru, "tıkırtının sebebini parçalar söylemiyor" | ✅ | **LLM** | yok | **gereksiz** |
| 5 | Makara gece bitti, makine bekliyor | s. 52 Filament bitti | s. 52 + s. 19, sensörlü/sensörsüz ve yükleme adımları | ✅ | **LLM** | yok | **gereksiz** |
| 6 | Kırmızı ekran, ısıtıcı hatası | s. 53 Isıtma hataları + uyarı | **sorulmadı** | — | — | — | — |
| 7 | Başlangıca dönerken kafa sağa çarpıyor | s. 53 X ekseni sıfırlama | s. 53 | ✅ | alıntı (LLM reddedildi) | yok | yok (doğru) |
| 8 | Yeni nozul kaça, nereden alınır | servise aktarma | servise aktarma | ✅ | aktarma | yok | yok |
| Ek | (TR) Baskı yarısında tabladan kalkıyor | s. 43 Yapışmayı artırma | s. 17 Kalibrasyon sihirbazı | ❌ (zararsız, kısmen ilgili) | alıntı | yok | yok |

Maliyet: Console'da istek başına ~1.700 girdi + ~500–650 çıktı token'ı, 2,5–3,3 sn. Haiku 5.5 fiyatıyla soru başına ~$0,0005; bu denemenin tamamı $0,01'in altında.

## Bulgular ve kök nedenler

### 1. Arama ustanın dilini kılavuza bağlayamıyor (soru 1, 3, Ek): **en büyük sorun**
Usta "wavy, ridges, scraping, plate, come loose" diyor; kılavuz "squished, nozzle too low, sheet, adhesion" diyor. Sözcük araması (BM25 + kavram sözlüğü) yanlış parçaları getiriyor, LLM doğru parçayı hiç görmüyor. LLM bunu dürüstçe söylüyor (soru 1, 1. deneme) ya da kaynak göstermiyor ve servise aktarılıyor. Bu, `durum.md`'deki "embedding olmadan canlıya çıkılmamalı" notunu gerçek veriyle doğruluyor.
- Sorgu yeniden yazma (`rewrite.ts`) yalnızca **hiç eşleşme yokken** çalışıyor. Bu sorularda zayıf, yanlış eşleşmeler olduğu için hiç devreye girmiyor.
- Türkçe soru + İngilizce kılavuz: aynı nedenle ilgisiz bir bölüm geldi. Gerçek müşteride en sık görülecek durum (usta Türkçe sorar, kılavuz ihracat dilinde).

### 2. Uydurma sayı denetimi madde numaralarını reddediyor (soru 2, 7, büyük ihtimalle Ek): **küçük hata**
`sayilarDayanakli` (`src/lib/ai/answer.ts:62`) cevaptaki her sayının kullanılan parçada geçmesini istiyor. LLM adımları "1. … 2. …" diye numaralandırınca bu numaralar parçada yoksa (11.3, 11.5, 5.4 bölümlerinde tek başına "1"/"2" yok: doğrulandı) cevap reddediliyor ve en iyi parçanın düz alıntısına düşülüyor. Bölüm doğru olduğu için zararsız, ama LLM'in yazdığı daha iyi cevap boşa gidiyor ve token parası ödeniyor. Numaralı adımları olan parçalarda (soru 4, 5) sorun çıkmadı.

### 3. Kırmızı uyarı neredeyse her cevapta (soru 1, 2, 4, 5): **karar gerekiyor**
Uyarı, kullanılan parçanın `risk` bayrağıyla çıkıyor. Prusa'da 117 parçanın 62'si riskli işaretli (bölümün herhangi bir yerinde "hot/burn/electric" geçtiği için). Sonuç: kayış gerginliği sorusunda bile "elektrik, basınç, LOTO… teknisyensiz devam etmeyin" uyarısı. Uyarı her yerde çıkarsa usta onu okumayı bırakır ve gerçek riskte (soru 6) işe yaramaz. Ayrıca metin genel: hangi riskin olduğunu (sıcak nozul, elektrik) söylemiyor.

### İyi giden
- Hiçbir cevapta uydurma yok; kaynak sayfa her cevapta doğru gösteriliyor.
- Kılavuzda olmayan soru (8) doğru biçimde servise aktarıldı.
- LLM yazdığında (4, 5) cevap kısa, adımlı, iki bölümü birleştiriyor ve bilmediğini açıkça söylüyor ("tıkırtının sebebini parçalar söylemiyor").

## Yapılacaklar (öncelik sırasıyla)

| # | İş | Neden | Büyüklük | Kim |
|---|---|---|---|---|
| 1 | `sayilarDayanakli`: satır başındaki madde numaralarını (`1.`, `2)`) ve parça başlığındaki bölüm numarasını sayı denetimine katma; test ekle | Bulgu 2; LLM cevaplarının yarısı boşa gidiyor | küçük | A |
| 2 | Sorgu yeniden yazmayı zayıf eşleşmede de çalıştır (en iyi puan eşiğin altındaysa) ve kılavuzun diline çevirerek yaz | Bulgu 1 ve Türkçe soru; embedding'e kadar ara çözüm | orta | A |
| 3 | Embedding (anlamsal arama): model ve sağlayıcı kararı, `manual_chunks` vektör sütunu, karma sıralama | Bulgu 1'in kalıcı çözümü | büyük | A (karar birlikte) |
| 4 | Kırmızı uyarı kuralı: bayrağı bölüm yerine cümle düzeyinde koy ya da uyarıyı yalnızca soru veya cevap metni riskli olduğunda göster; uyarı metni riskin türünü söylesin | Bulgu 3 | orta | **önce ortak karar** (değişmez güvenlik kuralına dokunuyor, temkinli kalmalı) |
| 5 | Bu 9 soruyu (+ soru 6) `test-sorulari.en.json`'a ve `parafraz.test.ts` çıtasına ekle; düzeltmelerden sonra aynı seti panelde tekrar koş | Gerileme ölçüsü | küçük | A |
| 6 | Console fatura adresi Türkmenistan görünüyor → Türkiye | Fatura doğruluğu | elle | B (pucrix) |

Not: 1–5 A'da (B kararı, 2026-12-09). 1 ve 5 hemen yapılabilir; 4 için önce ortak karar; 3 sağlayıcı/maliyet kararıyla birlikte. B, düzeltmelerden sonra aynı seti panelde tekrar koşar.
