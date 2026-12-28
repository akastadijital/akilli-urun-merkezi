# Cevap denetçisi: kendi modelimiz (A, 2026-12-28)

**Durum: kapandı. Canlı asistana bağlanmadı, üçüncü tur eğitilmedi.** Neden:

1. **Canlıda kazancı yok.** 632 kayıtlı cevap (v0.1.94, v0.1.102, v0.1.106, v0.1.107 sınavları), model her cümleye "doğru" diyormuş gibi yeniden oynatıldı. Denenen kurulum: kuralların bütünüyle reddettiği cevap, modelin onayladığı cümlelerin kılavuzdaki asıllarıyla kurulur. 4 cevap değişti, hiçbiri iyileşmedi, ikisi gereksiz uyarı aldı. Doğru cümleyi koruma işini bugünkü kurallar yapıyor (`kilavuzCumlesi`, tablo satırı tamamlama). 146 kayıt paket değiştiği için oynatılamadı.
2. **Riski var.** LLM'in cümlesini model onayıyla göstermek denendi, üç güvenlik incelemesi de onaylamadı: risk sözcükleri listesi ne kadar uzasa da "Alarmı yok sayıp devam edin" gibi cümleler süzgeçten geçebiliyor.
3. **Satış öncesi denetimde büyük hazır model daha iyi ve eğitim istemiyor.** Aynı etiketli sınavda (en/de, eşik 0,5) işaretlenen cümleler:

| | bozuk cümle | gerçek hata | boş alarm (doğru cümle) |
| --- | --- | --- | --- |
| Hazır büyük model (Qwen3.6 35B) | 300/300 | 21/24 | 99/678 |
| Bizim model | 279/300 | 7/24 | 59/678 |

Gerçek hata örneği az (24) ve birkaçı tekrar. Kuralları da geçen tek gerçek hatayı ikisi de bu eşikte yakalamadı.

**Sonraki adım (yapılmadı):** yeni kılavuz yayına girmeden, sınav cevaplarının her cümlesini kaynak bölümüyle büyük bir modele denetletmek ve yalnız işaretlenenleri insana göstermek.

Aşağısı ikinci turun raporudur; "önerilen kurulum" geçersizdir.

## Ne yapar
Asistanın yazdığı cümle, gösterdiği kılavuz bölümünden çıkıyor mu? Bugün buna sözcük kuralları bakar (`src/lib/ai/dayanak.ts`). Kurallar kılavuzu başka sözcüklerle anlatan doğru cümleyi de siler. Model cümleyi bölümle birlikte okur ve 0-1 arası puan verir. Dil: tr, en, de.

## Sonuç
Sınav kılavuzlarının hiçbiri eğitimde yok. Üç ölçüm:
- **Kayıtlı cümleler:** v0.1.102 sınavındaki 1424 farklı cümle, gerçek dağılım.
- **Etiketli sınav (en/de, 8 kılavuz):** 678 doğru cümle, 300 bilerek bozulmuş cümle, 24 gerçek hata. Bugünkü denetimin sildiği cümleler bilerek çok alındı.
- **Etiketli sınav (tr, 2 kılavuz):** 144 doğru, 120 bilerek bozulmuş cümle. Hiçbir ayarda kullanılmadı.

| Kurulum | Kayıtlı 1424 cümleden silinen | en/de doğruyu silme | en/de bozuğu kaçırma | Gerçek hatayı kaçırma | tr doğruyu silme | tr bozuğu kaçırma |
| --- | --- | --- | --- | --- | --- | --- |
| Bugünkü kurallar | 136 | 288/678 | 95/300 | 1/24 | 12/144 | 53/120 |
| Yalnız model (eşik 0,5) | 97 | 59/678 | 21/300 | 17/24 | 4/144 | 12/120 |
| **Önerilen: model yalnız geri alır** | **62** | 103/678 | 101/300 | 4/24 | 6/144 | 58/120 |
| Model şüphelendiğini de siler (0,05) | 79 | 108/678 | 21/300 | 4/24 | 8/144 | 11/120 |

## Önerilen kurulum
1. **Geri alma:** kuralların sildiği cümle, puan ≥ 0,5 ise kalır. Kayıtlı cümlelerde kesin kural süzgecinden önce geri alınan 90 cümlenin 87'si doğru; kalan 3'ü eksik ya da başlık cümlesi, tehlikeli olan yok.
2. **Kesin kurallar üstündür:** basılı tutma, sayı, karşıt sözcük, model istisnası ihlalini ve alıntıda geçmeyen sayıyı model geri alamaz. Model "4'e basılı tutarak aç" ile "4'e bas, aç" farkını ve tablonun yanlış satırını güvenle ayıramıyor.
3. **Model tek başına silmez.** Kuralların kabul ettiği cümlede puan < 0,05 ise cevap bir kez düzelttirilir. Kayıtlı cümlelerde 17 cümle böyle işaretlendi ve okununca neredeyse hepsi doğru çıktı; arada "sıkışmayı açmadan önce fişi çekin" gibi emniyet cümleleri var. Silinse zarar verirdi. Bozuk cümlelerin çoğunu ise yakalıyor (101 → 21), o yüzden düzelttirmek için değerli.

## Model
- mDeBERTa-v3-base (MIT, çok dilli doğal dil çıkarımıyla eğitilmiş sürüm), Colab A100'de iki tur eğitildi.
- Veri: Apache-2.0 modellerle üretildi (yazan Gemma 4 26B, hakem Qwen3.6 35B): 11.984 yapay kılavuz bölümü, 313 bin hakemli cümle (tr/en/de). Bölümlerin bir kısmı kamu malı ABD teknik kılavuzlarından. Müşteri verisi yok.
- Çalışma: ONNX, 8 bit, 334 MB, ekran kartı gerekmez, cümle başına 0,4-0,7 sn. 150 cümlede özgün modelle aynı karar. Hızlı 8 bit yöntemi (`quantize_dynamic`) doğruluğu bozuyor, kullanılmaz.
- Denenip bırakılan: mmBERT-base (biraz zayıf); BGE-reranker-v2-m3 (iki kat büyük, daha iyi değil); iki modelin ortalaması (fark çok az, maliyet üç kat).

## Sınırlar
- en/de sınavındaki hata türleri ikinci tur verisini yönlendirdi ve kesin kurallar bu sınava bakılarak seçildi; en/de sonucu biraz iyimser olabilir. Türkçe sınav temiz ama küçük (2 kılavuz).
- Bozuk cümlelerin çoğu bilerek üretildi. Gerçek hata örneği yalnızca 24, birkaçı aynı cümlenin tekrarı.
- Etiketleri yapay zekâ koydu, insan denetlemedi. 12 etiket, kanıtı yanlış bölümde aradığı anlaşılınca düzeltildi.
- Büyük dil modeli hakem olarak hâlâ daha iyi (300 bozuktan ~6 kaçırıyor) ama her cevapta ek çağrı ister.
- Fransızca, İtalyanca, İspanyolca, Arapça ölçülmedi (asistan bu dillerde cevabı kılavuz dilinde denetliyor).

## Dosyalar
Betikler: `scripts/ai/denetci/`. Model, veri ve sınavlar yalnız A'nın bilgisayarında: `C:\Users\Excalibur\cevap-denetci-modeli` (Türkçe sınav özel kılavuzlardan, depoya girmez).

Bağlanırsa: model parça tanımadaki gibi GitHub sürüm eki olur, masaüstü kurulumuna ~334 MB ekler, cevap 2-4 sn uzar (cümleler aynı anda puanlanır; ölçülmedi). Önce gölgede çalıştırılmalı: karar kaydedilir, cevap değişmez.
