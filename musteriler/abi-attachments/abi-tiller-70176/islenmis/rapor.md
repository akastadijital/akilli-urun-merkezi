# Rotary Tiller ABI Rotary Tiller 70176: denetim raporu (2026-12-31)

Bu rapor yalnızca gerçekten yapılmış denetimleri yazar; sayılar pakette ve araç çıktısında durur, elle yazılmadı.

**İnsan incelemesi yapılmadı.** Risk işaretlerini ve bölümleri otomatik işleme aracı üretti, kontrolleri yapay zekâ yaptı. Herkese açık bir kılavuzla hazırlanmış TEST paketidir; üretici onayı yoktur. Müşteri kılavuzu olsaydı üreticinin yetkili teknisyeni bakmadan yayınlanamazdı.

## EN · TEST r6 (tarim-abi-capa)

Paket doğrulayıcıdan geçti: 31 bölüm (22 riskli), 0 hata kodu. Kalite puanı **96/100** (iyi); sayfa 2-14 (13/13 kapsanan).

- **Dikkat** (karisik-tablo): 1 bölümde sayı tablosu metne karışık sırayla çevrilmiş (satır ve sütun bağı kopuk). Asistan bu tablolardaki değerleri vermez, kullanıcıyı sayfaya yönlendirir. Tabloları kaynak PDF'e bakarak satır satır yazın (/kilavuz-isle).
- **Bilgi** (risk-orani): Bölümlerin %71'i riskli; fazla işaretleme asistanı hep kırmızı uyarıya iter, gerçekten riskli olanları ayırın.
- **Bilgi** (kod-tablosu-yok): Hata kodu tablosu boş. Kılavuzda hata kodu yoksa sorun değil; varsa eklenmeli.
- **Bilgi** (etiket-yok): Hiçbir bölümde parça etiketi yok; 3D'de parça seçince ilgili kılavuz bölümü bulunamaz.

## Eksik uyarı denetimi

Araç, uyarısı olmayan 1 tehlikeli adım adayı buldu (İngilizce pakette, 2026-12-10). 1 tanesine uyarı eklendi, 0 tanesi gerekçesiyle gereksiz sayıldı; kararlar `uyari-adaylari.en.json` dosyasında. Kararı yapay zekâ verdi.

Eklenen uyarılar kılavuzun PDF'inde **yazmaz**, üretici onaylamalı:

- s. 6: "Adjust the lift arms only with the tractor engine shut off, the PTO disengaged and the key removed."

## Asistan sınavı

v0.1.116 sınavında (2026-12-30) bağımsız yapay zekâ denetçisi cevapları kılavuzla karşılaştırdı: "önemli" bulgu sayısı 7. Bulgular tek tek doğrulanmadı; çoğu düşen ayrıntı.
