---
name: demo-hazirla
description: Hedef bir firmanın herkese açık katalog veya kılavuz PDF'inden, o firmanın logosu ve makinesiyle çalışan kişiselleştirilmiş QR demo sayfası hazırlar. Satış için yeni bir firmaya demo gönderilecekken kullan.
---

# Kişisel demo hazırlama

Sahip: Ortak B (`scripts/demo/`, `demolar/`, `src/app/demo/`). Sohbet ve indirme bileşenlerini A'nın export ettiği halde kullan, kopyalama (`docs/sozlesmeler.md` bölüm 5). Satışçı olmadığı için hedef: bir demo bir iş gününde hazır; gönderimi haftalık satış bloğunda sırayla yapan ortak `satis/takip.csv`'ye işler.

Girdi: Firma adı, web sitesi, açık PDF (katalog veya kılavuz), hedef dil(ler), (varsa) yetkili kişinin adı.
Çıktı: `demolar/<firma>/` altında demo verisi, demo linki, QR görseli ve gönderim mesajı taslağı.

## Adımlar

1. **Kaynak kontrolü:** Sadece firmanın herkese açık yayımladığı belgeleri kullan. Kaynak URL'lerini `demolar/<firma>/kaynaklar.md`'ye yaz.
2. **Tek ürün seç:** Firmanın en çok ihraç edilen veya en karmaşık görünen tek bir modelini seç. Seçim gerekçesini bir satırla yaz.
3. **Hızlı işleme:** `kilavuz-isle` adımlarının hafif sürümünü uygula: bölümleme, hata kodları, 1 yabancı dil (hedef pazarın dili; bilinmiyorsa İngilizce + Almanca). Tam denetim gerekmez ama risk işaretleme zorunlu.
4. **Demo sayfası:** `/demo/<firma>/<model>` altında ürün sayfası: firma logosu, model bilgisi, PDF indirme, kaynaklı AI sohbet, servis aktarma butonu. 3D model yoksa 3D sekmesini gizle.
5. **Kontrol:** Playwright ile 375px genişlikte aç, ekran görüntüsü al. 5 örnek soru sor; cevapların kaynaklı ve doğru olduğunu doğrula.
6. **QR:** Demo linki için QR PNG üret.
7. **Gönderim mesajı:** WhatsApp/LinkedIn için en fazla 4 cümlelik Türkçe mesaj taslağı: kişinin adı, makinenin adı, "kendi makinenizle deneyin" çağrısı, link. Randevu isteme; denemeye davet et.

## Komutlar (biçim: `demolar/README.md`)
- Adım 1–3 sonrası: `demolar/<firma>/demo.json` + `demolar/<firma>/<model>/paket.<dil>.json` (A'nın paket biçimi), sonra `npm run demo -- denetle demolar/<firma>`. Hata varsa durma noktası.
- Adım 6–7: `npm run demo -- hazirla demolar/<firma> --site https://<site> --takip` → `qr.png`, `mesaj.md`, `satis/takip.csv` satırı.
- Her hafta: `npm run demo -- suresi-dolan`; listelenenleri sil.
- Satış bloğunda: `npm run demo -- kuyruk` (haftada 5), elle gönder, `npm run demo -- asama <firma> gonderildi`; görüşme/pilot olunca yine `asama`. Oran: `npm run demo -- ozet`.

## Kurallar
- Demo sayfasına "Bu bir tanıtım demosudur, firmanın resmi kılavuzu değildir" notunu ekle.
- Demo verisini 30 gün sonra silinecek şekilde etiketle.
- Firma hakkında kaynaklarda olmayan iddia yazma.
