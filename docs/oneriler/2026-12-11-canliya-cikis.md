# Canlıya çıkış: açık kararlar ve sıra

**Kimden:** A (yigittopuz) · **Tarih:** 2026-12-11 · **Durum:** karar bekliyor (A + B)

**Uygulama sırası artık [`docs/canliya-gecis.md`](../canliya-gecis.md) (2026-12-30).** Aşağısı karar geçmişidir.

Yazılım tarafı pilot için büyük ölçüde hazır; ilk gerçek QR'ı basmamızı engelleyen şey kod değil, aşağıdaki üç karar. Bu belge kararları ve karar sonrası adımları tek yerde toplar. Fiyat ve sağlayıcı karşılaştırması burada yok; karar anında güncel fiyatla yapılmalı.

## 1. Kararlar (sırayla)
| # | Karar | Neden önce | Kim |
| --- | --- | --- | --- |
| 1 | **Marka adı + alan adı** | QR'a basılan adres kalıcı (`/p/<slug>`, `/c/<firma>`; değişmez kural). Alan adı değişirse basılı QR'lar çöpe gider | A + B |
| 2 | **Barındırma** (Next.js 16 sunucusu, AB bölgesi) | `/api/chat`, `/api/export`, `/onay`, `/01/...` sunucu ister; statik barındırma yetmez | A + B |
| 3 | **CANLI Supabase projesi** (AB bölgesi, test projesinden ayrı) | Test DB'de TEST onaylı kılavuzlar var; canlıya karışmamalı | A + B |
| 4 | Canlı dosya deposu: Supabase Storage mı, R2 mi (`kararlar.md` 2026-12-07: "canlıda R2") | Kod şu an Supabase Storage kullanıyor (`kaynak` özel, `yayin` açık); R2 için uyarlama gerekir | A + B |

## 2. Karar bekleyen işler (kod hazır, adres/ortam yok)
| İş | Ne bekliyor |
| --- | --- |
| Basılı QR, QR PNG, A4 etiket | `SITE_URL` (yoksa QR üretilmez) |
| Üretici onay bağlantısı `/onay/<jeton>` | Site yayında + `SITE_URL` |
| Telefonda çevrimdışı kılavuz | HTTPS alan adı (hizmet çalışanı güvenli bağlam ister) |
| GS1 Digital Link `/01/<GTIN>` | Alan adı; GS1 Resolver kaydı (isteğe bağlı) |
| Güvenlik föyü / uyum dosyasındaki kalıcı adres | `SITE_URL` (yoksa yerel adres yazılmıyor, boş kalıyor) |
| ~~İmzalı PDF adresi canlı sınaması~~ | **Yapıldı (2026-12-11, TEST, exe v0.1.40):** panel, onay sayfası ve `/api/export?format=pdf` → 302 imzalı adres → 200 `application/pdf` (`docs/durum.md`, sihirbaz devri 3. adım). CANLI'da duman testiyle tekrar |
| Tanıtım sitesi iletişim satırı | Marka kararı (`src/app/(site)/site.ts`) |
| ~~Sitenin örnek ürünü canlıda~~ | **Yapıldı (2026-12-21):** `/demo/ornek-makine/pk-200` veritabanından bağımsız açılır; CANLI'ya örnek veri yüklenmez |

## 3. Karar sonrası adımlar (sırayla)
1. Alan adını al, DNS'i barındırmaya bağla, HTTPS'i doğrula.
2. CANLI Supabase projesini aç (AB). Kurulum SQL'ini üret: `npm run canli '--' kurulum-sql --cikti canli-kurulum.sql` (dosya .gitignore'da). İçeriğini CANLI projenin SQL Editor'ına yapıştırıp bir kez çalıştır: bütün migration'lar sırayla, **tek işlemde** uygulanır ve `schema_migrations` kayıtları dosya adlarıyla yazılır; sonda `uygulanan_migration` sayısı depodaki migration sayısına eşit olmalı. Boş olmayan veritabanında hiçbir şey yapmadan durur; bir migration hata verirse hiçbiri uygulanmaz. Seed **uygulanmaz** (örnek veri). CI'da PGlite ile sınanır (`tests/db/canli-kurulum.test.ts`).
3. Güvenlik denetimi: `supabase/denetim.sql`'i CANLI projenin SQL Editor'ında çalıştır (`npm run canli '--' denetim-sql` yazdırır); **satır dönmemeli**. Kapsam: RLS kapalı tablo, anon/authenticated'ın çalıştırabildiği ya da search_path'i sabitlenmemiş security definer fonksiyon, security_invoker'sız görünüm, yayında onaysız kılavuz, açık `kaynak` kovası. Şema kısmı her PR'da CI'da da koşar (`tests/db/guvenlik-denetimi.test.ts`).
4. Barındırma imajı hazır (`Dockerfile`; her PR'da CI derler, açar ve örnek demoyu sorar). Her ortam ayrı imajdır, adresler derlemede gömülür; gizli anahtarlar yalnızca çalıştırırken verilir:
   `docker build --build-arg SITE_URL=https://<alan-adı> --build-arg NEXT_PUBLIC_SUPABASE_URL=<adres> --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=<yayınlanabilir anahtar> -t urun-merkezi .`
   Konteyner 3000 portunu dinler, sağlık yolu `/api/saglik`; önünde HTTPS sonlandıran bir vekil (barındırmanın kendisi, Caddy) olmalı ve istek süresi en az 120 sn olmalı (asistan). Barındırmada ortam değişkenleri (değerler yalnızca barındırma panelinde ve `.env.local`'de, depoya asla): `SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `LLM_PROVIDER`, `LLM_GUNLUK_LIMIT`, `ADMIN_KULLANICI`, `ADMIN_PAROLA` (uzun, rastgele), `UYGULAMA_ORTAMI=canli` (canlıda LLM zorunlu: anahtar eksikse asistan tahmin yürütmez, servise aktarır; `docs/kararlar.md` 2026-12-14).
   Potansiyel müşteri bildirimi için (isteğe bağlı): Resend hesabı, gönderen alan adı doğrulaması, `EPOSTA_API_KEY` ve `EPOSTA_GONDEREN` ("Ad <bildirim@alan-adı>"). Yoksa ilgi yalnızca panelde görünür.
5. Masaüstü uygulamasına CANLI ortamı ekle (anahtarlar Windows kasasında); yedekle TEST → CANLI aktarımı TEST onaylı kılavuzu zaten yayınlamaz.
6. Duman testi: `npm run canli '--' duman https://<alan-adı> --urun <ilk-ürün> --canli --sohbet` (PowerShell'de `'--'` tırnaklı); **GEÇTİ** demeli. Otomatik: `/api/saglik` 204, CSP + güvenlik başlıkları, HSTS, ürün sayfası 200 ve dizinlenebilir, olmayan ürün noindex, örnek ürün pk-200 görünmüyor, `/admin` 401, robots, site haritası = alan adı (`SITE_URL`), sohbet "merhaba" (LLM'siz). Elle kalan: `/p/<slug>` 375px görünüm, LLM cevabı + kaynak sayfa, PDF indirme (imzalı adres), hız sınırı sayacı.
7. İlk pilot kılavuzu: sihirbaz → üretici onay bağlantısı → yayın → QR bas → telefonda gerçek QR ile dene (çevrimdışı dahil).

## 4. Pilot öncesi kod dışı
- Gerçek müşteri kılavuzu (tanıdık üretici).
- Avukat: gizlilik metni (`/gizlilik`), uyum dosyası ve onay metni ("hukuki görüş değildir" notları var).
- ~~Tam kılavuz modu kararı~~ (verildi, `kararlar.md` 2026-12-20).
