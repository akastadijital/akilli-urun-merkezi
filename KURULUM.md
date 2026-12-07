# Ortak kurulum

Bu klasörün içeriğini ortak GitHub deponuzun köküne kopyalayıp commit edin. Diğer ortak depoyu çekip Claude Code'u açtığında aynı pluginler, skill'ler, alt ajanlar ve MCP sunucuları ona da gelir.

## Önce: kulvarını seç

İki ortak da yazılımcı; çakışmayı önlemek için işler iki kulvara bölündü. A: QR ürün sayfası + kılavuz hattı + AI asistan. B: 3D/AR + ölçüm + demo motoru + tanıtım sitesi. Kim hangisi: `docs/kararlar.md` açık kararı. Ayrıntı: `docs/kulvarlar.md`. Bu kurulumdan sonra:

1. `.github/CODEOWNERS.taslak` dosyasını `CODEOWNERS` olarak yeniden adlandırın ve `@ORTAK-A` / `@ORTAK-B` yerine GitHub kullanıcı adlarını yazın.
2. GitHub'da main için branch protection: PR zorunlu, "Require review from Code Owners" açık.
3. Next.js iskeleti hazır (PR #1); `src/lib/contracts.ts` ve `src/modules/*` stub'ları `docs/sozlesmeler.md`'ye göre eklendi.
4. Her Claude Code oturumunu "Ben A'yım" veya "Ben B'yim" diyerek açın.

## Depoda ne var

| Dosya | Ne yapar | Paylaşılır mı |
| --- | --- | --- |
| `CLAUDE.md` | Proje kuralları; Claude her oturumda okur | Evet |
| `.mcp.json` | Supabase, Cloudflare dokümanları, Context7, Playwright | Evet |
| `.claude/settings.json` | Pluginler, marketplace'ler, `.env` okuma yasağı | Evet |
| `.claude/skills/` | `/kilavuz-isle`, `/demo-hazirla`, `/ceviri-denetle`, `/aylik-rapor` | Evet |
| `.claude/agents/` | `ceviri-denetleyici`, `guvenlik-denetleyici` alt ajanları | Evet |
| `docs/kararlar.md`, `docs/terim-sozlugu.md` | Kararlar kaydı ve çeviri sözlüğü | Evet |
| `docs/kulvarlar.md`, `docs/sozlesmeler.md` | A/B iş bölümü, klasör sahipliği, arayüz sözleşmeleri | Evet |
| `.github/CODEOWNERS.taslak` | Klasör sahipliği; karşı kulvara PR'da otomatik reviewer | Evet |
| `.claude/settings.local.json` | Kişisel ayarlar (örn. caveman'i kapatmak) | Hayır (gitignore) |

## 1. İlk açılış (her ortak)

1. `claude` komutuyla depoyu açın, klasöre güvenin (trust).
2. Plugin ve MCP kurulum istemlerini onaylayın.
3. `/mcp` → `supabase` → Authenticate (yalnızca geliştirme projesine bağlanın).
4. `/plugin` ile pluginlerin geldiğini kontrol edin.

Kurulum istemi gelmezse (Claude Code'un bazı sürümlerinde depo ayarları otomatik istem göstermiyor), Claude Code içinde elle çalıştırın:

```
/plugin marketplace add anthropics/skills
/plugin marketplace add JuliusBrussee/caveman
/plugin marketplace add mksglu/context-mode
/plugin install document-skills@anthropic-agent-skills
/plugin install caveman@caveman
/plugin install context-mode@context-mode
/plugin install frontend-design@claude-plugins-official
/plugin install feature-dev@claude-plugins-official
/plugin install code-review@claude-plugins-official
/plugin install superpowers@claude-plugins-official
```

Cloudflare skill'leri (R2, Workers, alan adları) için:

```
/plugin marketplace add cloudflare/skills
```

ardından `/plugin` listesinden Cloudflare plugin'ini kurun.

context-mode kurulduktan sonra Claude Code'u tamamen kapatıp açın; kontrol: `/context-mode:ctx-doctor`.

Not: Depodaki `enabledPlugins` pluginleri herkes için açar ama indirmez. Her ortak kendi kopyasında bir kez şunları çalıştırır (terminalde):

```
claude plugin install document-skills@anthropic-agent-skills --scope project
claude plugin install caveman@caveman --scope project
claude plugin install context-mode@context-mode --scope project
```

## 1b. Bulut oturumları (claude.ai/code)

Bulutta depodaki `CLAUDE.md`, `.claude/skills/`, `.claude/agents/`, `.claude/settings.json` izinleri ve `.mcp.json` otomatik gelir. Ancak depoda tanımlı marketplace'ler bulutta eklenmez. Pluginleri her ortak kendi claude.ai hesabına ekler: claude.ai/customize/plugins → listeden seç veya marketplace ekle (`anthropics/skills`, `JuliusBrussee/caveman`, `mksglu/context-mode`). Sonra yeni oturum açın.

Bulut ortamı: Ağ erişimi **Limited** + **Allow package managers**. Gerekirse **Allowed domains** alanına ekleyin: `mcp.supabase.com`, `*.supabase.co`, `docs.mcp.cloudflare.com`, `context7.com`, `*.context7.com`. API anahtarlarını ortam değişkenine değil **Network secrets**'a koyun.

Blender MCP ve RTK yalnızca yerel bilgisayarda çalışır; 3D işini yerelde yapın.

## 2. Token tasarrufu (her ortak kendi bilgisayarına)

Bunlar depoya değil, kişinin bilgisayarına kurulur.

**RTK (Rust Token Killer):** Claude'un çalıştırdığı terminal komutlarının (git, npm, test) çıktısını sıkıştırıp bağlama girmeden kısaltır.

```
# macOS / Linux
brew install rtk
# veya
curl -fsSL https://raw.githubusercontent.com/rtk-ai/rtk/refs/heads/master/install.sh | sh
# veya (Rust kuruluysa, Windows dahil)
cargo install --git https://github.com/rtk-ai/rtk

rtk init -g        # Claude Code entegrasyonu; settings.json'u güncellemek için 'y'
rtk gain           # Kaç token kazandığınızı gösterir
```

Not: `rtk gain` "command not found" derse yanlış `rtk` kurulmuş olabilir (aynı adlı başka bir proje var). rtk yalnızca terminal komutlarını kısaltır; Claude'un kendi dosya okuma araçlarını etkilemez. Kurulumdan sonra Claude Code'u yeniden başlatın.

**ccusage:** Harcamayı ölçer. Bir araç kurmadan önce ve sonra bakın; işe yarayıp yaramadığını böyle anlarsınız.

```
npx ccusage            # günlük kullanım
npx ccusage session    # oturum bazında
npx ccusage blocks --live
```

**caveman (depoda açık):** Claude'un cevaplarını kısaltır. Yalnızca çıktıyı etkiler ve her turda küçük bir ek yük getirir. Kendi testinde çıktı tokenlarını %8,5 azaltmış; kullanıcılar daha yüksek oranlar bildiriyor. İstemeyen ortak `.claude/settings.local.json` içine şunu yazar:

```json
{ "enabledPlugins": { "caveman@caveman": false } }
```

`/caveman-compress CLAUDE.md` ile kurallar dosyasını da sıkıştırabilirsiniz (her oturumda okunan metni kısaltır).

**context-mode (depoda açık):** Büyük araç çıktılarını ayrı bir ortamda işleyip Claude'a yalnızca sonucu verir.

## 3. Ne zaman ne eklenir

| Ne zaman | Komut |
| --- | --- |
| 3D işine başlayınca (Blender kurulu olmalı) | `claude mcp add --scope project blender uvx mcp-for-blender` ve `uvx mcp-for-blender install-addon` |
| İlk müşteri yayına çıkınca | `claude mcp add --scope project --transport http sentry https://mcp.sentry.dev/mcp` |

Blender MCP, Blender içinde kod çalıştırabilir; yalnızca kendi dosyalarınızla kullanın.

## 4. Alışkanlıklar (en büyük tasarruf)

- Her yeni işe `/clear` ile başlayın; uzun oturumda `/compact`.
- Büyük işte önce plan modu, onay, sonra uygulama.
- O işte gerekmeyen MCP'leri `/mcp` ile kapatın.
- Dar ve net istek: "şu dosyadaki şu fonksiyonu düzelt".
- Rutin işte daha ucuz model, mimari kararda güçlü model.

## Güvenlik notu

Anthropic dışındaki pluginler (caveman, context-mode, rtk, Blender MCP) Anthropic tarafından incelenmez. Kurmadan önce depolarına bakın, şüpheli bir şey görürseniz kurmayın.
