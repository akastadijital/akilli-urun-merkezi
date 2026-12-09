---
name: kilavuz-isle
description: Bir üreticinin kullanım kılavuzu PDF'ini ürün merkezine hazırlar - bölümlere ayırır, hata kodlarını çıkarır, çevirir, kontrol listesine göre denetler ve onaya hazır paket üretir. Yeni müşteri kılavuzu geldiğinde veya kılavuz revizyonu yüklenirken kullan.
---

# Kılavuz işleme

Girdi: `musteriler/<firma>/<model>/kaynak/` altındaki PDF ve (varsa) firma terim listesi.
Çıktı: `musteriler/<firma>/<model>/islenmis/` altında `paket.<dil>.json` (biçim ve kurallar: `docs/kilavuz-paketi.md`), `test-sorulari.<dil>.json`, `rapor.md`.

## Adımlar

1. **Envanter:** PDF sayfa sayısı, metin mi taranmış mı, tablo ve şema sayfaları. Taranmış sayfalar için önce OCR yap (document-skills içindeki pdf skill'i). `rapor.md` başına yaz.
2. **Ürün kimliği:** Model, seri aralığı, kılavuz revizyonu ve tarihi, üretici bilgisi. Bulunamayan alanı "EKSİK" diye işaretle; tahmin etme.
3. **Bölümleme (paket.parcalar):** Kılavuzu başlık yapısına göre parçala. Her parça için: `id`, `baslik`, `sayfa_baslangic`, `sayfa_bitis`, `metin`, `parca_etiketi` (ilgili makine parçası, örn. `basinc_sensoru`; yoksa boş), `risk` (evet/hayır).
4. **Hata kodları (paket.hataKodlari):** Tüm hata/alarm kodlarını tabloya çıkar: `kod`, `anlam`, `olasi_neden`, `cozum_adimlari`, `sayfa`. Tablo dışında metin içinde geçen kodları da tara.
5. **Risk işaretleme:** Yüksek voltaj, basınç, sıcak yüzey, hareketli parça, emniyet sensörü, kilitleme/etiketleme (LOTO), kimyasal geçen her parçayı `risk: evet` yap.
6. **Çeviri:** İstenen dillere çevir. `docs/terim-sozlugu.md` ve firma terim listesine birebir uy. Hata kodları, ölçü birimleri, parça numaraları asla çevrilmez.
7. **Denetim:** `ceviri-denetleyici` ve `guvenlik-denetleyici` alt ajanlarını her dil için çalıştır. Bulguları `rapor.md`'ye ekle.
8. **Test soruları:** Kılavuzdan 20 soru üret (en az 8 hata kodu, 4 risk konusu, 3 kılavuz dışı soru). `test-sorulari.<dil>.json` biçiminde yaz: `{soru, beklenenSayfa|null, risk, handoff}`.
9. **Doğrula ve aktar:** `npm run kilavuz -- denetle <paket>` hatasız olmalı (risk işareti, sayfa numarası); `npm run check` (kalite testi dahil) geçmeli. `npm run kilavuz -- kalite <paket> --cikti kalite.md` çıktısını üreticiye onay listesiyle ver (kritik bulgu açıklanmadan onaya sunma). Sonra `aktar` SQL'i taslak olarak girer; YAYIN yalnızca üretici onayından sonra (`yayinla`).
10. **Onay paketi:** Üreticiye gidecek özet: kapsam, diller, eksik alanlar, risk işaretli bölüm sayısı, açık sorular.

## Kurallar
- Kılavuzda olmayan bilgi ekleme. Belirsiz yeri "ÜRETİCİYE SOR" diye işaretle.
- Kaynak PDF'i değiştirme; her zaman kopya üzerinde çalış.
- Bitince `rapor.md` özetini 5 satırda ver.
