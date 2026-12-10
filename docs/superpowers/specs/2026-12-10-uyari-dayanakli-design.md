# Kırmızı uyarı kılavuzun kendi uyarısına bağlanır (tasarım, 2026-12-10, B)

## Neden
Kural (tek cümle): **Doğru cevap kullanıcıya kılavuzun uyardığı (ya da tehlikeli) bir işi yaptırıyorsa uyarı var; yoksa yok.**
Bugünkü uyarı kararı bunu ölçemiyor:
- Bölüm düzeyindeki `is_risk` bilgi taşımıyor: otomatik işlenen kılavuzlarda parçaların %60–98'i riskli (EMAX 43/44, JUKI EN 74/93).
- Cevap sözlüğü (`cevapRiskli`) eylemi değil sözcüğü yakalıyor; LLM'in serbest risk sınıflandırması aşırı işaretledi (geri alındı).
- Uyarı metni genel ("bu konu risk içerir: sıcak yüzey"): kullanıcı neye dikkat edeceğini kılavuzdan görmüyor.

## Hedef / hedef değil
- Hedef: kaçan uyarı 0; gereksiz uyarı belirgin azalır; şerit kılavuzun kendi cümlesini sayfasıyla gösterir.
- Hedef değil: uyarı kararını tamamen LLM'e bırakmak; migration'lı yeni kılavuz biçimi.
- Asla: emniyet ağlarının uyarı KALDIRABİLMESİ (ağlar yalnızca ekler).

## Yaklaşımlar
1. **Seçilen: dayanaklı uyarı.** Uyarı cümleleri çalışma anında parça metninden ayıklanır (`kilavuz-uyarisi.ts`, belirleyici). LLM bunları numaralı görür (U1, U2…), cevabın yaptırdığı adıma uyanları numarasıyla döndürür, sunucu numarayı doğrular. Alıntıda: gösterilen metinde uyarı cümlesi varsa uyarı.
2. LLM serbest sınıflandırma (risk true/false): denendi, aşırı işaretledi (kararlar.md 2026-12-10).
3. Yalnızca sözlüğü büyütmek: her canlı turda yeni açık çıkıyor, gereksiz uyarıyı artırıyor.

## Kararlar
- **Sohbet:** `warnings: ["U1"]` JSON alanı; geçersiz numara atılır. Şerit: `⚠ GÜVENLİK UYARISI: Kılavuz (sayfa 9): "…"` (en çok 2 cümle). Kılavuz dili sayfa dilinden farklıysa risk türü sayfa dilinde de yazılır.
- **Ağlar kalır, yalnızca ekler:** sorudaki risk (`detectRisk`), 3D'de seçili riskli parça, LLM cevabında önlem ifadesi (`cevapRiskli`), alıntıda önlem ifadesi. Ağ çalıştı ama gösterilecek kılavuz uyarısı yoksa: genel uyarı "kılavuzda bu adım için ayrı uyarı bulunamadı" + `chat_logs.missing_warning = true` (panelde "kılavuzda eksik uyarı").
- **Yetkili teknisyen** cümlesi CLAUDE.md'deki risk listesinde (elektrik/voltaj, basınç, emniyet donanımı/LOTO) ve genel uyarıda kalır; yalnızca sıcak yüzey/hareketli parça/kimyasal kılavuz uyarısında kılavuzun cümlesi yeter.
- **Yayın öncesi eksik uyarı denetimi:** riskli eylem içeren ama kendisinde/öncesinde uyarı olmayan adımlar listelenir (belirleyici aday + isteğe bağlı LLM eleme). İnsan kabul ederse uyarı cümlesi parçanın metnine `UYARI (üretici onayıyla eklendi): …` olarak girer; onay sayfası bu cümleleri ayrıca gösterir, onayla kılavuzun parçası olur.
- **Ölçüm:** test etiketleri tek cümlelik kurala göre gözden geçirilir; ai-test raporu cevap metnini ve uyarı gerekçesini yazar.

## Kurucuya kalan
Ayıklayıcının sözcük listeleri, şerit metninin uzunluk sınırı, denetim aday eşiği.
