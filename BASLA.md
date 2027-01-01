# BAŞLA: yeni ortak için Claude Code giriş rehberi

**Bu dosyayı okuyan Claude Code'a:** Kullanıcı sana bu depoyu veya bu dosyanın linkini verdiyse, ortağın bilgisayarını bu projeye hazırlamak için aşağıdaki adımları **sırayla, kendin uygula**. Her adımda çalıştır, çıktıyı doğrula, takılırsan düzeltip devam et. Kullanıcıya yalnızca bu dosyanın "Kullanıcıdan istenecekler" bölümündeki şeyleri sor. Gizli anahtarı (secret/service_role, DB parolası, API anahtarı) sohbete yazdırma, commit etme.

Depo: https://github.com/akastadijital/akilli-urun-merkezi

## Kullanıcıdan istenecekler (yalnızca bunlar)
1. Kulvar belli: **ortak GitHub kullanıcısı `pucrix` = B**, `yigittopuz` = A (`docs/kararlar.md`). Kullanıcı `pucrix` ise B ve sorma; değilse A mı B mi diye sor. (A: çekirdek = QR sayfası, kılavuz hattı, AI; B: deneyim ve büyüme = 3D/AR, ölçüm, demo motoru, site, /admin) (A: çekirdek = QR sayfası, kılavuz hattı, AI; B: deneyim ve büyüme = 3D/AR, ölçüm, demo motoru, site, /admin). Karar verilmediyse `docs/kararlar.md`'ye bak; orada da yoksa kullanıcıya iki kulvarı bir cümleyle anlat, seçtir.
2. Supabase daveti kabul edildi mi? (e-postadaki daveti kabul etmesi gerekir; Supabase hesabı yoksa aynı e-postayla açar.)

## Adım 1: Önkoşullar
Çalıştır ve eksik olanı kur (Windows'ta `winget`, macOS'ta `brew`):
```
git --version
node -v          # 22.x olmalı (.nvmrc)
npm -v
gh --version     # GitHub CLI; yoksa kur
gh auth status   # giriş yoksa: gh auth login (kullanıcı tarayıcıda onaylar)
```

## Adım 2: Depoyu al
```
gh repo clone akastadijital/akilli-urun-merkezi
cd akilli-urun-merkezi
git checkout main && git pull
```
Kullanıcı zaten klasördeyse klonlama; `git pull` yeter. Erişim hatası alırsan (404/403) kullanıcıya depo sahibinden `akastadijital` organizasyonu/depoya davet istemesini söyle.

## Adım 3: Bağımlılıklar ve ortam
```
npm ci
npx playwright install chromium
cp .env.example .env.local       # Windows PowerShell: Copy-Item .env.example .env.local
```
`.env.local` içine yalnızca iki değer yaz:
```
NEXT_PUBLIC_SUPABASE_URL=https://bmfrfdhmqjhiitczlnqw.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_vE2j8f4GJKzEn8R3WsJeIQ_PAVYxNrR
```
Yukarıdaki publishable anahtar tarayıcı için tasarlanmış, RLS ile korunan genel anahtardır (Supabase panelinde "safely shared publicly" yazar; gizli değildir). Değişirse: Dashboard → proje `akilli-urun-merkezi-dev` → Project Settings → API Keys sayfasından alınır. Kullanıcıdan o sayfayı açmasını isteyebilir ya da tarayıcı aracın varsa sen okuyabilirsin. **`secret` / `service_role` anahtarını kendi başına alıp yazma.** `/api/chat` gerçek veriyle çalışırken `SUPABASE_SERVICE_ROLE_KEY` ister: bunu yalnızca depo sahibi (A) senin `.env.local`'ına koyar; B kulvarı bunsuz çalışır (örnek veri modu).

Tanıtım sitesi (`/`) için yerelde ayar gerekmez. Yayında `SITE_URL` (kalıcı alan adı) tanımlanır: QR ve site haritası bunu kullanır.

İç panel `/admin` (B, ölçüm hunisi) isteğe bağlıdır: açmak için `.env.local`'a kendi seçtiğin `ADMIN_KULLANICI` ve `ADMIN_PAROLA` değerlerini yaz (tarayıcı Basic Auth sorar; ikisi boşsa panel 404 verir). Supabase bağlıyken gerçek sayılar için `SUPABASE_SERVICE_ROLE_KEY` de gerekir (yukarıdaki kural geçerli); Supabase boşken panel örnek sayılarla açılır.

Anahtar henüz alınamıyorsa bu iki değeri boş bırak: uygulama `src/lib/demo-data.ts` örnek verisiyle çalışır, sonraki adımlar yine geçer.

LLM anahtarı (`ANTHROPIC_API_KEY`) **`.env.local`'a yazılmaz**; yalnızca AI sağlayıcı testi sırasında terminal oturumunda verilir. Hesap, limit, deneme ve model kararı: `docs/llm-kurulum.md`. Bulut oturumunda (claude.ai/code) ölçüm: ortam değişkeni adı `ANTHROPIC_API_KEY` olamaz (Claude Code'un girişiyle çakışır, oturuma gelmez); `OLCUM_API_KEY` adıyla ekle, komutta `ANTHROPIC_API_KEY="$OLCUM_API_KEY" npm run …` (ayrıntı aynı belgede).

## Adım 4: Doğrula (hepsi yeşil olmalı)
```
npm run check        # lint + tür + birim + veritabanı (PGlite) testleri
npm run test:e2e     # 375px Playwright
npm run dev          # http://localhost:3000/p/pk-200 açılmalı
```
Ölçüm olayları yalnızca sunucudan, servis rolüyle yazılır: `SUPABASE_SERVICE_ROLE_KEY` tanımlıysa `/p/pk-200` açılınca `analytics_events` tablosuna `open` satırı düşer (Table Editor'dan bakılabilir); anahtar yoksa olay yazılmaz, bu normaldir. Test hataları çıkarsa önce `node -v` (22 mi), sonra `npm ci` tekrar.

## Adım 5: Claude Code ortamı
Depodaki `CLAUDE.md`, `.claude/`, `.mcp.json` otomatik gelir. Pluginleri kendin kur (kişisel kurulum, commit edilmez). `claude` komutu PATH'te yoksa (masaüstü uygulaması) uygulamanın paketli exe'sini kullan: `Get-ChildItem "$env:LOCALAPPDATA\Claude-Data" -Filter claude.exe -Recurse -Depth 5`. Sonra, `claude` yerine o exe ile, depo klasöründe:
```
claude plugin marketplace add anthropics/claude-plugins-official
claude plugin marketplace add anthropics/skills
claude plugin marketplace add JuliusBrussee/caveman
claude plugin marketplace add mksglu/context-mode
claude plugin install frontend-design@claude-plugins-official --scope project
claude plugin install feature-dev@claude-plugins-official --scope project
claude plugin install code-review@claude-plugins-official --scope project
claude plugin install superpowers@claude-plugins-official --scope project
claude plugin install document-skills@anthropic-agent-skills --scope project
claude plugin install caveman@caveman --scope project
claude plugin install context-mode@context-mode --scope project
git checkout -- .claude/settings.json   # CLI dosyayı yeniden sıralar; içerik aynı, farkı geri al
```
`.claude/settings.json` farkını commit etme. Kullanıcı yeni bir oturum açtığında `/mcp` → `supabase` → Authenticate yapar (yalnızca geliştirme projesine bağlanır).

## Adım 6: Bağlamı oku ve kulvara yerleş
Sırayla oku: `CLAUDE.md`, `docs/baglam.md`, `docs/durum.md`, `docs/kulvarlar.md`, `docs/sozlesmeler.md`. Kullanıcının kulvarını (A/B) bu oturumun kulvarı kabul et. Karşı kulvarın klasörlerine dokunma (`docs/kulvarlar.md`). İlk işi `docs/durum.md`'deki kulvar tablosu ve "Engeller / bekleyen" listesinden öner; yoksa kullanıcıya sor.

Branch adı `a/<konu>` veya `b/<konu>`. Her iş PR ile main'e; PR öncesi `npm run check`, arayüz değiştiyse `npm run test:e2e`. Yeni tablo = RLS + `tests/db/migrations.test.ts` testi.

## Adım 7: Bittiğini bildir
`docs/durum.md`'de kendi kulvar satırına "ortak kurulum tamam, tarih" yaz (küçük PR veya kullanıcı onayıyla), kullanıcıya şunu özetle: hangi adımlar geçti, hangisi takıldı, sıradaki öneri iş.

## Masaüstü uygulaması
Yalnızca iki ortağın kullandığı iş aracıdır, müşteriye verilmez: müşterinin işi burada yapılır ve teslim edilir. Kod bilmeden kullanılan, kendini güncelleyen bir Windows uygulamasıdır. Kurulum:

1. Depoda **Releases** sayfasını aç (https://github.com/akastadijital/akilli-urun-merkezi/releases), en yeni sürümden `…Setup….exe` dosyasını indir ve çalıştır.
2. Windows SmartScreen uyarırsa: **Ek bilgi → Yine de çalıştır** (uygulama henüz imzalı değil).
3. GitHub belirteci oluştur: GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token. Repository access: **Only select repositories** → yalnızca `akastadijital/akilli-urun-merkezi`. Permissions: **Contents: Read-only**, **Pull requests: Read-only** ve **Actions: Read-only** (Metadata otomatik gelir; Actions yalnızca CI durumunu göstermek için; fine-grained belirteçte Checks seçeneği yoktur). Expiration: 90 gün. Belirteci kimseyle paylaşma.
4. Supabase **servis (secret) anahtarını** ortaktan güvenli kanaldan al (parola yöneticisi ya da yüz yüze). E-posta veya sohbete düz metin olarak yazılmaz.
5. Uygulamayı aç, kurulum ekranını bir kez doldur: Supabase servis anahtarı, GitHub belirteci, istersen Anthropic anahtarı. Panel iki ortak için aynıdır; A/B seçimi yok. Sonraki açılışlarda hiçbir şey sorulmaz. Supabase adresi ve genel anahtar uygulamanın içinde hazırdır. Anahtarlar Windows şifre kasasında saklanır, dosyaya yazılmaz.
6. Güncelleme: uygulama açılışta kendini günceller; pencere kapanır, kurulum bitince uygulama kendiliğinden açılır. Windows izin isterse **Evet** de. Açıkken yeni sürüm gelirse menüden **Yeniden başlat ve güncelle**'ye bas.
7. Bir anahtarın süresi dolarsa ya da geçersiz olursa uygulama kurulum ekranını açar ve hangi anahtarın sorunlu olduğunu yazar; yalnızca onu yenile (GitHub belirteci için 3. adımı tekrarla). Mevcut belirtece Pull requests ve Actions: Read-only izinleri Edit ile eklenebilir.
8. **Yeni firma kurmak:** Firmalar → **Yeni firma**. Sihirbaz 8 adımdır (Firma, Ürünler, Kılavuz, İşleme, Kontrol, Önizleme, Onay, QR); yarıda bırakılırsa Firmalar kartından devam edilir. 3. adımda kılavuz PDF ya da Word (`.docx`) olabilir; Word belgesini çevirmek için bilgisayarda Microsoft Word kurulu olmalı, yoksa PDF yükle. Taranmış (resim) PDF seçilirse **Metni tanı** çıkar: her satırı üstündeki görüntüyle karşılaştır, sayfaları işaretle, sonra kaydet. 4. adımda (İşleme) kılavuz PDF'i Claude Code'da `/kilavuz-isle` ile işlenir, çıkan `paket.<dil>.json` dosyası sihirbaza yüklenir. Test ortamında onay metni "TEST — üretici onayı değildir" ile başlar, QR etiketinde "TEST — basmayın" yazar. İki ortak da firma kurabilir; aynı firmayı aynı anda iki bilgisayarda düzenlerseniz sonra kaydeden "sayfayı yenileyin" uyarısı alır.
9. **Yedek:** uygulama açıkken her gün kendiliğinden yedek alır, son 14 yedeği saklar, 60 günden eskileri siler. Yedek ne kadar büyük olursa olsun panelde **Veri → Yedek yükle** ile geri yüklenir; eksik kalan dosya olursa tek tek yazılır. Menüden **Uygulama → Şimdi yedek al** ve **Yedek klasörünü aç**. Dosyalar müşteri kılavuzu taşır; paylaşma. Bilgisayar bozulursa bu yedekler de gider: ayda bir, birini şifreli harici diske kopyala.
10. **Müşteriye kendi sayfasını vermek:** Firmalar → firma → **Ayarlar → Müşteri sayfası → Bağlantı oluştur**. Bağlantı yalnızca bir kez gösterilir; müşteriye güvenli kanaldan gönder. Yanlış kişiye giderse **Yenisini oluştur** eskisini kapatır.
11. **Fotoğraftan parça tanımayı açmak:** Firmalar → ürün → 3D model → **Fotoğraftan tanımayı hazırla** (parça başına birkaç saniye; yeni 3D model yüklenince yeniden). Yerelde denemek için önce `npm run parca-model`. Ayrıntı: `docs/oneriler/2026-12-26-parca-tanima.md`.
12. **Seri numarası kaydı:** Firmalar → ürün → **Seri numaraları**. Makineyi teslim ederken seri numarasını ve verilen kılavuzu kaydet (Excel'den yapıştırılabilir). Kılavuz değişince aynı ekran yeni revizyonu almayan makineleri listeler; müşteriye iletmek üreticinin işidir.
13. **Günlük iş:** uygulama **İşler** ekranıyla açılır; satırdaki düğme işin kaldığı yeri açar. **Ctrl+K** ile firma, ürün ya da ekran aranır.
14. **3D model yayınlamak:** Firmalar → ürün → 3D model. Yüklenen model ve değişen parça adı ya da numarası önce taslaktır; **Üretici onayı** formunda ölçüyü ve yönü gerçek makineyle karşılaştırıp onayın kanıtını yazınca yayına girer. Stok bilgisi hemen görünür.
14. **Teslim:** Firmalar → firma → **Teslim** listesindeki eksikleri tamamla, **Teslim et**'e bas: zip iner ve teslim kaydedilir. Sonradan yayınlanan değişiklik İşler'de çıkar.
15. **Yeni kılavuz sürümü:** Firmalar → firma → üründe **Yeni kılavuz sürümü**. QR ve adres değişmez; eski sürüm üretici yenisini onaylayana kadar yayında kalır. Yayınlanınca eski çeviriler düşer, İşler'den yeniden çevrilir.
16. **CANLI uygulaması:** CANLI ortam açılınca Releases'te ikinci bir kurulum dosyası çıkar (`akilli-urun-merkezi-canli-setup-….exe`). TEST uygulamasının yanına kurulur; gerçek müşteri yalnızca onda kurulur. Adımlar: `docs/canliya-gecis.md`.

## Bilinen tuzaklar
- Windows'ta `winget install GitHub.cli` sonrası `gh` aynı terminalde bulunmaz; terminali yeniden aç ya da `"C:\Program Files\GitHub CLI\gh.exe"` kullan. `gh` yoksa da klonlama Git Credential Manager ile `git clone https://github.com/...` olarak çalışır.
- Node 24 de çalışır (`engines: >=22.12`); 22'ye düşmek şart değil.
- Windows'ta satır sonu: `.gitattributes` yönetir, `core.autocrlf` ile uğraşma.
- `.env.local` asla commit edilmez; `.env.example` yalnızca isimleri tutar.
- Müşteri kaynak PDF/CAD dosyaları (`musteriler/*/*/kaynak/`) asla commit edilmez.
- Ücretsiz Supabase projesi etkinsizlikte duraklar; sayfa açılmıyorsa Dashboard'dan "Restore" gerekebilir.
- Veritabanı şeması yalnızca `supabase/migrations/` ile değişir; SQL Editor'da kalıcı değişiklik yapma.

## Bu dosyayı güncel tut (her Claude oturumuna kural)
Ortağın yapması gereken yeni bir adım, komut, anahtar veya araç ortaya çıkarsa (yeni ortam değişkeni, yeni servis, yeni kurulum), işi bitirmeden **bu dosyayı güncelle** ve aynı PR'a koy. Amaç: bir Claude'a bu linki vermek yetsin.

## 3D modele gölge işlemek (yalnız model hazırlayan için)
Blender 5.x kurulu olmalı (blender.org). Komut: `npm run 3d -- golge <model.glb> <cikti.glb>`. Ayrıntı: `scripts/3d/README.md`.
