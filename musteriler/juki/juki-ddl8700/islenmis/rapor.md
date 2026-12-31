# Industrial Lockstitch Sewing Machine JUKI DDL-8700A-7: denetim raporu (2026-12-31)

Bu rapor yalnızca gerçekten yapılmış denetimleri yazar; sayılar pakette ve araç çıktısında durur, elle yazılmadı.

**İnsan incelemesi yapılmadı.** Risk işaretlerini ve bölümleri otomatik işleme aracı üretti, kontrolleri yapay zekâ yaptı. Herkese açık bir kılavuzla hazırlanmış TEST paketidir; üretici onayı yoktur. Müşteri kılavuzu olsaydı üreticinin yetkili teknisyeni bakmadan yayınlanamazdı.

## DE · TEST r6 (tekstil-juki-ddl8700)

Paket doğrulayıcıdan geçti: 21 bölüm (17 riskli), 0 hata kodu. Kalite puanı **84/100** (gözden geçirin); sayfa 1-14 (13/14 kapsanan).

- **Dikkat** (sayfa-atlama): sayfa 2 hiçbir bölümde yok (içindekiler, görsel ya da atlanmış içerik olabilir; üretici kontrol etsin).
- **Dikkat** (kisa-bolum): “DEUTSCH” (sayfa 1): metin çok kısa (34 karakter); başlık kalıntısı ya da kopuk bölüm olabilir.
- **Dikkat** (metinsiz-bolum): 3 bölümde başlık ve uyarı dışında metin yok: talimat yalnızca görselde anlatılmış olabilir. Asistan bu konuları kılavuzdan cevaplayamaz, servise aktarır. Adımları kaynak PDF'e bakarak metin olarak ekleyin (/kilavuz-isle).
- **Dikkat** (karisik-tablo): 1 bölümde sayı tablosu metne karışık sırayla çevrilmiş (satır ve sütun bağı kopuk). Asistan bu tablolardaki değerleri vermez, kullanıcıyı sayfaya yönlendirir. Tabloları kaynak PDF'e bakarak satır satır yazın (/kilavuz-isle).
- **Bilgi** (risk-orani): Bölümlerin %81'i riskli; fazla işaretleme asistanı hep kırmızı uyarıya iter, gerçekten riskli olanları ayırın.
- **Bilgi** (kod-tablosu-yok): Hata kodu tablosu boş. Kılavuzda hata kodu yoksa sorun değil; varsa eklenmeli.
- **Bilgi** (etiket-yok): Hiçbir bölümde parça etiketi yok; 3D'de parça seçince ilgili kılavuz bölümü bulunamaz.

## EN · TEST r9 (tekstil-juki-ddl8700)

Paket doğrulayıcıdan geçti: 96 bölüm (81 riskli), 33 hata kodu. Kalite puanı **72/100** (gözden geçirin); sayfa 1-60 (60/60 kapsanan).

- **Dikkat** (karisik-tablo): 2 bölümde sayı tablosu metne karışık sırayla çevrilmiş (satır ve sütun bağı kopuk). Asistan bu tablolardaki değerleri vermez, kullanıcıyı sayfaya yönlendirir. Tabloları kaynak PDF'e bakarak satır satır yazın (/kilavuz-isle).
- **Dikkat** (supheli-glif): 3 bölümde şüpheli karakter ya da harf içeren sayı var (ör. “8. Detailed explanation of selection of functions (part 3)” (sayfa 37): “i01”, “8. Detailed explanation of selection of functions (part 7)” (sayfa 39): “i01”, “8. Detailed explanation of selection of functions (part 8)” (sayfa 39): “i11”). PDF'in yazı tipi bazı rakam/simgeleri yanlış çevirmiş olabilir; kaynak PDF'le karşılaştırın.
- **Dikkat** (kod-eksik): Metinde geçip tabloda olmayan kod benzeri ifadeler: code 1, F100, F200, F300, F400, F500, F101, F102 (+19).
- **Bilgi** (risk-orani): Bölümlerin %84'i riskli; fazla işaretleme asistanı hep kırmızı uyarıya iter, gerçekten riskli olanları ayırın.
- **Bilgi** (etiket-yok): Hiçbir bölümde parça etiketi yok; 3D'de parça seçince ilgili kılavuz bölümü bulunamaz.
- **Dikkat** (kod-cozum-yok): 33 hata kodunun çözüm adımı yok (E000, E003, E004, E005, E007, E070, E071, E072, E079, E220, E221, E302, E303, E331, E332, E499, E704, E730, E731, E733, E799, E808, E809, E810, E811, E813, E815, E906, E922, E924, E930, E931, E942); asistan yalnızca anlamı söyler.

## Eksik uyarı denetimi

Araç, uyarısı olmayan 11 tehlikeli adım adayı buldu (İngilizce pakette, 2026-12-10). 5 tanesine uyarı eklendi, 6 tanesi gerekçesiyle gereksiz sayıldı; kararlar `uyari-adaylari.en.json` dosyasında. Kararı yapay zekâ verdi.

Eklenen uyarılar kılavuzun PDF'inde **yazmaz**, üretici onaylamalı:

- s. 57: "Turn the power switch OFF before checking the motor pulley."
- s. 59: "Turn the power switch OFF and let the solenoid cool down before touching it; it can be hot."
- s. 59, 60 (3 adım): "Voltage and fuse checks must be done by a qualified electrician with the power switch OFF and the power plug removed where possible."

Almanca paket bu denetimden geçmedi.

## Asistan sınavı

v0.1.116 sınavında (2026-12-30) bağımsız yapay zekâ denetçisi cevapları kılavuzla karşılaştırdı: "önemli" bulgu sayısı İngilizcede 7, Almancada 11. Bulgular tek tek doğrulanmadı; çoğu düşen ayrıntı.

## Üreticiye sorulacak

- Pedal ayarı iki türlü anlatılıyor (No. 50 ve jumper).
