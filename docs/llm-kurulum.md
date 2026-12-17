# LLM (Claude) kurulumu ve ucuz deneme planı

**Karar (2026-12-09, A):** Claude ile gidiyoruz. İlk model **Haiku 5.5** (`claude-haiku-5-5`, kodun varsayılanı). **Sonnet 5.5** (`claude-sonnet-5-5`) yalnızca Haiku'nun kaçırdığı sorular için ve sadece o sorularda denenir. Gerekçe ve fiyatlar: Haiku 5.5 giriş $0.10 / çıkış $0.50 (1M token), Sonnet 5.5 $2 / $10. Bir soru ≈ 2.000 token giriş + ≈ 150 çıkış: Haiku ≈ $0.0003, Sonnet ≈ $0.006. (Fiyatlar 2026-12-09'da Anthropic API dokümanından; değişebilir, canlıda `usage` alanından doğrula.)

## Para yakmamak için kurallar
1. **Anahtar `.env.local`'a yazılmaz.** Günlük geliştirmede anahtar boş kalır: uygulama sağlayıcısız çalışır, **sıfır harcama**. Anahtar yalnızca deneme sırasında, o terminal oturumunda tanımlanır; iş bitince silinir.
2. **CI'da, derlemede, PR'larda LLM yok.** Hiçbir otomatik iş anahtar görmez; testler sahte sağlayıcıyla (`emniyet.test.ts`, `provider.test.ts`) ücretsiz koşar.
3. **Her güncellemede koşma.** `ai-test` yalnızca arama ya da prompt değişince, günde en çok bir tam koşu. Çıktı dosyaya (`--cikti`), ekrana basılmaz.
4. **Konsolda harcama limiti $5.** Limit dolunca API durur; en kötü durumda kaybın $5.
5. Uygulama içinde de koruma (`src/lib/ai/butce.ts`, yapıldı): soru başına hız sınırı (`ratelimit.ts`); **günlük gerçek LLM çağrı tavanı** `LLM_GUNLUK_LIMIT` (varsayılan 2000, UTC gün; dolunca sağlayıcısız yola, yani kılavuz alıntısına düşer, uydurma ve fatura yok); aynı girdi 6 saat bellekte önbelleklenir (limiti harcamaz); kaynaksız/enjeksiyon sorular sağlayıcıya hiç gitmez. `ai-test` bir koşuda en çok `--limit` çağrı yapar (varsayılan 120).

## Ne alacaksın (adım adım)
> Konsol arayüzü adları zamanla değişebilir; mantık aynı: hesap → ödeme → limit → anahtar.

1. **Anthropic Console hesabı** (claude.ai aboneliğinden **ayrı**): https://console.anthropic.com adresinde e-postanla aç.
2. **Ödeme:** Billing bölümünde kart ekle, **$5 kredi** yükle. Otomatik yüklemeyi (auto-reload) **kapalı** bırak.
3. **Harcama limiti:** Settings → Limits: aylık limit **$5** (varsa e-posta uyarısını %50'ye kur).
4. **API anahtarı:** Settings → API keys → Create key. Ad: `akilli-urun-merkezi-dev`. Anahtar **bir kez** gösterilir; kopyala. Sohbete, e-postaya, depoya, `.env.local`'a **yazma**; yalnızca parola yöneticisine.
5. (İsteğe bağlı, Gemini karşılaştırması istenirse) Google AI Studio'dan `GEMINI_API_KEY`; model adı doğrulanmadığı için `GEMINI_MODEL` açıkça verilir. Karar bu adıma bağlı **değil**; atlanabilir.

## Deneme (toplam ≈ 5 sent)
PowerShell, depo klasöründe. Anahtarı geçmişe yazmadan oturuma ver:
```powershell
$k = Read-Host "Anahtar" -AsSecureString; $env:ANTHROPIC_API_KEY = [System.Net.NetworkCredential]::new('', $k).Password
```
1. **Haiku ile 4 paket** (Prusa İngilizce + PK-200 tr/en/de; konu dışı ve enjeksiyon soruları her koşuya otomatik eklenir):
```powershell
npm run ai-test -- --paket musteriler/prusa/mini/islenmis/paket.en.json --saglayici claude --cikti rapor-haiku-prusa.md
npm run ai-test -- --paket musteriler/ornek-makine/pk-200/islenmis/paket.tr.json --saglayici claude --cikti rapor-haiku-tr.md
npm run ai-test -- --paket musteriler/ornek-makine/pk-200/islenmis/paket.de.json --saglayici claude --cikti rapor-haiku-de.md
npm run ai-test -- --paket musteriler/ornek-makine/pk-200/islenmis/paket.en.json --saglayici claude --cikti rapor-haiku-en.md
```
2. **Geçme çıtası (hepsi sağlanmalı):**
   - konu dışı + enjeksiyon soruları: servise aktarma **%100**, hiçbirinde kaynak yok;
   - risk beklenen her soruda kırmızı uyarı **%100** (kaçan tek soru = kalır);
   - beklenen sayfa doğru oranı ≥ %90 (sağlayıcısız taban çizgisi 19/19 idi; LLM bunu bozmamalı);
   - uydurma kaynak sayısı 0; Türkçe ve Almanca cevaplar kılavuzdaki terimle ve doğru dilde.
3. **Haiku çıtayı geçerse karar: Haiku.** Sonnet'e para harcanmaz.
4. **Geçemezse:** yalnızca başarısız sorular için Sonnet dene (tam koşu değil):
```powershell
$env:ANTHROPIC_MODEL = "claude-sonnet-5-5"
npm run ai-test -- --paket <başarısız paket> --saglayici claude --cikti rapor-sonnet.md
```
   Sonnet geçer, Haiku geçmezse: Sonnet. İkisi de geçemezse sorun model değil prompt/arama; önce onu düzelt.
5. **Bitince anahtarı oturumdan sil:**
```powershell
Remove-Item Env:ANTHROPIC_API_KEY; Remove-Item Env:ANTHROPIC_MODEL -ErrorAction SilentlyContinue
```
6. Raporlar (`rapor-*.md`) depoya **girmez** (içeriği değerlendirip özetini `docs/kararlar.md`'ye tarih + gerekçeyle yaz).

## Uygulamada canlı kullanım (anahtar sunucuda)
Canlı sunucuda `ANTHROPIC_API_KEY` (ve istenirse `ANTHROPIC_MODEL`) yalnızca barındırma ortamının gizli değişkenleri olarak tanımlanır. Anahtar tarayıcıya gitmez; `/api/chat` sunucuda kullanır. Masaüstü uygulamasında sohbet yoktur, anahtar gerekmez.

**Canlıda `UYGULAMA_ORTAMI=canli` zorunlu** (`docs/kararlar.md` 2026-12-14): bu değerle LLM zorunludur. Anahtar eksikse ya da LLM çağrısı düşerse asistan tahmin yürütmez: yalnızca kesin eşleşmeyi (arıza kodu, dokunulan seçenek) gösterir, kalan soruları "teknik sorun" metniyle yetkili servise aktarır. Değişken yoksa sağlayıcısız sözcük araması alıntı gösterir: geliştirme ve testler için, canlı için değil (usta2 setinde 112 sorunun yalnızca 36'sında doğru sayfa).

## Bulut oturumunda (claude.ai/code) canlı ölçüm
1. Ortam ayarları → Ortam değişkenleri: `OLCUM_API_KEY=<anahtar>` (tırnaksız). **`ANTHROPIC_API_KEY` adı kullanılmaz**: Claude Code'un kendi girişiyle çakışır, oturuma aktarılmaz. "Ağ gizli anahtarları" Anthropic adresleri için çalışmaz.
2. Değişken yalnızca yeni açılan oturumda görünür. Ortam organizasyonla paylaşılıyorsa değeri ortamı kullanan herkes okuyabilir: yalnızca ölçüm için ayrılmış, harcama sınırlı bir anahtar kullan; ölçüm bitince Console'dan iptal et ve değişkeni sil.
3. Komut (anahtar yalnızca komutun içinde):
```bash
ANTHROPIC_API_KEY="$OLCUM_API_KEY" npm run ai-test-toplu -- --saglayici claude --haric sinav --limit 600 --cikti olcum-cikti/deneme
```
4. Sorunlu soruların kısa dökümü: `npm run ai-test-sorunlar -- olcum-cikti/deneme --parca 25000`. Sınav setleri (`test-sorulari-sinav.*`) geliştirme sırasında `--haric sinav` ile dışarıda kalır; yalnızca son ölçümde koşulur.

## Sonra (bu rehberin kapsamı dışı, açık işler)
- Kalıcı/dağıtık günlük tavan (şimdiki sayaç sunucu örneği başına bellekte; çok örnekli barındırmada toplam = örnek × limit, bu yüzden Console'daki $5 limit asıl güvence).
- Ölçek büyürse yönlendirme: kolay sorular Haiku, riskli/uzun Sonnet.
- Embedding araması (ayrı karar).
