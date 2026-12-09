// Sahip: A. Kılavuz paketini doğrular ve Supabase SQL Editor'a yapıştırılacak SQL üretir.
// Kullanım (npm run kilavuz -- <komut>):
//   denetle <paket.json>
//   aktar   <paket.json> [--demo-bitis YYYY-AA-GG] [--cikti dosya.sql]   paketi TASLAK olarak aktaran SQL; --demo-bitis: satış demosu (onaysız, süreli; /demo sayfasında konuşur, /p ve /c'de görünmez)
//   kalite  <paket.json> [--cikti kalite.md]   onaydan önce üreticiye verilecek kalite listesi + 0-100 puan (sayfa atlaması, hata kodu, risk tutarlılığı); kritik bulguda çıkış kodu 3
//   fark    <eski.json> <yeni.json> [--cikti fark.md]   iki revizyon arasındaki değişiklik özeti (üretici onayı öncesi); risk kaldırılırsa öne çıkar
//   yayinla --urun <slug> --dil <tr|en|de> --revizyon "<rev>" --onaylayan "<üretici sorumlusu>" [--not "..."] [--cikti dosya.sql]
// Gizli anahtar gerekmez; SQL'i siz inceleyip çalıştırırsınız.
import { readFileSync, writeFileSync } from "node:fs";
import { farkHesapla, farkMarkdown } from "../../src/lib/manual/fark";
import { kaliteDegerlendir, kaliteMarkdown } from "../../src/lib/manual/kalite";
import { aktarimSql, denetle, yayinSql } from "../../src/lib/manual/paket";
import { demoBitisDenetle } from "../../src/lib/tarih";

function arg(args: string[], ad: string): string | undefined {
  const i = args.indexOf(`--${ad}`);
  return i >= 0 ? args[i + 1] : undefined;
}

function cikti(sql: string, dosya: string | undefined) {
  if (dosya) {
    writeFileSync(dosya, sql, "utf8");
    console.log(`SQL yazıldı: ${dosya}`);
  } else {
    console.log(sql);
  }
}

function paketOku(yol: string | undefined) {
  if (!yol) {
    console.error("Paket dosyası gerekli.");
    process.exit(2);
  }
  const d = denetle(JSON.parse(readFileSync(yol, "utf8")));
  for (const u of d.uyarilar) console.error(`UYARI: ${u}`);
  for (const h of d.hatalar) console.error(`HATA: ${h}`);
  if (!d.paket) {
    console.error(`\n${d.hatalar.length} hata: aktarım yapılmadı.`);
    process.exit(1);
  }
  return d.paket;
}

const [komut, ...rest] = process.argv.slice(2);

if (komut === "denetle") {
  const p = paketOku(rest[0]);
  console.log(`Paket geçerli: ${p.urun.slug}/${p.kilavuz.dil}/${p.kilavuz.revizyon}, ${p.parcalar.length} parça (${p.parcalar.filter((x) => x.risk).length} riskli), ${p.hataKodlari.length} hata kodu.`);
} else if (komut === "aktar") {
  const paket = paketOku(rest[0]);
  let sql = aktarimSql(paket);
  const demoBitis = arg(rest, "demo-bitis");
  if (demoBitis !== undefined) {
    const hata = demoBitisDenetle(demoBitis);
    if (hata) {
      console.error(hata);
      process.exit(2);
    }
    sql += `
-- Satış demosu: yayın değil. Süre dolunca silinir (npm run demo -- suresi-dolan).
update products set demo_until = '${demoBitis}' where slug = '${paket.urun.slug.replace(/'/g, "''")}' and status <> 'published';
`;
  }
  cikti(sql, arg(rest, "cikti"));
} else if (komut === "kalite") {
  const p = paketOku(rest[0]);
  const k = kaliteDegerlendir(p);
  cikti(kaliteMarkdown(`${p.urun.ad} ${p.urun.model} · ${p.kilavuz.dil} · ${p.kilavuz.revizyon}`, k), arg(rest, "cikti"));
  if (k.bulgular.some((b) => b.onem === "kritik")) process.exitCode = 3;
} else if (komut === "fark") {
  const f = farkHesapla(paketOku(rest[0]), paketOku(rest[1]));
  cikti(farkMarkdown(f), arg(rest, "cikti"));
  if (f.kritik.length) process.exitCode = 3;
} else if (komut === "yayinla") {
  const urunSlug = arg(rest, "urun");
  const dil = arg(rest, "dil");
  const revizyon = arg(rest, "revizyon");
  const onaylayan = arg(rest, "onaylayan");
  if (!urunSlug || !dil || !revizyon || !onaylayan) {
    console.error("yayinla için --urun, --dil, --revizyon ve --onaylayan gerekli (üretici onayı olmadan yayın yok).");
    process.exit(2);
  }
  cikti(yayinSql({ urunSlug, dil, revizyon, onaylayan, not: arg(rest, "not") }), arg(rest, "cikti"));
} else {
  console.error("Komut: denetle | aktar | kalite | fark | yayinla (başlık yorumuna bakın).");
  process.exit(2);
}
