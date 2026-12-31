# Rotary Screw Compressor EMAX Rotary Screw: denetim raporu (2026-12-31)

Bu rapor yalnızca gerçekten yapılmış denetimleri yazar; sayılar pakette ve araç çıktısında durur, elle yazılmadı.

**İnsan incelemesi yapılmadı.** Risk işaretlerini ve bölümleri otomatik işleme aracı üretti, kontrolleri yapay zekâ yaptı. Herkese açık bir kılavuzla hazırlanmış TEST paketidir; üretici onayı yoktur. Müşteri kılavuzu olsaydı üreticinin yetkili teknisyeni bakmadan yayınlanamazdı.

## EN · TEST r7 (kompresor-emax)

Paket doğrulayıcıdan geçti: 77 bölüm (64 riskli), 0 hata kodu. Kalite puanı **77/100** (gözden geçirin); sayfa 2-42 (37/41 kapsanan).

- **KRİTİK** (sayfa-atlama): sayfa 38-41 hiçbir bölümde yok (içindekiler, görsel ya da atlanmış içerik olabilir; üretici kontrol etsin).
- **Dikkat** (kisa-bolum): “Forklift Safety” (sayfa 6): metin çok kısa (15 karakter); başlık kalıntısı ya da kopuk bölüm olabilir.
- **Dikkat** (metinsiz-bolum): 2 bölümde başlık ve uyarı dışında metin yok: talimat yalnızca görselde anlatılmış olabilir. Asistan bu konuları kılavuzdan cevaplayamaz, servise aktarır. Adımları kaynak PDF'e bakarak metin olarak ekleyin (/kilavuz-isle).
- **Bilgi** (risk-orani): Bölümlerin %83'i riskli; fazla işaretleme asistanı hep kırmızı uyarıya iter, gerçekten riskli olanları ayırın.
- **Bilgi** (kod-tablosu-yok): Hata kodu tablosu boş. Kılavuzda hata kodu yoksa sorun değil; varsa eklenmeli.
- **Bilgi** (etiket-yok): Hiçbir bölümde parça etiketi yok; 3D'de parça seçince ilgili kılavuz bölümü bulunamaz.

## Eksik uyarı denetimi

Araç, uyarısı olmayan 14 tehlikeli adım adayı buldu (İngilizce pakette, 2026-12-10). 8 tanesine uyarı eklendi, 6 tanesi gerekçesiyle gereksiz sayıldı; kararlar `uyari-adaylari.en.json` dosyasında. Kararı yapay zekâ verdi.

Eklenen uyarılar kılavuzun PDF'inde **yazmaz**, üretici onaylamalı:

- s. 23 (2 adım): "Shut the compressor off and relieve system pressure first; wear eye protection when blowing parts clean with compressed air."
- s. 33, 34, 36 (6 adım): "Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel."

## Asistan sınavı

v0.1.116 sınavında (2026-12-30) bağımsız yapay zekâ denetçisi cevapları kılavuzla karşılaştırdı: "önemli" bulgu sayısı 6. Bulgular tek tek doğrulanmadı; çoğu düşen ayrıntı. Aynı sınavda bu makinede yağ değişimi ya da basınçlı hava işinde uyarı eksikti (2026-12-31 düzeltildi, canlı ölçülmedi).

## Üreticiye sorulacak

- Yağ miktarı s. 3 ile s. 9 ve 30 arasında farklı.
- İlk yağ değişimi 600 ve 500 saat, kayış kontrolü 1000 ve 2000 saat olarak iki türlü yazıyor.
- Kayış uyarısındaki "unimatched" sözcüğü kılavuzun yazım hatası olabilir; anlamı üreticiye sorulmalı.
