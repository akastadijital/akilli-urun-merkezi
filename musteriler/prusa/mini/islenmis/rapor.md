# Prusa MINI+ test kılavuzu: sonuç raporu (Handbook r5, 2026-12-31)

Paket: 117 bölüm (75 riskli), sayfa 6–55 (50/50), İngilizce, hata kodu tablosu yok (kılavuzda da yok; hata ekranı ve QR var).
Kalite puanı 96/100 (`npm run kilavuz -- kalite`). r5 test veritabanına **yüklenmedi**; orada r4 yayında.

**İnsan incelemesi yapılmadı.** Risk işaretlerine yalnızca yapay zekâ baktı: bütün `risk:false` bölümler metniyle okundu, sonra `guvenlik-denetleyici` alt ajanı ayrıca okudu. Müşteri kılavuzu olsaydı üreticinin yetkili teknisyeni bakmadan yayınlanamazdı.

## r4 → r5: 13 bölüm riskli işaretlendi, hiçbir işaret kaldırılmadı

| Bölüm | Sayfa | Neden |
| --- | --- | --- |
| Product details | 7 | Güç kaynağı ve LAN girişinin korunma koşulu (elektrik) |
| 2. Glossary (part 3) | 12 | Sıkışan filament için PTFE borusunu söktürür (sıcak nozul) |
| 5.4 Calibration Wizard | 17 | Isıtan ve eksenleri oynatan sınamaları başlattırır |
| 5.6 Loading and unloading (part 2, part 3) | 19 | Nozul ısıtılmışken filament takma ve çekme |
| 5.9 Starting the first print | 22 | Nozul sıcakken baskı izleme, tabla temizleme |
| 8.4 PC ve PC Blend | 38 | Yüksek nozul ve tabla sıcaklığı |
| 9.6 Steel sheet profiles (part 2) | 44 | İlk katman kalibrasyonunu başlattırır |
| 9.9 Extruder drive gear | 44 | Dişliyi çevirerek ve basınçlı havayla temizletir |
| 10. Filament sensor | 51 | Anakarta bağlantı (elektrik) |
| 10.0.1 Running out of filament | 52 | Isıtılmış nozulda pense ve anahtarla iş |
| 11.4 Filament stuck in the PTFE tube | 53 | Ana boruyu söktürür |
| 11.5 X-Axis homing fails | 53 | Hareket eden baskı kafasının yanında kablo denetimi |

`risk:false` kalan 42 bölüm: giriş, garanti, lisans, menü, ağ, yazılım, dilimleme ve destek adresleri. Bunların 3'ünde risk sözcüğü geçer ama iş yaptırmaz; pakette `riskGozdenGecirildi: "yapay-zeka"` yazar.

Karar bekleyen sınır durum: "7.9 Brim" (s. 32) neşterle kenar temizletir. Kesici el aleti risk türleri listemizde yok; `false` kaldı.

## Eksik uyarı

6 yerde "⚠ ADDED WARNING" satırı var; kılavuzun PDF'inde yazmaz, biz ekledik. r5'te yeni riskli olan bölümlere uyarı metni eklenmedi: "Filament sensor" bölümünde anakarta bağlantı uyarısızdır (üreticiye sorulmalı).

## Üreticiye sorulacak eksikler

Kılavuz bu işlerde önlem yazmıyor. Metni biz tamamlamadık; üretici "uyarı ekleyin" derse yeni revizyon gerekir.

- **9.8 Fans (s. 44):** fanı elle çevirtir, basınçlı hava ve cımbızla temizletir. Fan dururken yapılması ima edilir ("Do not blow compressed air on running fans"), ama **önce yazıcının kapatılması ya da fişinin çekilmesi yazmaz**.
- **9.9 Extruder drive gear (s. 44):** dişliyi temizletip elle çevirtir. **Gücün kesilmesi, nozulun soğuması ve göz koruması (basınçlı hava) yazmaz.**
- **11.5 X-Axis homing fails (s. 53):** baskı kafası kuleye çarpmak üzereyken kabloya yakından baktırır. **Hareket sürerken elin uzak tutulması ve kabloya dokunmadan önce gücün kesilmesi yazmaz.**

## Bilinen sınırlar

- Bölümlerin %64'ü riskli. İşaret tek başına kırmızı uyarı çıkarmaz (uyarı kılavuzun kendi cümlesinden gelir); üretici onay sayfası ve güvenlik föyü uzar.
- Kılavuz kendi içinde çelişir: PETG nozul sıcaklığı s. 37'de 240, s. 47'de 230 °C.
- r5 canlı yapay zekâyla ölçülmedi. Metin r4 ile birebir aynı; son sınav v0.1.116 r4 ile koşuldu.
