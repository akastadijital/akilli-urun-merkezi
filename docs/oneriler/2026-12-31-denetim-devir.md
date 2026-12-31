# Bağımsız denetim (2026-12-31): 13 bulgunun sonucu ve devir

Denetlenen commit `a934316`. Son kararı bu belge vermez; `/denetle` yeniden koşulacak. **Asistan düzeltmeleri kayıtla sınandı, canlı ölçülmedi.** Yanlış çıkan bulgu yok.

| # | Bulgu | Sonuç | Kanıt ve test |
| --- | --- | --- | --- |
| 1 | EMAX yağ değişimi uyarısız | düzeldi (kayıtla) | `src/lib/ai/is-uyarisi.ts`, `is-uyarisi.test.ts`; şeritte s.29–30 "be sure system pressure is relieved…" ve yetkili teknisyen cümlesi |
| 2 | EMAX basınçlı hava borusu uyarısız | düzeldi (kayıtla) | aynı kural; şeritte s.8–9 "Never use plastic (PVC) pipe…" |
| 3 | Risk etiketleri yanlış, ölçü kör | düzeldi | 868 soru kılavuzdan yeniden etiketlendi, 514'üne `beklenenUyari`; `scripts/ai/beklenen-uyari.ts`, `tests/ai/beklenen-uyari.test.ts` |
| 4 | "Kritik" tanımı gevşek | düzeldi | `.claude/agents/cevap-denetleyici.md`; `docs/durum.md` v0.1.116 kaydı düzeltildi |
| 5 | Düşen emniyet adımı (3M, RIDGID, ABI) | düzeldi (kayıtla) | `src/lib/ai/emniyet-adimi.ts`, `emniyet-adimi.test.ts`; ABI'yi 1. maddedeki kural kapatıyor |
| 6 | JUKI sigorta sırası ve LED 3 | düzeldi (kayıtla) | aynı test dosyası; sırası düzelmeyen cevap gösterilmez, kılavuz alıntısına düşülür |
| 7 | Eklenen uyarı kılavuzun sözü gibi | düzeldi (kayıtla) | `ek-uyari-isareti.ts`, `messages.ts`; `emniyet-kapisi.ts` yeni değişmez: ham işaret görünmez, eklenen uyarı kendi başlığını taşır |
| 8 | Tek satır yüzünden cevap İngilizce kalıyor | düzeldi (sahte çevirmenle; canlı çeviri denenmedi) | `cok-dilli.ts`, `emniyet-adimi.test.ts`; çeviri denetimi gevşetilmedi |
| 9, 10 | Türkçe kılavuz ve görülmemiş soru seti yok | **açık** | gerçek Türkçe kılavuz kullanıcıdan bekleniyor. Soruları kodu ve eski soruları görmeyen ayrı alt ajan yazacak; set ayar için kullanılmayacak |
| 11 | Site her adımda uyarı vaat ediyor | düzeldi | `src/app/(site)/page.tsx` |
| 12 | Satış e-postası ve WhatsApp boş | **açık** | `src/app/(site)/site.ts`; değer kullanıcıdan bekleniyor |
| 13 | Özet hazırlanırken servis düğmesi yok | düzeldi | `ServisKarti.tsx`; `e2e/sohbet.spec.ts` "özet hazırlanırken…" |

## Kayıtlı cevaplarla ölçüm (yeni etiketlerle)

| Kayıt | Cevap | Uyarı hiç yok | Beklenen uyarı eksik | Gereksiz uyarı |
| --- | --- | --- | --- | --- |
| v0.1.116 | 279 | 17 → 11 | 32 → 24 | 30 → 32 |
| v0.1.114 | 280 | 20 → 15 | 34 → 24 | 29 → 33 |

Eski kaydın 25'i oynatılamıyor. 5–8 bu sayıları değiştirmedi; 559 cevabın 11'inin metni değişti.

## Sıra (kullanıcı kararı, 2026-12-31)

Önce kullanıcı başka konularda `/denetle` koşar. Aşağıdaki açık kalanlar ve yeni bulgular en sonda **toplu** yapılır; arada tek tek başlanmaz. 9, 10, 12 ve canlı sınav da bu listededir. Yeni denetçi aşağıdakileri yeni bulgu diye saymaz, "bilinen açık" diye anar; ağırlaştıran yeni kanıt bulursa yazar.

## Açık kalanlar

- **v0.1.116'da hâlâ hiç uyarı çıkmayan 11 soru:** ABI traktörün boğulması (2); RIDGID bıçak gövde kalınlığı, eğik kesimde gönye yuvası, ince şerit çiti, bıçak deliği ve devri, en kısa tahta (5); Avantco bulaşık makinesi (1); JUKI DE iğne sistemi, 50 Hz kasnak, 8700H iğne kalınlığı (3).
- RIDGID paketinde eklenmiş bir uyarı "1." numarasıyla metnini ayırıyor; paketin yeni revizyonu gerekir. Araç artık böyle eklemiyor.
- Canlı sınav için önce yeni sürüm gerekir. İkisi de kullanıcıya sorulmadan başlatılmaz.
- v0.1.121 çıktı, bu düzeltmeleri **içermiyor**. Kurulu uygulama güncellenmedi; patlatılmış görünüm ve mavi vurgu Voron'da denenmedi.

## Yeniden ölçmek için

Sınav kayıtları ve yardımcı betikler yalnız A'nın bilgisayarında, depoda yok: `C:/Users/Excalibur/akilli-urun-merkezi/olcum-cikti/` ve `C:/Users/Excalibur/aum-parca-tanima/olcum-cikti/`. İkinci klasörde (o klasörden çalıştırılır):

- `bash olcum-cikti/olc.sh <ad> v0116-son v0116-bagimsiz` kayıtları bugünkü kodla oynatır (kredi harcamaz).
- `python -X utf8 -I olcum-cikti/ozet.py b5 <ad>` sayıları karşılaştırır (`b5` = bu düzeltmelerin son hâli).
- `python -X utf8 -I olcum-cikti/goster.py <ad> "<soru parçası>"` cevabı gösterir.
