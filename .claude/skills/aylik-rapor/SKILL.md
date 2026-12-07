---
name: aylik-rapor
description: Bir müşteri için aylık tek sayfalık rapor hazırlar - QR açılmaları, AI'ın çözdüğü ve aktardığı sorular, sık arıza konuları, kılavuzda eksik konular, 3D/teklif sinyalleri. Ay sonunda veya müşteri raporu istendiğinde kullan.
---

# Aylık müşteri raporu

Sahip: Ortak B (`src/app/admin/`, `src/modules/olcum/`). Sohbet verisini yalnızca `v_chat_ozet` görünümünden oku (`docs/sozlesmeler.md`).

Girdi: Firma, dönem (ay), Supabase `analytics_events` ve sohbet kayıtları (anonim).
Çıktı: `musteriler/<firma>/raporlar/<yyyy-mm>.md` ve aynı içerikten tek sayfalık PDF.

## Adımlar

1. **Veriyi çek:** Dönem için QR açılma sayısı (ülke ve dil kırılımı), sohbet sayısı, AI'ın kaynakla cevapladığı soru sayısı, servise aktarılan soru sayısı, 3D/AR açılmaları, teklif butonu tıklamaları. Sorguları Supabase MCP ile çalıştır; sorguları rapor sonuna ekle.
2. **Soru kümeleme:** Soruları konu ve parça bazında grupla. En sık 5 konuyu yüzde ve ülkeyle ver.
3. **Eksik konular:** AI'ın "kılavuzda yok" dediği soruları grupla; en fazla 3 "kılavuza eklenmesi önerilen konu" yaz.
4. **Özet kutusu (en üstte, 3 satır):** "AI bu ay X yurt dışı sorusunu çözdü; Y soru servise aktarıldı; en sık konu Z."
5. **Uyum durumu:** Kılavuz erişilebilirliği, dil sayısı, güncel revizyon.
6. **Önceki ayla karşılaştırma:** Varsa 3 göstergede değişim.

## Kurallar
- Sayıları yalnızca sorgu sonuçlarından al; tahmin etme, yuvarlamayı belirt.
- Kişisel veri yok; tek tek konuşma alıntısı yerine konu özeti.
- Tek sayfayı geçme. Teknik terim yerine patronun anlayacağı dil.
