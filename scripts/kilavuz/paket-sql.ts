// Sahip: A. Kılavuz paketini doğrular ve Supabase SQL Editor'a yapıştırılacak SQL üretir.
// Kullanım (npm run kilavuz -- <komut>):
//   denetle <paket.json>
//   aktar   <paket.json> [--demo-bitis YYYY-AA-GG] [--cikti dosya.sql]   paketi TASLAK olarak aktaran SQL; --demo-bitis: satış demosu (onaysız, süreli; /demo sayfasında konuşur, /p ve /c'de görünmez)
//   kalite  <paket.json> [--cikti kalite.md]   onaydan önce üreticiye verilecek kalite listesi + 0-100 puan (sayfa atlaması, hata kodu, risk tutarlılığı); kritik bulguda çıkış kodu 3
//   karne   <kilavuz.pdf> [--model "<etiketteki ad>"] [--cikti karne.md]   2023/1230 EK III 1.7.4.2'nin istediği bilgiler kılavuzda var mı, hangi sayfada
//   fark    <eski.json> <yeni.json> [--cikti fark.md]   iki revizyon arasındaki değişiklik özeti (üretici onayı öncesi); risk kaldırılırsa öne çıkar
//   uyari-denetimi <paket.json> [--saglayici claude] [--cikti adaylar.json]   yayın öncesi eksik uyarı denetimi: uyarısız bölümdeki
//           tehlikeli talimatlar; --saglayici ile LLM eler ve uyarı metni önerir (ANTHROPIC_API_KEY ortamdan). Her aday için
//           "kabul" (true/false) ve "uyari" metnini JSON'da siz doldurursunuz; LLM kabul etmez
//   uyari-ekle <paket.json> <adaylar.json> --cikti <yeni-paket.json>   kabul edilen uyarıları "⚠ EK UYARI:" satırıyla pakete işler
//           (üretici onay sayfasında ayrıca görür)
//   yayinla --urun <slug> --dil <tr|en|de> --revizyon "<rev>" --onaylayan "<üretici sorumlusu>" --not "Kanıt: ..." (TEST onayında gerekmez) [--cikti dosya.sql]
// Gizli anahtar gerekmez; SQL'i siz inceleyip çalıştırırsınız.
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { farkHesapla, farkMarkdown } from "../../src/lib/manual/fark";
import { kaliteDegerlendir, kaliteMarkdown } from "../../src/lib/manual/kalite";
import {
  denetimCevabiUygula,
  denetimIstemi,
  denetimMarkdown,
  eksikUyariAdaylari,
  uyarilariEkle,
  type EksikUyariAdayi,
} from "../../src/lib/manual/eksik-uyari";
import { karneCikar, karneMarkdown } from "../../src/lib/manual/karne";
import { pdfSayfalari } from "../../src/lib/manual/pdf-oku";
import { createClaudeProvider } from "../../src/lib/ai/provider";
import { aktarimSql, denetle, yayinSql } from "../../src/lib/manual/paket";
import { kanitNotuGecerli } from "../../src/lib/onay-kaniti";
import { TEST_ONAY_ONEKI } from "../../src/modules/kurulum/onay";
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
  const k = kaliteDegerlendir({ ...p, dil: p.kilavuz.dil });
  cikti(kaliteMarkdown(`${p.urun.ad} ${p.urun.model} · ${p.kilavuz.dil} · ${p.kilavuz.revizyon}`, k), arg(rest, "cikti"));
  if (k.bulgular.some((b) => b.onem === "kritik")) process.exitCode = 3;
} else if (komut === "karne") {
  if (!rest[0]) {
    console.error("PDF dosyası gerekli.");
    process.exit(2);
  }
  void (async () => {
    const o = await pdfSayfalari(new Uint8Array(readFileSync(rest[0])));
    if (!o.tamam) throw new Error(o.neden);
    const md = karneMarkdown(basename(rest[0]), karneCikar(o.sayfalar, { model: arg(rest, "model") }));
    const dosya = arg(rest, "cikti");
    if (dosya) writeFileSync(dosya, md, "utf8");
    console.log(dosya ? `Karne yazıldı: ${dosya}` : md);
  })().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(2);
  });
} else if (komut === "fark") {
  const f = farkHesapla(paketOku(rest[0]), paketOku(rest[1]));
  cikti(farkMarkdown(f), arg(rest, "cikti"));
  if (f.kritik.length) process.exitCode = 3;
} else if (komut === "uyari-denetimi") {
  const p = paketOku(rest[0]);
  const baslik = `${p.urun.ad} ${p.urun.model} · ${p.kilavuz.dil} · ${p.kilavuz.revizyon}`;
  void (async () => {
    let adaylar = eksikUyariAdaylari(p);
    if (arg(rest, "saglayici") === "claude" && adaylar.length > 0) {
      if (!process.env.ANTHROPIC_API_KEY) {
        console.error("ANTHROPIC_API_KEY ortam değişkeni yok.");
        process.exit(2);
      }
      const provider = createClaudeProvider(process.env.ANTHROPIC_API_KEY, process.env.ANTHROPIC_MODEL || undefined);
      adaylar = denetimCevabiUygula(await provider.complete(denetimIstemi(p, adaylar)), adaylar);
    }
    const dosya = arg(rest, "cikti");
    if (dosya) {
      writeFileSync(dosya, JSON.stringify(adaylar, null, 2), "utf8");
      console.log(`Adaylar yazıldı: ${dosya} (her biri için "kabul" ve "uyari" alanını doldurun)`);
    }
    console.log(denetimMarkdown(baslik, adaylar));
  })().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(2);
  });
} else if (komut === "uyari-ekle") {
  const p = paketOku(rest[0]);
  const dosya = arg(rest, "cikti");
  if (!rest[1] || !dosya) {
    console.error("uyari-ekle <paket.json> <adaylar.json> --cikti <yeni-paket.json>");
    process.exit(2);
  }
  const adaylar = JSON.parse(readFileSync(rest[1], "utf8")) as EksikUyariAdayi[];
  const bekleyen = adaylar.filter((a) => a.kabul === null).length;
  if (bekleyen > 0) console.error(`UYARI: ${bekleyen} aday için karar verilmedi (kabul: null); eklenmedi.`);
  const s = uyarilariEkle(p, adaylar);
  for (const h of s.hatalar) console.error(`HATA: ${h}`);
  const d = denetle(s.paket);
  if (!d.paket || s.hatalar.length > 0) {
    for (const h of d.hatalar) console.error(`HATA: ${h}`);
    process.exit(1);
  }
  writeFileSync(dosya, `${JSON.stringify(s.paket, null, 2)}\n`, "utf8");
  console.log(`${s.eklenen} uyarı eklendi: ${dosya}. Üretici onay sayfasında "Eklenen uyarılar" olarak görür.`);
} else if (komut === "yayinla") {
  const urunSlug = arg(rest, "urun");
  const dil = arg(rest, "dil");
  const revizyon = arg(rest, "revizyon");
  const onaylayan = arg(rest, "onaylayan");
  const not = arg(rest, "not");
  if (!urunSlug || !dil || !revizyon || !onaylayan || (!onaylayan.startsWith(TEST_ONAY_ONEKI) && !kanitNotuGecerli(not))) {
    console.error('yayinla için --urun, --dil, --revizyon ve --onaylayan gerekli (üretici onayı olmadan yayın yok). TEST dışında --not "Kanıt: <nasıl>, <tarih>. <nerede duruyor>" da gerekir.');
    process.exit(2);
  }
  cikti(yayinSql({ urunSlug, dil, revizyon, onaylayan, not }), arg(rest, "cikti"));
} else {
  console.error("Komut: denetle | aktar | kalite | fark | uyari-denetimi | uyari-ekle | yayinla (başlık yorumuna bakın).");
  process.exit(2);
}
