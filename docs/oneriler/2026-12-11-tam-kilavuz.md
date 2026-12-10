# Öneri: asistan kılavuzun tamamını okusun (tam kılavuz modu)

**Kimden:** B (pucrix) · **Kime:** A (yigittopuz) · **Tarih:** 2026-12-11 · **Durum:** ortak karar bekliyor
**Kod:** dal `b/tam-kilavuz-deneme` (taslak PR). Şu an yalnızca `npm run ai-test -- --mod tam` ile açılır; uygulamanın davranışı değişmedi.

## Sorun
Asistan doğru bölümü bulamadığında cevap yanlış ya da "bulamadım, servise başvurun" oluyor. Şimdiki yol: sözcük araması (BM25) + LLM'in başlıklardan bölüm seçmesi → en çok 6 parça → LLM cevap yazar. Arama kaçırırsa LLM doğru metni hiç görmez. JUKI EN'de (kısımlı, tablo yoğun kılavuz) 24 sorunun 16'sında doğru sayfa, 2'sinde gereksiz aktarma ("iğne kırıldı, yenisini nasıl takarım", "açtım, panel karanlık").

## Öneri
LLM'e getirilen 6 parça yerine **onaylı kılavuzun tamamı** gider (parça kimliği + sayfa + başlık ile), kılavuzun tüm uyarı cümleleri numaralı (U1, U2…). Kılavuz metni sistem metninde ve kılavuz başına sabit: Claude istem önbelleği ile her soruda yeniden ödenmez (önbellekten okuma girdinin ~%10'u). Kullanıcı mesajında yalnızca cevap dili, geçmiş ve soru.

Doğrulama aynı kalır (değişmez kural: yalnızca onaylı kılavuzdan, kaynak sayfayla): kaynak kimliği kılavuzda olmalı, cevaptaki her sayı kaynak gösterilen parçada geçmeli, uyarı numarası listede olmalı, enjeksiyon LLM'e gitmez, boş/kaynaksız cevap servise aktarılır, emniyet ağları (riskli soru, tehlikeli adım) aynen.

Tam moda özgü üç ek (canlı denemelerden):
1. **Sayı düzeltme turu:** cevaptaki sayı kaynak gösterilen parçada yoksa LLM'e bir kez geri bildirilir (önbellekli ikinci çağrı, ~%10 soruda). Yine dayanaksızsa eskisi gibi kılavuz alıntısı.
2. **Uyarı ilgisi:** LLM bütün uyarıları gördüğü için ilgisizini de seçebiliyor (hata kodu sorusuna "motor kasnağını kontrol etmeden önce kapatın"). Belirli bir işe ait uyarı, o işin kılavuzda seyrek geçen bir sözcüğü soruda/cevapta yoksa gösterilmez; iş adı taşımayan genel uyarı ("aşağıdaki işten önce gücü kapatın") cevap adım yaptırıyorsa gösterilir. Emniyet ağları hiçbir zaman süzülmez.
3. **Alıntıya düşünce** LLM'in seçtiği uyarı korunur.

Ana yola da etki eden tek değişiklik: uyarı ayıklayıcı 3 dar kural (veri/ayar kaybı notu, "thermal shock", "Also, check …" kurulum adımı uyarı değil). 11 paketteki 440 uyarı cümlesinden yalnızca bu 4 cümle düştü.

## Canlı ölçüm (Haiku 5.5, 2026-12-10/11, aynı 102 soru)
Setler: JUKI EN `test-sorulari-canli.en.json`; Prusa `test-sorulari`, `-usta`, `-zor`, `-risk`.

| | Şimdiki (arama) | Tam, 1. tur | Tam, 2. tur | **Tam, 3. tur (son kod)** |
| --- | --- | --- | --- | --- |
| Doğru kaynak sayfa | 69/77 | 69/77 | 73/77 | **72/77** |
| JUKI EN sayfa | 16/24 | 18/24 | 21/24 | **20/24** |
| Doğru aktarma kararı | 100/102 | 101/102 | 101/102 | **102/102** |
| Kaçan uyarı (0 olmalı) | 4 | 0 | 2 | **0** |
| Gereksiz uyarı | 13 | 21 | 19 | **18** |
| Uydurma (0 olmalı) | 0 | 0* | 0* | **0** |
| LLM çağrısı / soru | ~2 | ~1 | ~1 | ~1 |
| Maliyet / 102 soru | ≈ 0,10 $ | ≈ 0,08 $ | — | ≈ 0,09 $ |
| Ortalama gecikme | 3,0–5,2 sn | 2,3–5,0 sn | 2,2–6,7 sn | 2,4–6,5 sn |

\* 1. ve 2. turda sayılan tek "uydurma": "which size is the new nozzle and where do I buy it" sorusuna nozül boyu kılavuzdan doğru verilip "nereden alınacağı kılavuzda yok" denmiş; test aktarma bekliyor.

Notlar:
- JUKI'de kalan yanlış sayfaların çoğu tek sayfa kayma; bazılarında cevap haklı ("panel karanlık" talimatı s.21'de, test s.22 bekliyor). JUKI EN test sayfaları #115'teki yeni bölümlemeye göre gözden geçirilmeli.
- Gereksiz uyarının çoğu, tam modun daha eksiksiz adım yazmasından (nozülü ısıt, elektronik kutusunu aç → kılavuzun uyarısı yerinde); test etiketi o adımları beklemiyor. Uyarı ihtiyatlı tarafta.
- LLM değişkenliği var: aynı kodla turlar arası ±1-2 soru oynuyor.

## Bilinen sınırlar ve açık sorular
- Yalnızca iki kılavuzda ölçüldü (JUKI EN ~30K jeton, Prusa ~22K). Sektör setlerinin (3M, Avantco, RIDGID, EMAX, ABI, JUKI DE, pk-200) de koşulması önerilir.
- Kılavuz boyu sınırı: Haiku 5.5 fiyatı 100K jetona kadar; çok büyük kılavuzda (yüzlerce sayfa) ya parça moduna dönülür ya da bölüm grubu gönderilir. Öneri: kılavuz ~80K jetonu aşarsa otomatik parça modu.
- Önbellek 5 dakika yaşar: seyrek trafikte her soru önbelleğe yazma öder (~30K jeton × 1,25 → soru başına ~0,004 $). Yine ucuz; günlük bütçe tavanı (`LLM_GUNLUK_LIMIT`) aynen geçerli.
- Netleştirme seçenekleri (belirsiz kısa soruda başlık düğmeleri) tam modda kapalı; LLM tüm kılavuzu gördüğü için gerekmedi, ama kullanıcı deneyimi açısından bakılmalı.

## Karar istenen
1. Tam kılavuz modu `/api/chat`'in ana yolu olsun mu (sağlayıcı varken; sağlayıcı yoksa ve kılavuz sınırı aşılırsa parça modu)?
2. Evetse önce sektör setleri tam modda koşulur, sonra varsayılan değişir; karar `docs/kararlar.md`'ye.
