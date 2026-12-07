# Prusa MINI+ test kılavuzu: sonuç raporu (2026-12-07)

Paket: 117 parça (39 riskli), 55 sayfa, İngilizce. Soru dosyası: 22 soru (kalite.test.ts, sağlayıcısız arama + risk + kaynak).
Sonuç: 22/22 geçti, ama önce 6 soru düştü; bulgular:

1. Tek sözcük eşleşmesi ("how long is the warranty"): bölüm başlığında geçen nadir tek sözcük artık ilgili sayılır (`retrieve.ts`).
2. Genel İngilizce sözcükler ("recommend a good pizza recipe") yanlış parça getiriyordu: durak sözcük listesi genişletildi.
3. Kılavuzda hata kodu tablosu yok (hata ekranı + QR). Hata cevapları kısa SSS bölümlerinden (s53-54) gelir.

Bilinen sınırlar (çözülmedi):
- "Prusa XL price" gibi ürün-dışı soru, kılavuzda geçen genel sözcüklerle ("price", "extruder") yanlış parça getirebilir. Sözcük araması sınırı; embedding veya LLM doğrulaması gerekir.
- Risk bayrakları otomatik (`detectRisk`) + doğrulayıcı; insan gözden geçirmesi yapılmadı.
- LLM'siz denendi (kılavuz alıntısı). Gerçek LLM ve gerçek Supabase verisi denenmedi.
