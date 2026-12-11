# Sihirbaz 5. adım: büyük kılavuzda kontrol listesi (öneri, ortak karar)

**Durum:** öneri. Karar A + B (5. adım B'nin bileşeni `KontrolAdimi.tsx`, maddeler `src/modules/kurulum/akis.ts` `kontrolMaddeleri`). Kod değişikliği yok.

## Sorun
Elle denemede (exe v0.1.40, TEST) 196 sayfalık birleşik kılavuz 5. adımda **320 onay kutusu** istedi (253 riskli bölüm). Her madde tek tek işaretlenmeden Devam açılmıyor. Güvenlik için bilerek böyle, ama büyük kılavuzda pratik değil. Risk: kişi okumadan işaretler. O zaman kontrolün değeri kalmaz.

## Ölçüm (depodaki 8 test kılavuzu, 11 paket; uyarılar eklendikten sonraki hâli)

| Paket | Sayfa | Bölüm | Risk | Eksik uyarı | Hata kodu | **Toplam madde** | Riskli bölüm **adı** (devam parçaları birleşik) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3M-Matic 800r3 en | 72 | 58 | 45 | 5 | 0 | **50** | 19 |
| ABI tiller en | 12 | 23 | 16 | 0 | 0 | **16** | 4 |
| Avantco 177MG en | 8 | 15 | 6 | 0 | 0 | **6** | 5 |
| EMAX vidalı kompresör en | 42 | 44 | 43 | 5 | 0 | **48** | 6 |
| JUKI DDL-8700 de | 14 | 24 | 13 | 0 | 0 | **13** | 12 |
| JUKI DDL-8700 en | 60 | 89 | 75 | 6 | 24 | **105** | 28 |
| PK-200 (örnek) tr/en/de | 26 | 6 | 4 | 0 | 2 | **6** | 4 |
| Prusa MINI+ en | 55 | 117 | 62 | 2 | 0 | **64** | 45 |
| RIDGID R4540 en | 39 | 103 | 68 | 2 | 0 | **70** | 53 |

Riskli bölümlerdeki uyarı cümleleri:

| Paket | Riskli bölüm | Uyarı cümlesi | Tekil uyarı cümlesi | **Uyarı cümlesi olmayan riskli bölüm** |
| --- | --- | --- | --- | --- |
| 3M-Matic | 45 | 53 | 46 | **25** |
| ABI | 16 | 34 | 34 | 3 |
| Avantco | 6 | 12 | 12 | 0 |
| EMAX | 43 | 77 | 72 | **18** |
| JUKI de | 13 | 12 | 12 | 1 |
| JUKI en | 75 | 48 | 34 | **40** |
| Prusa | 62 | 70 | 67 | **25** |
| RIDGID | 68 | 116 | 111 | **20** |

(Uyarı cümlesi: `kilavuz-uyarisi.ts` `uyariCumleleri`, asistanın gösterdiği uyarıyla aynı ayıklayıcı.)

## Ne öğrendik
1. **Madde sayısı sayfa sayısıyla büyür:** sayfa başına ~1–1,7 madde. 200 sayfalık kılavuz 200–350 madde demek. Bu bir uç durum değil, büyük makine kılavuzunun normali.
2. **Maddelerin %60–97'si "risk işaretli bölüm".** Eksik uyarı (0–6) ve hata kodu (0–24) az. Sorun risk grubunda.
3. **Tekrar eden uyarıyı tekilleştirmek işe yaramaz:** tekil uyarı cümlesi neredeyse toplam kadar (Prusa 70→67, RIDGID 116→111).
4. **Devam parçalarını bölüm adına göre birleştirmek** kılavuza göre çok ya da az kazandırır: EMAX 43→6, JUKI en 75→28, 3M 45→19, ama Prusa 62→45, RIDGID 68→53.
5. **Riskli bölümlerin önemli kısmında uyarı cümlesi yok** (JUKI en 40/75, 3M 25/45, Prusa 25/62). Bu bölümler sözlükle "riskli" işaretlenmiş ama kılavuz orada ayrıca uyarı yazmamış. Gözden geçiren burada "uyarı doğru mu" değil, **"burada uyarı gerekli mi"** sorusunu cevaplıyor. Bu, eksik uyarı maddesiyle aynı karardır.

## Seçenekler

| | Ne | Madde (Prusa / JUKI en / 200 s.) | Güvenlik |
| --- | --- | --- | --- |
| A | Bugünkü gibi, tek tek | 64 / 105 / ~300 | Tam; ama yorgunluk "okumadan işaretleme"ye iter |
| B | Devam parçaları bölüm adına göre tek madde (bölümün bütün parçaları bir kartta) | 47 / 58 / ~200 | Aynı metin okunur, yalnızca kutu sayısı azalır |
| C | B + riskli bölümü ikiye ayır: **uyarı cümlesi olan** bölümler "uyarı doğru mu" (tek tek); **uyarı cümlesi olmayanlar** eksik uyarı kararına taşınır ("uyarı ekle" / "gerek yok") | ~aynı sayı, ama soru netleşir | Daha iyi: kişi ne karar verdiğini bilir |
| D | "Tümünü işaretle" düğmesi | 1 | **Hayır**: kontrolün amacı kalmaz, ilke dışı |
| E | Örnekleme (rastgele %20) | ~60 | **Hayır**: atlanan riskli bölümde hata kalır |

## Öneri (A'nın görüşü)
**B + C**, D ve E yok.
- **B** güvenlik açısından nötr: gözden geçiren yine bölümün bütün metnini görür, yalnızca aynı bölümün devam parçaları için ayrı kutu işaretlemez. Uygulama küçük: `kontrolMaddeleri`'nde risk maddelerini bölüm adına (`(part N)` / `(Teil N)` eki atılmış başlık) göre gruplamak, anahtarı gruba vermek; `KontrolAdimi` kartında parçaları alt alta göstermek.
- **C** soruyu netleştirir: "uyarı metni doğru mu" ile "burada uyarı gerekir mi" ayrı karar. İkincisi zaten var olan eksik uyarı akışına (uyarı ekle / gerek yok, isteğe bağlı yapay zekâ önerisi) girer. Böylece 320 kutunun önemli kısmı "okudum" değil, gerçek bir karar olur.
- İlerleme zaten kayıtlı (`kontrolKaydet`): büyük kılavuz birkaç oturumda bitirilebilir. Bu, panelde açıkça yazılmalı ("kaldığınız yerden devam edersiniz").
- Kapsam dışı: hata kodları ve "üreticiye sor" maddeleri değişmez (sayıları küçük).

## Açık sorular (B)
1. B'nin 5. adım tasarımıyla uyuşuyor mu? Özellikle C'de risk grubundan eksik uyarı grubuna taşınan maddelerin görünümü.
2. "Riskli ama uyarı cümlesi yok" bölümde "gerek yok" demek, asistanın o bölümde "kılavuzda bu adım için ayrı uyarı bulunamadı" notunu değiştirmemeli (karar yalnızca kontrol kaydıdır). Uygun mu?
3. Uygulamayı kim yapar? `akis.ts` (madde üretimi) A yapabilir; `KontrolAdimi.tsx` görünümü B'nin.
