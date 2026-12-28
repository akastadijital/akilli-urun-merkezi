---
name: cevap-denetle
description: Asistanın sınav cevaplarını büyük bir modele kılavuzla karşılaştırtıp yanlış, eksik ve tehlikeli cevapları bulur. Yeni müşteri kılavuzu yayına girmeden, asistan kuralları değiştikten sonra ya da "cevaplar doğru mu" sorulduğunda kullan.
---

# Cevap denetimi (satış ve yayın öncesi)

Sayfa puanı yalnız "doğru sayfa mı" diye bakar; bu adım içeriğe bakar. Eğitim istemez, her kılavuzda aynı çalışır. Müşterinin gördüğü asistana dokunmaz.

1. **Sınavı koş** (masaüstü TEST uygulaması açık, anahtar uygulamanın kasasında):
   `npm run ai-test-toplu -- --adres http://127.0.0.1:<port> --ayrinti --ham olcum-cikti/<ad>.jsonl --sec <soru dosyası>`
   Yeni kılavuzda önce soru dosyası gerekir: en az 40 soru, yalnız PDF okunarak yazılır (değer, model farkı, yordam, arıza, yasak iş, kılavuzda olmayan, usta dili).
2. **Dosyaları üret:** `npm run ai-denetim -- olcum-cikti/<ad>-denetim olcum-cikti/<ad>.jsonl`. "Yeniden üretilemeyen kayıt" sayısını rapora yaz.
3. **Denetlet:** her makine için ayrı `cevap-denetleyici` alt ajanı, hepsi aynı anda. Her birine kılavuz dosyasını, cevap dosyalarını ve çıktı yolunu (`<klasör>/<makine>.<dil>.bulgu.md`) ver. Beklenen sayfayı ya da önceki bulguları verme; yargısını etkiler.
4. **Doğrula:** her kritik ve önemli bulguyu kılavuzda kendin bul. Alıntı kılavuzda birebir yoksa bulguyu düşür.
5. **Düzelt:** kök nedeni genel kuralla düzelt (kılavuza özgü istisna yazma); kılavuz çelişkisi üreticiye sorulur. Kaydı bugünkü kodla yeniden oynat (2. adım, `--oynat`) ve değişen cevapları yeniden denetlet.
6. **Karar:** doğrulanmış kritik ya da "yanlış" türünden bulgu kaldıysa kılavuz yayına hazır değildir.
