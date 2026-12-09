# Üst seviye: fark yaratan işler ve sağlam temel

**Yazan:** A (yigittopuz), 2026-12-09 · **Durum:** sürüyor; ilk dilim birleşti

## Ölçüt
Bir iş listeye ancak şunlardan birini yapıyorsa girer: (1) Türkiye'de makine üreticisine başka kimsenin vermediği bir şey verir, (2) 2023/1230'a uyumu kanıtla gösterir, (3) değişmez kuralların (uydurmama, risk uyarısı, kişisel veri yok, onaysız yayın yok) kırılmasını imkânsız kılar.

## Yapıldı (2026-12-09)
| İş | Neden fark | Nerede |
| --- | --- | --- |
| Güvenlik föyü | Yönetmelik temel güvenlik bilgisinin basılı verilebilmesini ister; föy onaylı riskli bölümlerden tek tıkla çıkar, makinenin yanına asılır, kalıcı adrese bağlanır | `/api/export?format=guvenlik`, `src/lib/export/guvenlik.ts` |
| 2023/1230 uyum denetimi | Üreticiye "uyumluyuz" demek yerine madde madde kanıt: kimlik, onay, indirme, dil, 10 yıl erişim, basılı kopya, föy, servis | `/admin/uyum`, `src/lib/uyum/` |
| Emniyet regresyon kapısı | Her kılavuz paketinde değişmezler otomatik sınanır; ilk koşuda iki gerçek açık buldu | `src/lib/ai/emniyet.test.ts` |
| Talimat enjeksiyonu algılama | Sağlayıcısız yolda bile "ignore previous instructions" kılavuz alıntısı döndürmez | `src/lib/ai/enjeksiyon.ts` |
| Günlük dili anlayan asistan (anahtarsız) | Operatör "bant takıldı, öttü" yazar, kılavuzun terimini bilmez | `src/lib/ai/esanlam.ts`, PR #65 |

## Sıradaki (öncelik sırasıyla)
1. **Hedef pazar dilleri alanı** (`products` veya firma düzeyinde): uyum denetiminde dil maddesi "uyarı"dan kesin "tamam/eksik"e geçer. Migration + sihirbaz alanı (B ile).
2. ~~**Çevrimdışı kılavuz (PWA)**~~ **yapıldı (2026-12-10)**: `public/sw.js`, `CevrimdisiKayit`; ayrıntı kararlar.md. Telefonda gerçek kullanım için HTTPS alan adı gerekir.
3. ~~**Uyum raporu PDF'i üreticiye**~~ **yapıldı (2026-12-10)**: `/admin/uyum/dosya?urun=<slug>`, A4, imza alanlı; satışta "uyum dosyası" olarak verilir.
4. **GS1 Digital Link uyumlu QR** (GTIN varsa `/01/<gtin>` → kalıcı `/p/<slug>`): ileride AB Dijital Ürün Pasaportu ile aynı QR. Kalıcı adres değişmez, yalnızca takma ad eklenir. **Çözücü yapıldı (2026-12-10)**: `/01/<GTIN>` yönlendirmesi; basılı QR dönüşümü alan adına bağlı.
5. ~~**Kılavuz kalite puanı**~~ **yapıldı (2026-12-10)**: `src/lib/manual/kalite.ts`, `npm run kilavuz -- kalite`, sihirbaz 5. adım kutusu.
6. **Canlı LLM ile** sağlayıcı testi + sorgu yeniden yazma (anahtar gelince); emniyet kapısı sağlayıcılı yol için de koşar (kayıtlı cevaplarla).

## Temel (bozulmaz düzey) için kalan
- Dağıtık hız sınırı ve tam CSP (barındırma kararıyla).
- Üretimde `SITE_URL` ve `UYGULAMA_ORTAMI` zorunlu denetimi (eksikse açılışta hata).
- Canlı DB'de migration geçmişi ile depo eşitliği denetimi (Gelişim ekranı gösteriyor; CI kapısı değil).
