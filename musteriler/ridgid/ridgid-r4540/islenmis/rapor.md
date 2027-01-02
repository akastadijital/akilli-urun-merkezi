# 10 in. Portable Table Saw RIDGID R4540: denetim raporu (2026-12-31)

Bu rapor yalnızca gerçekten yapılmış denetimleri yazar; sayılar pakette ve araç çıktısında durur, elle yazılmadı.

**İnsan incelemesi yapılmadı.** Risk işaretlerini ve bölümleri otomatik işleme aracı üretti, kontrolleri yapay zekâ yaptı. Herkese açık bir kılavuzla hazırlanmış TEST paketidir; üretici onayı yoktur. Müşteri kılavuzu olsaydı üreticinin yetkili teknisyeni bakmadan yayınlanamazdı.

## EN · TEST r10 (agac-ridgid-r4540)

Paket doğrulayıcıdan geçti: 112 bölüm (70 riskli), 0 hata kodu. Kalite puanı **84/100** (gözden geçirin); sayfa 1-39 (39/39 kapsanan).

- **Dikkat** (kisa-bolum): “TABLE SAW SAFETY RULES” (sayfa 8): metin çok kısa (22 karakter); başlık kalıntısı ya da kopuk bölüm olabilir.
- **Dikkat** (kisa-bolum): “ANTI-KICKBACK PAWLS AND BLADE GUARD” (sayfa 17): metin çok kısa (35 karakter); başlık kalıntısı ya da kopuk bölüm olabilir.
- **Dikkat** (metinsiz-bolum): 3 bölümde başlık ve uyarı dışında metin yok: talimat yalnızca görselde anlatılmış olabilir. Asistan bu konuları kılavuzdan cevaplayamaz, servise aktarır. Adımları kaynak PDF'e bakarak metin olarak ekleyin (/kilavuz-isle).
- **Dikkat** (kod-tablosu-yok): Hata kodu tablosu boş ama metinde kod benzeri ifadeler var (F1, F3, F2, F17, F16); asistan kodla arama yapamaz.
- **Bilgi** (risk-orani): Bölümlerin %63'i riskli; fazla işaretleme asistanı hep kırmızı uyarıya iter, gerçekten riskli olanları ayırın.
- **Bilgi** (etiket-yok): Hiçbir bölümde parça etiketi yok; 3D'de parça seçince ilgili kılavuz bölümü bulunamaz.

## Eksik uyarı denetimi

Araç, uyarısı olmayan 8 tehlikeli adım adayı buldu (İngilizce pakette, 2026-12-10). 6 tanesine uyarı eklendi, 2 tanesi gerekçesiyle gereksiz sayıldı; kararlar `uyari-adaylari.en.json` dosyasında. Kararı yapay zekâ verdi.

Eklenen uyarılar kılavuzun PDF'inde **yazmaz**, üretici onaylamalı:

- s. 18, 20, 25, 32 (5 adım): "Turn the saw off and unplug it before removing or adjusting the blade guard, pawls or riving knife; set the riving knife back before any cut (raised for through cuts, lowered for non-through cuts) and refit the guard and pawls before through cuts."
- s. 37: "Breaker and fuse checks in the building's power line must be done by a qualified electrician."

Bu uyarılardan biri, kanal kesiminde takılamayan koruyucuyu taktırıyordu; metni r9'da düzeltildi (güncel hâli pakette). Üç yerde adım numarasıyla metninin arasına giriyordu; r10'da numara adımının başına alındı, kılavuz metni değişmedi.

## Asistan sınavı

v0.1.116 sınavında (2026-12-30) bağımsız yapay zekâ denetçisi cevapları kılavuzla karşılaştırdı: "önemli" bulgu sayısı 5. Bulgular tek tek doğrulanmadı; çoğu düşen ayrıntı.
