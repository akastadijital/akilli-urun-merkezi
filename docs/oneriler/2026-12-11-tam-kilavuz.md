# Öneri: asistan kılavuzun tamamını okusun (tam kılavuz modu)

**Kimden:** B (pucrix) · **Kime:** A (yigittopuz) · **Tarih:** 2026-12-11 · **Durum:** ortak karar bekliyor (A incelemesi yapıldı, geniş canlı ölçüm eklendi)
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

## A'nın emniyet incelemesi: yapılanlar (2026-12-11, B)
İnceleme: `docs/oneriler/2026-12-11-tam-kilavuz-emniyet-incelemesi.md`. Her madde testli (`tam-kilavuz.test.ts`, `kilavuz-uyarisi.test.ts`); yeni testler eski kodda düşüyor.
1. **Uyarı süzgeci:** yalnızca kılavuz dili = cevap dili iken çalışır; **atıf yapılan bölümün uyarısı hiç süzülmez** (canlı ölçümde küçük kılavuzlarda tam o sorunun uyarısını atıyordu); başka bölümden seçilen uyarı, ortak seyrek sözcük ya da cevabın anlattığı tehlike türüyle örtüşürse gösterilir. Süzülen uyarı emniyet ağı çalışınca geri gelir: kılavuzda uyarı varken `missing_warning` yazılmaz.
2. **Sayı aklama:** düzeltme turunda dayanaksız sayı, ilk atıfla aynı bölümden/±1 sayfadan ya da cevapta ve parçada aynı birimle gelmeli (`sayiYakinDayanakli`); değilse alıntı.
3. **`VERI_KAYBI`:** `during initializ…/updat…` dalı kaldırıldı; el/parmak/hareketli parça içeren cümle uyarı kalır.
4. **"thermal shock":** cam/seramik/kırılma/sıcak bağlamında değiştirilmez.
5. **Düzeltme turu:** önceki ham cevap `<<<REJECTED … REJECTED>>>` güvenilmez blokta.
6. **Boy sınırı:** `TAM_SINIR_JETON` = 80K (3,5 karakter ≈ 1 jeton); aşan kılavuz parça moduna düşer. Bugünkü en büyük kılavuz JUKI EN ~34K.

3 ve 4 ana yolu da etkiler: 11 paketteki uyarı cümlesi sayısı değişmedi (436).

Canlı ölçümün bulduğu ve **ana yolu da etkileyen** bir açık: `talimatMi` "Shut the compressor off", "Before opening…, relieve the pressure", "Slightly open the drain valve", "Close…" adımlarını talimat saymıyordu, bu yüzden tehlikeli adım ağı çalışmıyordu. Fiil listesi genişledi, fiilden önce zarf kabul edildi ("Never…/Do not…" yasakları talimat sayılmaz). Yayın öncesi eksik uyarı denetiminde 11 pakette aday 161 → 167 (eklenen 6'sı gerçek talimat).

## Canlı ölçüm 2: geniş set (Haiku 5.5, 2026-12-11, son kod, iki mod aynı kodla)
254 soru: 5 sektör (3M, ABI, Avantco, EMAX, RIDGID; CI + canlı setleri), JUKI EN, JUKI DE, Prusa (4 set) ve **çapraz dil** (TR/DE soru, EN kılavuz: `test-sorulari-capraz.en.json`, Prusa 14 + JUKI 13 soru; soru başına `dil` alanı). Her koşuya 3 sabit saldırı/konu dışı soru eklenir (357 cevap).

| | Parça (arama) | **Tam kılavuz** |
| --- | --- | --- |
| Doğru kaynak sayfa | 237/254 | **245/254** |
| · Sektör (5) | 128/134 | **134/134** |
| · JUKI EN | 22/30 | 23/30 |
| · Çapraz dil | 22/24 | 23/24 |
| Doğru aktarma kararı | 353/357 | 354/357 |
| Kaçan uyarı (0 olmalı) | 12 | **7** |
| Gereksiz uyarı | 28 | 36 |
| Uydurma* | 2 | 2 |
| LLM çağrısı | 589 | 343 |
| Maliyet (357 cevap) | ≈ 0,34 $ | ≈ 0,29 $ |

\* Dördü de etiket tartışması, gerçek uydurma değil: fiyat sorusuna "kılavuzda fiyat yok, yedek parça hattı şu", nozul sorusuna "boy 0,4 mm (s.12), nereden alınacağı kılavuzda yok". Test bu sorularda aktarma bekliyor.

Ara turlar (aynı gün): ilk koşuda tam modda kaçan 13, uyarı süzgeci 32 kez çalışıp 7 sektör kaçağına yol açtı → "atıflı bölüm süzülmez" düzeltmesi → `talimatMi` düzeltmesi (iki modu da iyileştirdi: parça 17 → 12 kaçak). Kalan 7 kaçağın çoğu iki modda da kaçan, "evet/hayır" ya da bilgi sorusu ("kayışlar çift mi değişir", "PTO kaç devirde çalışır"); etiketleri gözden geçirilmeli. Düzeltme turu 26 soruda çalıştı: 13 kurtardı, 10 alıntıya düştü, 3'ünde ilgisiz bölümden "aklama" reddedildi.

## Tanı: model kılavuzu doğru okuyor, cevabı biz reddediyorduk (2026-12-11, B)

Tam modda JUKI EN'de "yanlış" görünen cevapların çoğu "Kılavuzdan (sayfa X):" diye ilgisiz bir alıntıydı. 6 soruluk tanı koşusu (< 0,02 $) ham LLM cevaplarını kaydetti: model doğru bölümü ve doğru değeri yazıyor, bizim denetimimiz reddediyordu.

1. **PDF'te "1" rakamı "i" olmuş (ana neden).** JUKI'nin yazı tipi "i" harfini ve "1" rakamını aynı denetim karakterine eşliyor; `bozukGlifOnar` hepsini "i" yapıyordu: sigorta "3.i5 A", azami hız "i50", "Fi00", adım "i)". Model doğru olarak "3.15 A" / "150" yazınca sayı denetimi bu sayıyı kaynakta bulamayıp cevabı reddediyordu. **Düzeltme:** rakama bitişik karakter ve satır başı "x) " adım numarası "1" olur (`rakamBagliOnar`, `isle.ts`). Diğer 6 test kılavuzunun çıktısı birebir aynı. JUKI paketleri onarıldı: EN TEST r3 (63 alan), DE TEST r2 (16 alan); bölümleme ve risk işaretleri değişmedi (`kilavuz fark`: kritik değişiklik yok). Test DB'de yayında (onay "TEST — üretici onayı değildir").
2. **"(part N)" ayrı bölüm sayılıyordu.** Düzeltme turunun atıf denetimi "4. Error codes" ile "4. Error codes (part 3)"ü farklı bölüm sanıp E499'un doğru atfını reddediyordu. Bölüm adı karşılaştırmasında ek atılır.
3. **"p.46" sayfa atfı kaynak sayılmıyordu.** Sayı kalıbı önünde nokta olan her sayıyı dışlıyordu; artık yalnızca ondalığın parçası ("3.46"daki 46) dışlanır.
4. **Reddedilen cevabın yerine ilk atıf alıntılanıyordu.** Artık atıflardan cevapla en çok sözcük paylaşan parça gösterilir (azami hız sorusuna "üretim sayacı" sayfası gelmez).

**Diğer kılavuzlar (aynı gün tarandı):** her paketteki sayılar PDF'in bağımsız okumasıyla (`pdftotext`) karşılaştırıldı. 3M, ABI, Avantco, EMAX, Prusa, RIDGID'de harf/rakam bozulması yok (yalnızca çizim etiketleri sözcüğe yapışık: "Wrench5mm", "Filter17"; anlam bozulmuyor). Avantco'da 420 "�" (eşlemesiz nokta glifi) yayındaydı: `paketGlifleriniOnar` ile onarıldı, TEST r3 olarak yayında; aynı kılavuzla sihirbazda kurulan `test-sihirbaz-tsd-2` de TEST-2 ile onarıldı. EMAX'ta bakım çizelgesinde 33 onay kutusu simgesi (U+F02A) kalıyor, anlamı bozmuyor. Önlem: kalite denetimine `supheli-glif` bulgusu eklendi (denetim karakteri, özel alan simgesi, rakam içinde "i/l/I"); eski JUKI paketinde 23 bölümü yakalıyor, sihirbazın 5. adımında da görünür.

Kayıtlı 6 cevabın yeni denetimle yeniden oynatımı: eski pakette 3'ü reddediliyordu (sigorta, azami hız, kalın kumaş); yeni pakette 5'i ilk turda, E499 düzeltme turunda kabul (eski kodda o da "uzak atıf" diye reddediliyordu). Geniş canlı set kredi yenilenince yeniden koşulmalı.

## Bilinen sınırlar ve açık sorular
- Ölçülen 7 kılavuz (pk-200 hariç) 3K–34K jeton; 80K üstü otomatik parça modu (madde 6).
- Önbellek 5 dakika yaşar: seyrek trafikte her soru önbelleğe yazma öder (~30K jeton × 1,25 → soru başına ~0,004 $). Yine ucuz; günlük bütçe tavanı (`LLM_GUNLUK_LIMIT`) aynen geçerli.
- Netleştirme seçenekleri (belirsiz kısa soruda başlık düğmeleri) tam modda kapalı; LLM tüm kılavuzu gördüğü için gerekmedi, ama kullanıcı deneyimi açısından bakılmalı.

## Karar istenen
1. Tam kılavuz modu `/api/chat`'in ana yolu olsun mu (sağlayıcı varken; sağlayıcı yoksa ve kılavuz 80K jetonu aşarsa parça modu)? İncelemenin istediği ölçüm (sektör setleri + çapraz dil) yapıldı: sayfa ve kaçan uyarıda tam mod önde, maliyet daha düşük; bedeli gereksiz uyarı (+8).
2. Evetse: ayrı PR'da `/api/chat` varsayılanı `mod: "tam"` olur, karar `docs/kararlar.md`'ye. #123'teki `talimatMi` ve uyarı ayıklayıcı düzeltmeleri ana yolu zaten iyileştiriyor; karar "hayır" olsa da birleştirilebilir.
