# Kararlar

Her karar: tarih · karar · gerekçe · kim. En yeni en üstte.

| Tarih | Karar | Gerekçe | Kim |
| --- | --- | --- | --- |
| 2026-12-08 | Panel kılavuzu veritabanı fonksiyonlarıyla yazar ve yayınlar (`kilavuz_aktar`, `kilavuz_yayinla`, yalnızca servis rolü); davranış `src/lib/manual/paket.ts` `aktarimSql`/`yayinSql` ile birebir (eşdeğerlik testi). Sihirbaz durumu `kurulum_taslagi`'nda; test dosyaları Supabase Storage (`kaynak` özel, `yayin` açık okuma, rastgele adlar) | Ya hep ya hiç yazım, kural veride; panel ile CLI aynı sonucu verir (tasarım: docs/superpowers/specs/2026-12-08-firma-kur-sihirbazi-design.md) | B (Claude) |
| 2026-12-08 | Kulvarlar yalnızca ilk geliştirme dönemi içindi. Bundan sonra iki ortak da her klasörde çalışabilir; karşı tarafın onayı gerekmez. Çakışmayı önlemek için: işe başlarken `docs/durum.md` "Şu an kim neyin üzerinde" tablosuna satır yazılır ve dal erken taslak PR olarak açılır; her adımda push edilir. Panelden firma/ürün/kılavuz kurma işini iki ortak da yapar | Ürün kullanıma geçti; iş bölümü klasör yerine görünür durum kaydıyla yürüsün | B (kullanıcı, pucrix) |
| 2026-12-07 | Yönetim paneli yerel, kendini güncelleyen Electron uygulaması; test dosyaları Supabase Storage, canlıda R2 | Kod bilmeden kullanım, iki bilgisayarda aynı sonuç, barındırma gerekmez (tasarım: docs/superpowers/specs/2026-12-07-yonetim-paneli-design.md) | B |
| 2026-12-07 | Aylık/pilot rapor dosya olarak repoya yazılmaz; `/admin/rapor` sayfasından A4 tek sayfa PDF alınıp müşteriye gönderilir. Veri tek SQL fonksiyonundan (`rapor_ozet`), yalnızca yayındaki ürünler | Müşteri verisi depoda tutulmaz; `musteriler/` A'nın klasörü; tek kaynak ve test edilebilir sorgu | B (Claude) |
| 2026-12-07 | 3D web sıkıştırması `KHR_mesh_quantization` (+ dedup/weld/reorder, isteğe bağlı sadeleştirme); `EXT_meshopt_compression` ve Draco kullanılmaz. Malzeme adı = parça etiketi olduğundan malzemeler asla birleştirilmez | model-viewer meshopt/Draco için harici çözücü betiği (CDN) yükletiyor: ek istek, KVKK ve çevrimdışı riski. Quantize three.js'te yerleşik; tarayıcıda parça seçimi orijinalle birebir doğrulandı | B (Claude) |
| 2026-12-07 | Geçici çalışma adı **Akıllı Ürün Merkezi**; site ve belgelerde bu kullanılır. Kalıcı marka/alan adı sonra | Marka netleşmeden site ve demo ilerlesin; ad tek yerde (`site.ts` `MARKA`) değişir | B (kullanıcı) |
| 2026-12-07 | 3D'nin tek doğru kaynağı `assets_3d` (en yeni kayıt; `Viewer3D`/`modelGetir` buradan okur). `products.model_3d_url` ürün sayfasının "3D var" işaretidir ve aynı GLB'yi gösterir; 3D yüklenince ikisi birlikte yazılır | Sayfa koşulu (`model3dUrl`, A) ile Viewer3D verisi (B) aynı GLB'ye bağlansın; ileride sayfa koşulu doğrudan `assets_3d`'ye taşınabilir (A ile) | B (Claude) |
| 2026-12-07 | /api/chat sağlayıcıdan bağımsız yazıldı (`src/lib/ai/`): LLM yoksa kılavuz alıntısı döner; LLM varsa cevap yalnızca getirilen parçalara atıf yaparsa kabul edilir. Arama şimdilik sözcük tabanlı (embedding modeli kararı açık) | Sağlayıcı/embedding kararı beklemeden uydurmaz çekirdeği çalışsın | A (Claude) |
| 2026-12-07 | **Ortak A = yigittopuz** (çekirdek: QR + kılavuz + AI). **Ortak B = pucrix** (3D/AR, ölçüm, demo motoru, site). CODEOWNERS etkinleştirildi. Supabase organizasyonunda ikisi de Owner | Ortaklar kendileri seçti | A + B |
| 2026-12-07 | Uygulama iskeleti: Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind; Supabase veri modeli taslağı | CLAUDE.md teknoloji kararı; Supabase yokken örnek veriyle çalışır | Claude (PR) |
| 2026-12-07 | Her iki ortak da yazılımcı; saha satış rolü yok. A = çekirdek (QR + kılavuz + AI), B = deneyim ve büyüme (3D/AR + ölçüm + demo motoru). Sahiplik `docs/kulvarlar.md` | Kod çakışmasını klasör sahipliğiyle önlemek; satışı ürün-öncülüğünde yürütmek | A + B |
| 2026-12-07 | Supabase geliştirme projesi: organizasyon `akilli-ürün-merkezi`, proje `akilli-urun-merkezi-dev`, bölge eu-west-1 (İrlanda). Müşteri verisi bu projeye konmaz; üretim ayrı proje | AB bölgesi kuralı; geliştirme ve üretim ayrımı | Claude (tarayıcıdan) |
| 2026-12-07 | Satış "Satış-lite": haftada 4 saat ortak blok, haftada 5 demo, ayda 1 CE danışmanı görüşmesi; OSB saha ziyareti şimdilik yok | Satış için tam zamanlı kişi yok | A + B |
| | Proje kiti depoya eklendi (pluginler, skill'ler, alt ajanlar, MCP'ler) | İki ortağın aynı araçlarla çalışması | |

## Açık kararlar
- [ ] Başlangıç nişi
- [ ] 3D modelleme: B kendisi mi yapacak, proje bazlı serbest modelleyici mi
- [ ] Satış-lite hedefleri 8 hafta sonra yetmezse: komisyonlu satış ortağı, CE danışmanı payı veya yarı zamanlı satışçı
- [ ] İlk gerçek kılavuz hangi üreticiden
- [ ] Kurucu Pilot mu, liste fiyatı mı
- [ ] Dijital Kılavuz paketinde temel AI olacak mı
- [ ] AI sağlayıcı: Claude mu Gemini mi (20 soruluk test)
- [ ] Ortaklık şartları
- [ ] Şirket türü ve zamanı
- [ ] Marka adı ve alan adı

## 2026-12-07: Onay kilidi veritabanında; PDF dışa aktarma üreticinin PDF'i
- Karar: `manuals.status='published'` olması için `approvals` kaydı şart (tetikleyici, servis rolü dahil atlanamaz). Yayındaki kılavuzun onay kaydı değiştirilemez/silinemez.
- Karar: `/api/export` HTML'i onaylı parçalardan üretir; PDF, üreticinin verdiği dosyaya (`pdf_url`) yönlendirir. Sunucuda PDF üretmiyoruz (Türkçe/Almanca yazı tipi gömme ve bağımlılık maliyeti; HTML yazdırılınca PDF olur).
- Gerekçe: "üretici onayı olmadan yayın yok" kuralı uygulama koduna değil veriye bağlı olmalı.
| 2026-12-08 | **Satış demosu istisnası:** demo ürün/kılavuz TASLAK kalır (onay kilidi ve `approvals` değişmez); `products.demo_until` (en geç 30 gün) ile işaretlenir. `/api/chat` taslak parçaları yalnızca `demo: true` isteğine, ürün yayında değilse ve süre dolmamışsa okur; `/p`, `/c`, dışa aktarma yalnızca yayındakini görür. Demo sohbeti `chat_logs`'a yazılmaz. Süre dolunca demo silinir | Üretici onayı olmadan yayın yok kuralını bozmadan, onaysız herkese açık kaynaktan hazırlanan demo sohbette çalışsın. Kapsam daraltma: bayrak + süre + yayında olmama üçü birden şart | A (B isteği) |
| 2026-12-08 | **Üretici onayı bağlantıyla; PDF'ten otomatik ön işleme.** (1) Üreticinin yetkilisi panele girmeden, tek kullanımlık süreli bağlantıdan (`/onay/<jeton>`) taslak kılavuzu okuyup adı ve unvanıyla onaylar ya da değişiklik ister; onay yine `kilavuz_yayinla` + `approvals` ile yazılır. Jeton yalnızca özetle saklanır; onay, bağlantı oluşturulduğu andaki içeriğe verilir (içerik özeti). Panelde elle onay girişi (telefon/yazılı onay için) kalır. (2) Sihirbaz 4. adım: 3. adımdaki PDF'ten anahtarsız otomatik paket (`src/lib/manual/isle.ts`; bölümleme, risk, hata kodu; çeviri ve parça etiketi yok), aynı doğrulama ve taslak aktarımı; ayrıntılı işleme `/kilavuz-isle` olarak kalır | Serbest yazı onay metni üreticinin gerçekten onayladığını kanıtlamıyordu; her kılavuz için Claude Code oturumu açmak da panelin amacına (üretim hattı) ters. Kapsam: otomatik yol metni yeniden yazmaz, kılavuza bilgi eklemez; çıktı yine taslak ve üretici onayına tabi | A |
| 2026-12-08 | **Tek tıkla yedek ve ortaklar arası aktarım** (`/admin/veri`): zip biçimi (`src/modules/yedek/`), yükleme her zaman birleştirir ve silmez; yayınlanmış kılavuz yedekteki onayla girer, hedefte daha yeni/aynı tarihli yayın varsa eski revizyon yayına dönmez ("superseded" girer). Ölçüm verisi, onay bağlantısı jetonları ve demo ürünleri yedeğe girmez | İki ortak (ve TEST/CANLI) aynı içeriği elle SQL taşımadan paylaşsın; onay kilidi ve içerik kilidi aşılmasın (yeni yol yok, mevcut fonksiyonlar kullanılır). Sınır: zip en çok 60 MB (sunucu eylemi gövde sınırı) | A |
