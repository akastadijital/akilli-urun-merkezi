# Yönetim paneli: kendini güncelleyen masaüstü uygulaması — tasarım

Tarih: 2026-12-07 · Yazan: B (pucrix) Claude oturumu · Durum: onay bekliyor

## Neden

İki ortak hızla kod ve özellik ekliyor; ne yapıldığını takip etmek zorlaştı. Bugün oluşturma işleri komut satırına
(`npm run demo`, `npm run 3d`, `npm run kilavuz`), Claude Code skill'lerine, Supabase SQL Editor'a ve `/admin`
sayfalarına dağılmış durumda; kod bilmeden hiçbiri yapılamıyor.

İstenen: **kod bilmeden** kullanılan, **her bilgisayarda aynı sonucu veren**, sade ve şık **tek bir masaüstü
uygulaması (exe)**. İki iş görür:

1. **Takip:** neler geliştirildi, ne yeni geldi, ne bekliyor.
2. **Oluşturma:** firma ve ürün eklemek, kılavuzu yüklemek, QR üretmek, demo ve 3D hazırlamak, rapor almak.
   Yeni bir oluşturma özelliği koda eklendiğinde, uygulama güncellenir ve özellik hemen kullanılabilir.

Kullanıcılar yalnızca iki ortak (üretici tarafı). **İki ortak da her şeyi, istediği zaman oluşturabilir**; uygulamada kulvar ayrımı yoktur (kulvarlar yalnızca kodu kimin yazdığıyla ilgilidir). Son kullanıcı deneyimi (telefonla QR okutmak, AR) bu uygulamanın
konusu değildir; oluşturulan sayfa uygulama içinde **önizlenir**.

## Hedefler

1. Tek tıkla kurulan, açılışta kendini güncelleyen Windows uygulaması; iki bilgisayarda hep aynı sürüm.
2. Oluşturulan her şey ortak veritabanına ve dosya deposuna yazılır; hangi bilgisayardan bakılırsa aynı sonuç.
3. **Gelişim** ekranı: elle bilgi girilmeden mevcut kaynaklardan okunur.
4. **Firma kur** sihirbazı: firma → ürün → kılavuz → kontrol → önizleme → onay → yayın → QR; her firmanın hangi
   adımda olduğu görünür.
5. Komut satırındaki dış işler (demo, gönderim kuyruğu, 3D, rapor, ölçüm) düğmeyle.
6. **Test ortamı:** gerçek servis numarası/e-postası olmadan somut deneme; servise aktarım uygulamada görünür.

## Hedef olmayanlar

- Uygulamanın internette barındırılması (ilk gerçek müşteride QR sayfaları için ayrıca yapılacak).
- Telefon/QR/AR ile son kullanıcı testi.
- Müşteri (üretici) girişi, rol sistemi; macOS/Linux sürümü (ileride).
- İnternetsiz çalışma (veri ortak depoda).
- Kılavuz işlemenin insan kontrolü olmadan otomatik yayına gitmesi.
- Kalıcı marka / alan adı kararı.

## Anti-hedefler (çalışsa bile başarısızlık sayılır)

- İki bilgisayarda farklı sonuç: durumun yerel dosyada kalması ya da ortakların farklı sürümde çalışması.
- Gizli anahtarların exe dosyasına, depoya ya da düz metin dosyaya girmesi.
- Uygulamanın projenin değişmez kurallarını delmesi: üretici onayı olmadan yayın yok, AI uydurmaz, son kullanıcıdan
  kişisel veri yok, `/p/<slug>` ve `/c/<firma>` kalıcı. Uygulama bu kuralları kolaylaştırır, atlatmaz.
- Elle güncellenmesi gereken bir "durum" ekranı.

## Kısıtlar

- Yığın: Next.js 16 (App Router) + TypeScript + Tailwind v4 + Supabase (AB) + Cloudflare R2. Uygulama aynı kod
  tabanından çıkar; ayrı bir kod tabanı açılmaz.
- Kulvarlar (`docs/kulvarlar.md`): çekirdek tablolar (`companies`, `products`, `manuals`, `manual_chunks`,
  `approvals`, `chat_logs`) ve kılavuz hattı (`src/lib/manual/`, `scripts/kilavuz/`) A'nın. Uygulama bunlara A'nın
  mevcut mantığını **kullanarak** yazar (paket doğrulayıcı, aktar/yayınla kuralları); A'nın klasörlerinde değişiklik
  gerekirse A'nın onayıyla PR. B'nin klasörleri: `src/app/admin/`, `src/modules/*` (B'ninkiler), `scripts/demo|3d`,
  `demolar/`, `satis/`, `*_ext_*` migration'lar.
- Yeni tablo = RLS + `tests/db/migrations.test.ts` testi. Bağımlılık eklemeleri ayrı küçük PR.
- Müşteri kaynak dosyaları depoya girmez (bugünkü kural); uygulama bunları özel depolamaya yükler.

## Yaklaşımlar

| | Ne | Artı | Eksi |
| --- | --- | --- | --- |
| **A (seçildi)** | Yerel, kendini güncelleyen exe: uygulamanın tamamını içinde çalıştırır; veri ortak (Supabase + R2) | Barındırma gerekmez; ağır işler (3D, PDF) bilgisayarda rahat çalışır; güncelleme otomatik, iki ortak aynı sürümde | Anahtarlar iki bilgisayarda (şifre kasasında); exe büyük (150–250 MB) |
| B | Sunucuda panel (Cloudflare) + paneli açan ince exe | Anahtarlar sunucuda; telefondan erişim | Barındırma ve uyarlama; Workers'ın CPU/bellek sınırları ağır işlerde dar; telefon erişimi istenmiyor |
| C | Yalnızca web paneli, tarayıcıdan | En az iş | İstenen exe yok; yine barındırma gerekir |

Ortaklar A'yı seçti (2026-12-07). İlk eğilim B'ydi; ortakların ihtiyacının son kullanıcı testi değil oluşturma
olduğu netleşince barındırmanın tek gerekçesi (telefondan erişim) düştü.

## Kararlaşanlar

### Uygulama kabuğu
- **Electron** (Node'u içinde taşır; Next.js sunucusu, `gltf-transform`, QR, PDF işleri Node ister. Tauri de
  Node'u yan süreç olarak taşımak zorunda kalırdı). Next.js `output: "standalone"` derlemesi, uygulama içinde
  `localhost`'ta rastgele bir bağlantı noktasında başlar; pencere onu açar. Bağlantı noktası yalnızca `127.0.0.1`.
- Panel arayüzü mevcut `/admin` altında büyür (B'nin klasörü). Masaüstü uygulamasında Basic Auth gerekmez
  (yalnızca yerel); `/admin` korumasını uygulama dışında çalışırken bugünkü gibi sürdür.

### Kurulum, güncelleme, sürüm birliği
- GitHub Actions, main'e her birleşmede Windows kurulum dosyasını derler ve **GitHub Releases**'e koyar
  (`electron-builder` + `electron-updater`).
- Uygulama açılışta yeni sürümü denetler, indirir, kullanıcıya "yeniden başlat" der. Yeni sürüm kurulmadan oluşturma
  işlemleri **kilitlenir** (salt okuma serbest): böylece iki ortak hiç farklı sürümle veri yazmaz.
- Depo özel olduğu için güncelleme denetimi salt okunur bir GitHub belirteci ister; bu belirteç diğer anahtarlarla
  birlikte şifre kasasında durur (aşağıda). İmzasız kurulum (ilk açılışta Windows uyarısı) kabul edildi.

### Anahtarlar
- İlk açılışta "Kurulum" ekranı: Supabase adresi + yayınlanabilir anahtar + **servis anahtarı**, (canlıda) R2 erişim
  anahtarları, GitHub salt okunur belirteci, isteğe bağlı Anthropic anahtarı. Ayrıca kullanıcı kim: A mı B mi
  (kayıtlarda "sorumlu" alanı için).
- Saklama: Electron `safeStorage` (Windows DPAPI). Exe dosyasında, depoda, düz dosyada asla yok. "Anahtarları sıfırla"
  düğmesi; anahtar Supabase/R2/GitHub tarafında iptal edilip yenilenebilir.
- Ortaklar anahtarı birbirlerinden alır (şimdilik `.env.local` yalnızca A'da); uygulama anahtarı göstermez, yalnızca
  "geçerli / geçersiz" der.

### Ortamlar ve test
- Bugünkü Supabase projesi (`bmfrfdhmqjhiitczlnqw`) **test ortamıdır**; içindeki her şey test. Canlı ortam ilk
  gerçek müşteride ayrı bir Supabase projesi olarak açılır; uygulama ortamı anahtar setine göre seçer ve üst
  çubukta her zaman büyük **TEST** ya da **CANLI** etiketi gösterir. Böylece `companies`'e test işareti gerekmez.
- Hazır iki test firması: **Prusa MINI+** (gerçek kılavuz metni, işlenmiş paket, 117 parça, 22 soru) ve **Örnek
  Makine PK-200** (3D + parça seçimi). Uygulamanın ilk açılışında ikisi "yayında, QR basılabilir" durumda görünür.
  Test ortamında onay kaydı "TEST — üretici onayı değildir" diye yazılır. İçerik internette yayınlanmadığı için
  Prusa telifi açılmaz.
- **Test gelen kutusu:** servis WhatsApp/e-posta boş. Önizlemede asistana soru sorulur; asistan servise aktardığında
  kayıt uygulamadaki "Gelen kutusu"nda görünür (zaman, firma, ürün, dil, konu, risk). Kaynak: `chat_logs`
  (`handoff = true`, A'nın `v_chat_ozet` görünümü). Soru metni ve kişisel veri yok. Aktarılan soruların `topic`
  alanı bugün boş (A'ya açık istek); düzelene kadar konu "—".

### Ekranlar

```
┌ TEST ┬ Akıllı Ürün Merkezi ─────────────────────── B · v0.4.2 ┐
│ Gelişim │ Firmalar │ Demolar │ 3D │ Ölçüm │ Raporlar │ Gelen kutusu │
└─────────┴──────────┴─────────┴────┴───────┴──────────┴──────────────┘
```

1. **Gelişim** — GitHub'dan: son birleşen PR'lar (başlık, kim, ne zaman, kulvar a/b), açık PR'lar ve CI durumu;
   uygulamanın sürüm notları ("bu sürümde gelenler", birleşen PR başlıklarından otomatik); depodaki
   `docs/durum.md` "İstekler" ve "Engeller", `docs/kararlar.md` son kararlar; veritabanından firma/ürün/yayındaki
   kılavuz sayısı ve uygulanmış migration'lar ile depodaki migration'ların farkı ("uygulanmamış migration var").
   Son açılıştan beri yeni olanlar vurgulu.
2. **Firmalar** — kartlar: ad, logo, ürün sayısı, kurulum adımı. "Yeni firma" sihirbazı açar.
3. **Demolar** — demo paketi yükle (aşağıda) → doğrula → QR + mesaj; gönderim kuyruğu (haftada 5, mesajı kopyala,
   numarasız WhatsApp bağlantısı), aşama düğmeleri, dönüşüm özeti. Mesajlar otomatik gönderilmez (mevcut karar).
4. **3D** — GLB/glTF seç → denetim (malzeme adı = parça etiketi, 5 MB) → hazırla (bilgisayarda) → ürüne bağla
   (R2'ye yükle, `assets_3d`/`parts`).
5. **Ölçüm** — bugünkü `/admin` hunisi.
6. **Raporlar** — bugünkü `/admin/rapor` (aylık / pilot, PDF kaydet).
7. **Gelen kutusu** — yukarıdaki test gelen kutusu.

### Firma kur sihirbazı

```
1 Firma      unvan, logo, servis kanalı (testte boş)   → kalıcı /c/… önerilir, düzenlenebilir
2 Ürünler    ad, model, seri aralığı, fotoğraf         → kalıcı /p/… önerilir, düzenlenebilir
3 Kılavuz    PDF seç (özel depoya yüklenir), dil, revizyon, tarih
4 İşleme     ilk sürüm: "Claude Code'da /kilavuz-isle çalıştırın" yönergesi + çıkan paketi (paket.<dil>.json ve
             test-sorulari.<dil>.json) seç → A'nın doğrulayıcısı + kalite soruları çalışır → taslak olarak aktarılır
             sonraki sürüm (A ile): Anthropic anahtarıyla işleme uygulama içinde
5 Kontrol    "üreticiye sor" listesi, risk işaretleri, soru sonuçları — insan onayı adımı
6 Önizleme   taslak ürün sayfası uygulama içinde (asistan dahil, taslağı okuyarak); müşteriye gönderilecek PDF/HTML
7 Onay       onaylayanın adı + unvanı → approvals kaydı → yayın (A'nın yayınla kuralları)
8 QR         ürün başına basılmaya hazır etiket (PNG + A4 PDF), bilgisayara kaydedilir
```

- Sihirbazın ilerleyişi B'nin `_ext_` tablosunda tutulur; yarıda bırakılıp sonra (ya da öbür bilgisayardan)
  sürdürülür.
- Kalıcı adresler 4. adımda çekirdek kayıt oluşurken kilitlenir; uygulama bunu önceden açıkça uyarır ve sonra
  adresin düzenlenmesine izin vermez.
- Zorunlu bilgiler: firma unvanı, logo, servis kanalı (canlıda en az biri; testte boş), her ürün için ad + model,
  her ürün/dil için kılavuz PDF + revizyon + tarih, onaylayanın adı ve unvanı. İsteğe bağlı: seri aralığı, ürün
  fotoğrafı, 3D/CAD, parça listesi, teklif kanalı.

### Dosyalar ve durum (ortak depo)
- Dosyalar (logo, ürün fotoğrafı, kılavuz PDF'i, GLB, QR) **test ortamında Supabase Storage**'a (özel kova; hesap
  ve bağlantı zaten var, yeni hesap gerekmez), **canlı ortamda R2**'ye (proje kararı). Uygulama tek bir depolama
  katmanı üzerinden yazar; geçiş bir ayar değişikliğidir. Müşteri kaynakları özel, yayınlananlar genel kovada. Bugün yerel olan durum B'nin `_ext_` tablolarına taşınır: `satis/takip.csv` →
  satış takibi tablosu, `demolar/<firma>/demo.json` → demo tablosu (+ dosyaları R2). CSV dışa aktarma kalır.
- Demo hazırlama ilk sürümde kılavuzla aynı yolu izler: Claude Code'da `/demo-hazirla` çalışır, çıkan paket
  uygulamaya yüklenir; uygulama doğrular, QR'ı ve mesajı üretir, kuyruğa alır.
- Komut satırı araçları çalışmaya devam eder ama durum yazmaz; durum yalnızca uygulamadan yazılır.

### Görünüm
- Sade, modern: mevcut `/admin` dili (nötr zemin, tek vurgu rengi, tablo görünümü her zaman), açık/koyu tema,
  masaüstü öncelikli (en dar pencere 1024 px). Ayrıntılı görsel tasarım uygulamada `frontend-design` yönergesiyle;
  ortaklara ekran örneği gösterilir.

## Aşamalar (sıra)

1. **Kabuk:** Electron + yerel Next.js sunucusu, kurulum ekranı (anahtarlar), otomatik güncelleme (Actions →
   Releases), ortam etiketi; mevcut Ölçüm ve Raporlar ekranları uygulamada çalışır.
2. **Gelişim + Gelen kutusu + Firmalar (salt okunur).**
3. **Demolar ve 3D** (durumun veritabanına, dosyaların R2'ye taşınması dahil).
4. **Firma kur sihirbazı** (işleme adımı paket yüklemeyle).
5. **Uygulama içinde kılavuz işleme** — A'nın kulvarı; A ile birlikte.

Her aşama ayrı PR(lar). Her aşama sonunda uygulama iki bilgisayarda kurulup aynı sonuç denetlenir.

## Kodu kim yazar

Uygulamanın tamamını B (bu oturum) yazar. A'nın klasörlerine (`src/lib/manual/`, `src/app/api/chat/` vb.) dokunan
değişiklikler ayrı PR olarak açılır ve A'nın onayıyla birleşir (CODEOWNERS). Aşağıdaki maddeler bu PR'lardır.

## A'nın klasörüne dokunan işler (A'nın onayına gider)

- 4. aşama: `src/lib/manual/` aktar/yayınla mantığının (bugün SQL metni üretiyor) uygulamadan çağrılabilir
  fonksiyon olarak açılması, ya da uygulamanın aynı SQL'i servis rolüyle çalıştırmasına onay.
- Önizlemede asistanın taslak kılavuzu okuyabilmesi (`/api/chat` bugün yalnızca yayındakini okur).
- Aktarılan soruların `topic` alanı; onay kilidi migration'ının (`20261207140000`) test veritabanına uygulanması.
- 5. aşama: uygulama içinde kılavuz işleme.

## Okuyucu denetiminden sonra verilen kararlar (B'nin kararı, ortaklar düzeltebilir)

- **QR adresi:** QR'ın taşıdığı adres ortam ayarıdır (`https://<alan-adı>/p/<slug>`). Alan adı belli olmadan ve
  test ortamında QR, üzerinde büyük **"TEST — basmayın"** damgasıyla üretilir. Basılacak QR yalnızca canlı ortamda
  ve alan adı tanımlıyken üretilir; basılmış etiket bir daha değişmez.
- **Migration'lar:** Uygulama migration uygulamaz. Uygulanmış sürümleri yalnızca servis rolünün çağırabildiği küçük
  bir fonksiyondan (`_ext_` migration) okur, depodakilerle karşılaştırır ve Gelişim'de "uygulanmamış migration var"
  der. Her sürüm ihtiyaç duyduğu en son migration'ı bilir; eksikse ilgili ekranı kapatır ve nedenini yazar.
  Uygulama bugünkü gibi kişi tarafından (Claude Code / Supabase) yapılır.
- **Güncelleme sıklığı:** Sürüm, main'e her birleşmede değil, **günde bir kez** (değişiklik varsa) ve istenince
  ("şimdi sürüm çıkar" iş akışı) derlenir: özel depoda Windows derleme dakikaları iki kat sayıldığı için. Kilit
  kuralı: GitHub'da daha yeni bir sürüm **görülürse** kurulana kadar yazma kilitli; GitHub'a ulaşılamazsa yazma açık
  kalır, üst çubukta uyarı görünür. Derleme başarısız olursa önceki sürüm geçerli kalır.
- **Dosyalar test ortamında yalnızca özel kovada (Supabase Storage):** Testte genel kova yok; önizleme ve indirme, uygulamanın ürettiği
  süreli imzalı bağlantılarla. Böylece Prusa PDF'i internete açılmaz. Genel kova (ve `manuals.pdf_url`'in herkese
  açık bağlantısı) canlı ortamla birlikte açılır. Yayında son kullanıcıya üreticinin kaynak PDF'i (onaylı revizyon)
  verilir; yayın anında genel kovaya kopyalanır.
- **`src/proxy.ts`:** masaüstünde `/admin` korumasını atlatmak için ortak dosyaya dokunulmaz; uygulama Basic Auth
  bilgilerini kendisi üretip (rastgele, her açılışta) yerel sunucuya ortam değişkeni olarak verir ve pencere
  isteklerine ekler.

## Uygulayıcıya bırakılanlar

- Electron/Next.js standalone paketleme ayrıntıları, sürüm numaralama, güncelleme kanalı.
- Tablo sütunları, ekran düzeni, bileşen yapısı; GitHub API sorgu biçimi ve önbellek.
- QR A4 PDF düzeni; dosya adlandırma ve R2 yol yapısı.
