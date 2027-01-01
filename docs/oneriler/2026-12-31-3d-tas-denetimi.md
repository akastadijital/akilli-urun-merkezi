# "3D, AR ve taş showroom" denetimi (1a43112): 15 bulgunun sonucu

Denetimin kararı REDDEDİLDİ idi. Her bulgu önce kodda doğrulandı; geçersiz çıkan yok. "Düzeldi" = düzeltmesi yazıldı ve testi eski kodda düşüp yenisinde geçti. PR'lar birleşti (sürüm v0.1.125) ve iki migration 2026-12-31'de TEST'e uygulandı. TEST'te denenen: veritabanı kilitleri (onaysız model, parça adı ve kanıtsız stok reddedildi), anon yetkileri ve taş plakası sayfasında gizlenen stok ile fiyat. **Denenmedi:** panelde 3D onayı ve taş bildirimi girme, yeni ekranlar.

| No | Önem | Sonuç | Ne değişti | Kanıt | PR |
| --- | --- | --- | --- | --- | --- |
| 1 | Kritik | Düzeldi | Yayındaki üründe model ve parça bilgisi üretici onayı olmadan değişmez; kural `products`, `assets_3d`, `parts` tetikleyicilerinde | `supabase/migrations/20270109090000_core_3d_onay.sql` `uc3d_kilidi`, `model_yayinla`; `tests/db/3d-onay.test.ts` "model adresi, model kaydı ve parça bilgisi reddedilir…", "taslak ürün serbesttir; onaysız modelle yayına geçemez" | #365 |
| 2 | Önemli | Düzeldi | Plaka sayısı parçaları plakaya yerleştirerek bulunur; kesirler toplanmaz | `src/modules/tas/yerlesim.ts`; `hesap.test.ts` "kesirleri toplamaz, parçaları yerleştirir…", `yerlesim.test.ts` (400 rastgele durum) | #367 |
| 3 | Önemli | Düzeldi | "1.250" gibi iki türlü okunan sayı kabul edilmez, nasıl yazılacağı söylenir | `src/modules/tas/hesap.ts` `belirsizSayi`; `hesap.test.ts`, `form.test.ts`, `teklif.test.ts` | #367 |
| 4 | Önemli | Düzeldi | Yalnız tanımlı kanal görünür; alıcısız WhatsApp düğmesi yok | `src/modules/tas/teklif.ts` `kanallar`; `bilesen/ekran.test.tsx` | #367 |
| 5 | Önemli | Düzeldi; **hukukçu bekliyor** | Kılavuzsuz sayfada 7 dilde not, "Kılavuzu iste" ve genel güvenlik kutusu; Uyum ve karnede "denetlenmedi" | `src/app/p/_components/UrunEkrani.tsx` `kilavuzYok`; `UrunEkrani.test.tsx` "kılavuzu olmayan ürün…", `src/lib/uyum/store.test.ts` "yalnız 3D sayfası olan…", `karne.test.ts`, `e2e/urun-sayfasi.spec.ts` (375px) | #366 |
| 6 | Önemli | Düzeldi | Yayındaki plakanın bilgisi ihracatçının kayıtlı bildirimine dayanır (`stone_evidence`); kanıtsız yazma veritabanında reddedilir | `supabase/migrations/20270110090000_core_tas_kanit_olcum.sql`; `tests/db/tas-kanit.test.ts` | #367 |
| 7 | Önemli | Düzeldi | 30 günden eski ya da tarihi bilinmeyen stok ve fiyat alıcıya gösterilmez, tutara ve mesaja girmez | `src/modules/tas/tazelik.ts`; `tazelik.test.ts`, `sayfa.test.tsx` | #367 |
| 8 | Önemli | Düzeldi | Showroom kullanımı kişisel veri olmadan sayılır, 13 ay sonra silinir, gizlilik metninde yazar | `src/app/api/tas-olcum/route.ts`; `route.test.ts`, `tests/db/saklama.test.ts`, `src/lib/gizlilik.test.ts` | #367 |
| 9 | Orta | Kısmen; **insan bekliyor** | Bayi bağlantısı ve AR sitede yapılan kadarıyla anlatılır. Satış e-postası, WhatsApp ve işletici bilgisi boş, uydurulmadı. Showroom'un ana sayfada tanıtımı kararı `docs/durum.md` "Engeller" | `src/app/(site)/page.tsx`; `vaat.test.ts` "AR yalnızca destekleyen telefonlar için…" | #366 |
| 10 | Orta | **İnsan bekliyor** | AR gerçek telefonda denenmedi. Deneme listesi hazır, satırları boş; site "destekleyen telefonlarda" der | `docs/ar-telefon-denemesi.md` | #366 |
| 11 | Orta | Düzeldi | Yalnız 3D sayfa 375px'te uçtan uca sınanır | `e2e/urun-sayfasi.spec.ts` (`/p/pk-200-3d`) | #365 |
| 12 | Orta | Kısmen; **insan bekliyor** | Çeviri denetçisi arayüz metinlerine de bakar; `src/modules/tas/metin.ts` üzerinde koştu (kritik yok). Arapçayı ana dil konuşuru okumadı, liste hazır | `.claude/agents/ceviri-denetleyici.md`; `docs/tas-arapca-kontrol.md` | #366, #367 |
| 13 | Önemli | Düzeldi; TEST'te yayında (2027-01-01) | PK-200 Rev. 1.2: "Günlük temizlik" riskli; E-12 ve E-07 çözümleri bölümün bütün şartlarını taşır. Paket denetimi bu iki hatayı artık uyarır | `src/lib/manual/emniyet-sarti.ts`; `emniyet-sarti.test.ts` | #366 |
| 14 | Önemli | Düzeldi | Onayda ölçü ve üç yönden görünüm gösterilir; gerçek makineyle karşılaştırma zorunlu ve kayıtlı. "Yanlış olamaz" kararı düzeltildi | `src/modules/viewer3d/UcGorunum.tsx`; `tests/db/3d-onay.test.ts` "…ölçüsü doğrulanmamış onay reddedilir" | #365 |
| 15 | Küçük | Düzeldi | Etiket adedi stok kadar (lot başına en çok 200) | `src/modules/tas/etiket.ts`; `etiketler.test.tsx` | #367 |

## Paket denetiminin yanlış alarmı
Kural depodaki 11 pakette koştu: 568 bölümde yanlış alarm 0. Hata kodu kuralı için veri azdır: çözüm adımı yazılı kod yalnız üç PK-200 paketinde var (6 kod); JUKI EN'in 33 kodunda çözüm yazmıyor. Yeni bir müşteri kılavuzunda yanlış alarm oranı bilinmiyor.

## Yetki, güvenlik ve çeviri denetçileri
- **#365, yetki:** ilk turda 2 kritik, 6 önemli bulgu (taslağa alınan ürüne "eski" işareti ya da sahte yedek onayı yazarak kilidi açmak gibi). Hepsi kapatıldı; ikinci turda kritik yok, 2 önemli bulgu kapatıldı.
- **#367, yetki:** kritik yok, 3 önemli bulgu kapatıldı.
- **#366, güvenlik:** kritik yok. Kapatılan önemli bulgu: kılavuzsuz sayfa "kılavuz cihazınıza kaydedildi" diyordu.
- **Çeviri:** kritik yok, 4 orta bulgu düzeltildi. Arapça için ana dil onayı yoktur.

## Bilinen sınırlar
- Servis anahtarı sahibi depodaki onaylı 3D dosyasının üstüne yazabilir. Veritabanı görmez; panel dosyayı onaydaki özetle karşılaştırıp uyarır.
- Kuraldan önce yayınlanmış modeller onaysız açık kalır; panel ve İşler "Onay kaydı yok" yazar.
- Aynı anda yazma (satır kilidi) gerçek eşzamanlılıkla sınanmadı.
- Paket denetimi emniyet şartının varlığına bakar, adımların sırasına bakmaz.

## Rev. 1.2'yi TEST'e yükleme (2027-01-01'de yapıldı)
SQL üretilir, SQL Editor'da çalıştırılır; komut veritabanına dokunmaz. Her dil için (tr/en/de; revizyonlar `Rev. 1.2 (ÖRNEK)`, `(EXAMPLE)`, `(BEISPIEL)`):

```powershell
npm run kilavuz '--' aktar musteriler/ornek-makine/pk-200/islenmis/paket.tr.json --cikti pk200-tr-aktar.sql
```

```powershell
npm run kilavuz '--' yayinla --urun pk-200 --dil tr --revizyon "Rev. 1.2 (ÖRNEK)" --onaylayan "TEST — üretici onayı değildir" --not "Kanıt: Örnek veri, 2026-12-31. Gerçek üretici onayı değildir, deneme kaydıdır" --cikti pk200-tr-yayin.sql
```
