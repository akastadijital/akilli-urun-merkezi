# Ortak bağlam (tek sayfa)

İki ortak ve iki Claude Code oturumunun aynı şeyi bilmesi için. Uzun doküman: `docs/proje-tanitim.md`. Canlı durum: `docs/durum.md`. Burası nadiren değişir; değişirse `docs/kararlar.md`'ye de yaz.

## Ne yapıyoruz
Üreticinin ürününe konan tek kalıcı QR → telefonda ürün sayfası: 2023/1230 uyumlu çok dilli kılavuz + yalnızca onaylı kılavuzdan, sayfa numarasıyla cevap veren AI servis asistanı. 3D/AR ve ölçüm ek modül. İlk hedef: ihracatçı makine KOBİ'si (15–150 çalışan). Hizmet anahtar teslim: müşteri kılavuzu verir, biz işleriz, müşteri onaylar.

## Tek cümlelik sınırlar (asla bozulmaz)
1. Her şey `products` kaydına bağlı; `/p/<slug>` ve `/c/<firma>` adresleri kalıcı.
2. AI uydurmaz: kaynak + sayfa, yoksa servise aktarır; riskte kırmızı uyarı + yetkili teknisyen.
3. Son kullanıcıdan kişisel veri alınmaz (yalnızca oturum id, ürün kodu, dil).
4. Üretici onayı olmadan yayın yok.
5. Mobil öncelikli, 375px.

## Kimiz, kim ne yapar
- **A: çekirdek** (QR sayfası, kılavuz hattı, AI, çekirdek şema)
- **B: deneyim ve büyüme** (3D/AR, ölçüm, demo motoru, site, `/admin`)
- **A = yigittopuz, B = pucrix** (2026-12-07, `docs/kararlar.md`). Kulvarlar ilk geliştirme içindi; 2026-12-08'den beri ikisi de her yerde çalışır, eşgüdüm `docs/durum.md` "Şu an kim neyin üzerinde" tablosuyla.
- Satış ayrı kişi değil: haftada 4 saat ortak blok, demo otomasyonu.

## Ortak sözcükler
- **Ürün pasaportu** = `products` kaydı. **Kılavuz parçası** = `manual_chunks` satırı. **Parça etiketi** = `part_tag` / `parts.tag` (makinenin fiziksel parçası, örn. `basinc_sensoru`); 3D'de tıklanan şey de budur.
- **Risk** = yüksek voltaj, basınç, sıcak yüzey, hareketli parça, emniyet sensörü, LOTO, kimyasal.
- **Aktarma (handoff)** = AI bilmiyor, firmanın servisine gidiyor.
- Teknik terim çevirisi: `docs/terim-sozlugu.md`.

## Ortak varlıklar (tek doğru kaynak)
| Ne | Nerede |
| --- | --- |
| Arayüz tipleri | `src/lib/contracts.ts` |
| Veri modeli | `supabase/migrations/` (sahiplik: `docs/veri-modeli.md`) |
| Ortam değişkenleri adları | `.env.example` (değerler yalnızca `.env.local`) |
| Kararlar | `docs/kararlar.md` |
| Kim ne üzerinde | `docs/durum.md` |
| Müşteri/satış notları | `satis/takip.csv` (B yazar, herkes okur) |

## Çalışma sözleşmesi
- Oturum başı: Claude `docs/baglam.md` + `docs/durum.md`'yi okur, sen kulvarını söylersin.
- Oturum sonu: `docs/durum.md`'de kendi satırını güncelle (ne bitti, ne takıldı, karşı tarafa isteğin var mı).
- Karşı kulvardan bir şey lazımsa: `docs/durum.md` "İstekler" tablosuna yaz, kodunu kendin değiştirme.
- Claude Code oturumları kişiseldir; ortak hafıza depodaki bu dosyalardır. Sohbette karar verdiysen dosyaya yaz.
