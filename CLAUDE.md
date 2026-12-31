# Akıllı Ürün Merkezi

B2B üreticiler için tek QR'dan açılan ürün sayfası: 2023/1230'a uygun çok dilli dijital kılavuz + yalnızca kılavuzdan, sayfa numarasıyla cevap veren AI servis asistanı. 3D/AR ve ölçüm opsiyonel modül. İlk hedef: ihracatçı makine KOBİ'si. Ayrıntı: `docs/proje-tanitim.md` (gerektiğinde oku; her oturumda tamamını okuma).

## Ortak bağlam (her oturum başında oku)
@docs/baglam.md
@docs/durum.md
Yeni ortak/bilgisayar kurulumu: `BASLA.md` (Claude adımları kendisi uygular). Ortağın yapması gereken yeni adım, komut, anahtar veya araç çıkarsa işi bitirmeden `BASLA.md`'yi aynı PR'da güncelle.
Oturum sonunda `docs/durum.md`'de kullanıcının kulvarına ait satırı güncelle. Karşı kulvardan isteği oraya "İstekler"e yaz.

## Teknoloji
Next.js (App Router) + TypeScript + Tailwind · `<model-viewer>` · Supabase AB bölgesi (Postgres + pgvector + FTS) · Cloudflare R2 · LLM: Claude veya Gemini (karar `docs/kararlar.md`).

## Değişmez kurallar
- Her şey `products` kaydına bağlanır. QR adresleri kalıcı: `/p/<slug>`, `/c/<firma>`. Asla değiştirilmez.
- AI yalnızca o ürünün onaylı kılavuz parçalarından cevap verir; kaynak sayfa gösterir; bilmiyorsa uydurmaz, servise aktarır.
- Riskli konular (yüksek voltaj, basınç, emniyet sensörü iptali, LOTO) → kırmızı uyarı + yetkili teknisyen.
- Son kullanıcıdan ad, telefon, e-posta alınmaz. Sadece oturum id, ürün kodu, dil.
- Kılavuz: indirilebilir/yazdırılabilir PDF, revizyon görünür, eski revizyonlar erişilebilir, basılı kopya linki.
- Üretici onayı olmadan yayın yok (`approvals`). Tek tıkla HTML + PDF dışa aktarma çalışır.
- Mobil öncelikli: 375px'te kusursuz; Playwright ile test.
- 3D dosyalar 5 MB altı (gltf-transform). Arıza seçimi 3D görünümde; AR yalnızca yerleştirme.

## Kulvarlar (iki yazılımcı ortak)
- Oturum başında kullanıcı "Ben A'yım" veya "Ben B'yim" der; söylemediyse sor.
- **A: çekirdek** = QR ürün sayfası, kılavuz hattı, AI asistan, çekirdek şema.
- **B: deneyim ve büyüme** = 3D/AR, ölçüm, demo motoru, tanıtım sitesi, `/admin`.
- **2026-12-08'den beri kulvar sınırı yok:** iki ortak da her klasörde çalışır, karşı tarafın onayı gerekmez (`docs/kararlar.md`). Kulvar yalnızca "kim neyi daha iyi biliyor" rehberi (`docs/kulvarlar.md`).
- Çakışmayı önleme: işe başlarken `docs/durum.md` "Şu an kim neyin üzerinde" tablosuna satır yaz; dalı erken taslak PR olarak aç; her adımda push et; bitince satırı kaldır. Başlamadan o tabloya ve açık PR'lara bak, aynı dosyalarda çalışan varsa kullanıcıya söyle.
- Arayüzler `docs/sozlesmeler.md`'de; değiştirirsen aynı PR'da belgele ve `sozlesme` etiketi koy (bilgi için).
- Branch: `a/<konu>` veya `b/<konu>`. Migration: `<zaman>_core_*` (A), `<zaman>_ext_*` (B).

## Çalışma
- Her iş ayrı branch, PR ile main'e. PR öncesi `npm run check` temiz; arayüz değiştiyse `npm run test:e2e` (375px). Yeni tablo = RLS + `tests/db/migrations.test.ts` testi.
- Müşteri kaynak PDF/CAD dosyaları (`musteriler/*/*/kaynak/`, `*.step` vb.) asla commit edilmez (.gitignore); özel R2 kovasında durur.
- Gizli anahtarlar yalnızca `.env.local`; asla commit yok.
- Kararlar `docs/kararlar.md` (tarih + gerekçe). Terimler `docs/terim-sozlugu.md`.
- Tekrar eden işler: `/kilavuz-isle`, `/demo-hazirla`, `/ceviri-denetle`, `/aylik-rapor`.
- Bağımsız denetim: `/denetle [konu]` (yalnız kullanıcı başlatır; salt-okunur `denetci` alt ajanı). Çıktısını yumuşatma, kısaltma ya da savunma; aynen göster.
- Kılavuz yayını öncesi `ceviri-denetleyici` ve `guvenlik-denetleyici` (risk işaretleri, asistan cevapları); sürüm öncesi ve yeni rota, tablo ya da kişisel veri eklenince `yetki-denetleyici` (yetki, RLS, API, gizlilik) alt ajanını çalıştır.
- Kısa yaz. Kod, komut, hata metni tam.
