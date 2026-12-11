// Sahip: A. Canlıya çıkış araçları (docs/oneriler/2026-12-11-canliya-cikis.md). Hiçbir şey yazmaz.
// Kullanım (npm run canli -- <komut>):
//   duman <adres> [--urun <slug>] [--canli] [--sohbet]
//       Yayındaki siteye HTTP duman testi: /api/saglik, güvenlik başlıkları, HSTS, ürün sayfası, olmayan ürün noindex,
//       /admin 401, robots, site haritası (SITE_URL). --canli: canlı kuralları (HTTPS, SITE_URL, panel parolası zorunlu;
//       örnek ürün pk-200 görünmemeli). --sohbet: /api/chat'e "merhaba" (sabit cevap, LLM kredisi harcamaz).
//       Hata varsa çıkış kodu 1.
//   denetim-sql
//       Veritabanı güvenlik denetimi SQL'ini yazar (supabase/denetim.sql): Supabase SQL Editor'a yapıştırın,
//       satır dönmezse temiz.
//   kurulum-sql [--cikti <dosya>]
//       BOŞ CANLI Supabase projesi için tek dosyalık kurulum SQL'i: bütün migration'lar sırayla, tek işlemde,
//       schema_migrations kayıtlarıyla; seed yok. Boş olmayan veritabanında hiçbir şey yapmadan durur.
//       --cikti verilirse UTF-8 dosyaya yazar (PowerShell 5.1 `>` yönlendirmesi kodlamayı bozabilir); dosyanın içeriğini
//       SQL Editor'a yapıştırın: npm run canli '--' kurulum-sql --cikti canli-kurulum.sql
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dumanGecti, dumanTesti, type Seviye } from "../../src/lib/canli/duman";
import { kurulumSql } from "../../src/lib/canli/kurulum-sql";

const IM: Record<Seviye, string> = { tamam: "✓", uyari: "!", hata: "✗" };
const [komut, ...arg] = process.argv.slice(2);
const bayrak = (ad: string) => arg.includes(`--${ad}`);
const deger = (ad: string) => {
  const i = arg.indexOf(`--${ad}`);
  return i >= 0 ? arg[i + 1] : undefined;
};

async function main() {
  // PowerShell `npm run canli -- …` içindeki `--`'yi yutar; bayraklar npm'e gider ve sessizce kaybolur.
  if (["urun", "canli", "sohbet", "cikti"].some((b) => process.env[`npm_config_${b}`] !== undefined)) {
    console.error("Bayraklar npm'e gitti (PowerShell '--'yi yutar). Şöyle çalıştırın: npm run canli '--' duman <adres> --urun <slug> …");
    process.exit(2);
  }
  if (komut === "duman") {
    const adres = arg[0];
    if (!adres || adres.startsWith("--") || !/^https?:\/\//.test(adres)) {
      console.error("Kullanım: npm run canli -- duman <https://adres> [--urun <slug>] [--canli] [--sohbet]");
      process.exit(2);
    }
    const s = await dumanTesti(adres, { urun: deger("urun"), canli: bayrak("canli"), sohbet: bayrak("sohbet") });
    for (const x of s) console.log(`${IM[x.seviye]} ${x.ad}: ${x.ayrinti}`);
    const h = s.filter((x) => x.seviye === "hata").length;
    const u = s.filter((x) => x.seviye === "uyari").length;
    console.log(`\n${dumanGecti(s) ? "GEÇTİ" : "KALDI"}: ${s.length} denetim, ${h} hata, ${u} uyarı`);
    process.exit(dumanGecti(s) ? 0 : 1);
  }
  if (komut === "denetim-sql") {
    process.stdout.write(readFileSync(join(process.cwd(), "supabase", "denetim.sql"), "utf8"));
    return;
  }
  if (komut === "kurulum-sql") {
    const klasor = join(process.cwd(), "supabase", "migrations");
    const dosyalar = readdirSync(klasor)
      .filter((f) => f.endsWith(".sql"))
      .map((ad) => ({ ad, icerik: readFileSync(join(klasor, ad), "utf8") }));
    const sql = kurulumSql(dosyalar);
    const cikti = deger("cikti");
    if (cikti) {
      writeFileSync(cikti, sql, "utf8");
      console.error(`${dosyalar.length} migration, ${cikti} dosyasına yazıldı. SQL Editor'a yapıştırın (yalnızca boş projede).`);
    } else process.stdout.write(sql);
    return;
  }
  console.error("Komutlar: duman <adres> [--urun <slug>] [--canli] [--sohbet] | denetim-sql | kurulum-sql [--cikti <dosya>]");
  process.exit(2);
}

void main();
