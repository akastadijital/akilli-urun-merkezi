---
name: aylik-rapor
description: Bir müşteri için aylık tek sayfalık rapor hazırlar - QR açılmaları, AI'ın çözdüğü ve aktardığı sorular, sık arıza konuları, kılavuzda eksik konular, 3D/teklif sinyalleri. Ay sonunda veya müşteri raporu istendiğinde kullan.
---

# Aylık müşteri raporu

Sahip: Ortak B (`src/app/admin/`, `src/modules/olcum/`). Sohbet verisini yalnızca `v_chat_ozet` görünümünden oku (`docs/sozlesmeler.md`).

Girdi: Firma, dönem (ay), Supabase `analytics_events` ve sohbet kayıtları (anonim).
Çıktı: `/admin/rapor?firma=<slug>&ay=<yyyy-mm>` (pilot dönem sonu: `&bas=<yyyy-aa-gg>&son=<yyyy-aa-gg>`) sayfası → "Yazdır / PDF kaydet" ile A4 tek sayfa PDF. Rapor dosyası repoya yazılmaz (müşteri verisi depoda tutulmaz); PDF müşteriye gönderilir. Veri: `rapor_ozet()` (migration `20261208110000_ext_aylik_rapor.sql`). Şirket sahibine ayrıca yönetim karnesi: `/admin/rapor/karne?firma=<slug>&ay=<yyyy-mm>` (A4 tek sayfa, dört alan + öncelikli işler).

## Adımlar

Sayfa 1, 4, 5 ve 6. adımları otomatik yapar (sayılar, özet kutusu, uyum, önceki dönem). Elle yapılacak: sayıları gözden geçir, gerekirse 2–3. adımdaki yorumu müşteriye giden mesaja ekle.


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
