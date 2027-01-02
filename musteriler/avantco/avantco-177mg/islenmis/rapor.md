# Meat Grinder Avantco 177MG12 / 177MG22: denetim raporu (2026-12-31)

Bu rapor yalnızca gerçekten yapılmış denetimleri yazar; sayılar pakette ve araç çıktısında durur, elle yazılmadı.

**İnsan incelemesi yapılmadı.** Risk işaretlerini ve bölümleri otomatik işleme aracı üretti, kontrolleri yapay zekâ yaptı. Herkese açık bir kılavuzla hazırlanmış TEST paketidir; üretici onayı yoktur. Müşteri kılavuzu olsaydı üreticinin yetkili teknisyeni bakmadan yayınlanamazdı.

## EN · TEST r8 (gida-avantco-177mg)

Paket doğrulayıcıdan geçti: 11 bölüm (5 riskli), 0 hata kodu. Kalite puanı **100/100** (iyi); sayfa 1-8 (8/8 kapsanan).

- **Bilgi** (kod-tablosu-yok): Hata kodu tablosu boş. Kılavuzda hata kodu yoksa sorun değil; varsa eklenmeli.
- **Bilgi** (etiket-yok): Hiçbir bölümde parça etiketi yok; 3D'de parça seçince ilgili kılavuz bölümü bulunamaz.

## Eksik uyarı denetimi

Araç, uyarısı olmayan 1 tehlikeli adım adayı buldu (İngilizce pakette, 2026-12-10). 1 tanesine uyarı eklendi, 0 tanesi gerekçesiyle gereksiz sayıldı; kararlar `uyari-adaylari.en.json` dosyasında. Kararı yapay zekâ verdi.

Eklenen uyarılar kılavuzun PDF'inde **yazmaz**, üretici onaylamalı:

r8: eklenen uyarı 3. adımın numarasıyla metninin arasına giriyordu, düzeltildi; kılavuz metni değişmedi.

- s. 3: "Unplug the grinder before removing the tray or the front guard; the cutting blade is sharp."

## Asistan sınavı

v0.1.116 sınavında (2026-12-30) bağımsız yapay zekâ denetçisi cevapları kılavuzla karşılaştırdı: "önemli" bulgu sayısı 3. Bulgular tek tek doğrulanmadı; çoğu düşen ayrıntı.
