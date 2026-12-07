---
name: ceviri-denetle
description: Kılavuz çevirilerini terim sözlüğüne, birim ve kod bütünlüğüne ve güvenlik uyarılarına göre denetler, düzeltme listesi çıkarır. Bir kılavuz çevirisi yayına alınmadan önce veya müşteri çeviri hatası bildirdiğinde kullan.
---

# Çeviri denetimi

Girdi: Kaynak bölüm (TR veya EN) + hedef dildeki çevirisi + `docs/terim-sozlugu.md` + (varsa) firma terim listesi.
Çıktı: `rapor.md` içine dil başına bulgu tablosu: `bolum_id`, `sorun_turu`, `kaynak`, `ceviri`, `oneri`, `onem` (kritik/orta/düşük).

## Kontroller (sırayla)

1. **Kodlar ve sayılar:** Hata kodları, parça numaraları, ölçüler, birimler, tork/basınç/sıcaklık değerleri kaynağıyla birebir aynı mı? Fark varsa `kritik`.
2. **Güvenlik dili:** UYARI/DİKKAT/TEHLİKE seviyeleri korunmuş mu? Bir uyarı yumuşatılmış veya atlanmışsa `kritik`.
3. **Terimler:** Sözlükteki her terim sözlükteki karşılığıyla mı çevrilmiş? Farklıysa `orta`.
4. **Eksiklik:** Kaynakta olup çeviride olmayan cümle, adım veya not var mı? `kritik` (adım) veya `orta`.
5. **Adım sırası:** Numaralı adımların sırası ve sayısı aynı mı?
6. **Anlaşılırlık:** Operatörün anlayacağı düz dil mi? Gereksiz uzunluk `düşük`.

## Kurallar
- Kendi bilgine göre teknik içerik ekleme veya düzeltme; sadece kaynağa sadakati denetle.
- Kaynak metnin kendisinde hata görürsen "KAYNAKTA SORUN" diye ayrıca işaretle.
- Sonunda dil başına kritik/orta/düşük sayısını ve "yayına hazır mı: evet/hayır" kararını ver. Kritik bulgu varsa cevap hayır.
