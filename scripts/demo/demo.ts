// Sahip: B. Kişisel satış demosu hattı (/demo-hazirla). Kılavuz paketini A'nın doğrulayıcısıyla denetler (kopyalamaz).
// Kullanım (npm run demo -- <komut>):
//   denetle      demolar/<firma>                       demo.json + demolar/<firma>/<model>/paket.<dil>.json
//   hazirla      demolar/<firma> [--site https://…] [--sorumlu pucrix] [--takip]
//                → qr.png, mesaj.md; --takip ile satis/takip.csv'ye satır ekler (aynı demo_url varsa eklemez)
//   suresi-dolan [--bugun YYYY-AA-GG]                  silinme tarihi gelmiş demoları listeler (çıkış kodu 1)
//   kuyruk       [--adet 5] [--bugun YYYY-AA-GG]       bu hafta elle gönderilecek demolar: mesaj + numarasız WhatsApp bağlantısı
//   asama        <firma-slug> <gonderildi|gorusme|pilot|kapandi> [--kanal linkedin] [--not "…"]   takip.csv'yi günceller
//   ozet                                               aşama sayıları ve dönüşüm (gönderilen → görüşme → pilot)
// Mesaj OTOMATİK GÖNDERİLMEZ; telefon/e-posta saklanmaz.
// Site adresi: --site ya da SITE_URL. Gizli anahtar gerekmez, veritabanına yazmaz.
import { existsSync, readdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { basename, join } from "node:path";
import { denetle as denetlePaket } from "../../src/lib/manual/paket";
import { qrPng } from "../../src/modules/demo/qr-png";
import {
  demoAdresi,
  denetleDemo,
  gonderimMesaji,
  suresiDolanlar,
  TAKIP_BASLIK,
  takipSatiri,
  type DemoTanimi,
} from "../../src/modules/demo/tanim";
import {
  ASAMALAR,
  asamaGuncelle,
  donusum,
  HAFTALIK_ADET,
  kuyruk,
  takipOku,
  takipYaz,
  whatsappPaylasim,
  type Asama,
} from "../../src/modules/demo/takip";

const KOK = "demolar";
const TAKIP = join("satis", "takip.csv");

function arg(args: string[], ad: string): string | undefined {
  const i = args.indexOf(`--${ad}`);
  return i >= 0 ? args[i + 1] : undefined;
}

function cik(mesaj: string, kod = 1): never {
  console.error(mesaj);
  process.exit(kod);
}

function jsonOku(yol: string): unknown {
  try {
    return JSON.parse(readFileSync(yol, "utf8"));
  } catch (e) {
    return cik(`${yol} okunamadı: ${(e as Error).message}`);
  }
}

/** demo.json + paketleri denetler; hata varsa çıkar. */
function denetleDizin(dizin: string | undefined): DemoTanimi {
  if (!dizin) cik("Demo dizini gerekli: demolar/<firma>", 2);
  const yol = join(dizin, "demo.json");
  if (!existsSync(yol)) cik(`${yol} yok. Biçim: demolar/README.md`, 2);

  const d = denetleDemo(jsonOku(yol));
  const hatalar = [...d.hatalar];
  const uyarilar = [...d.uyarilar];
  const t = d.tanim;

  if (t && basename(dizin) !== t.firma.slug) hatalar.push(`Dizin adı (${basename(dizin)}) firma.slug (${t.firma.slug}) ile aynı olmalı.`);

  if (t) {
    const paketDizini = join(dizin, t.model);
    const paketler = existsSync(paketDizini) ? readdirSync(paketDizini).filter((f) => /^paket\.[a-z]{2}\.json$/.test(f)) : [];
    if (paketler.length === 0) {
      uyarilar.push(`${paketDizini}/paket.<dil>.json yok: demo sohbeti cevap veremez (kılavuz işlenmeli: /kilavuz-isle hafif sürüm).`);
    }
    for (const f of paketler) {
      const p = denetlePaket(jsonOku(join(paketDizini, f)));
      for (const h of p.hatalar) hatalar.push(`${f}: ${h}`);
      for (const u of p.uyarilar) uyarilar.push(`${f}: ${u}`);
      if (!p.paket) continue;
      if (p.paket.firma.slug !== t.firma.slug) hatalar.push(`${f}: firma.slug demo.json ile aynı olmalı.`);
      if (p.paket.urun.slug !== t.model) hatalar.push(`${f}: urun.slug (${p.paket.urun.slug}) demo modeliyle (${t.model}) aynı olmalı.`);
      if (!t.diller.includes(p.paket.kilavuz.dil)) uyarilar.push(`${f}: dil ${p.paket.kilavuz.dil} demo.json diller listesinde yok.`);
    }
    const eksikDil = t.diller.filter((dil) => !paketler.includes(`paket.${dil}.json`));
    if (paketler.length > 0 && eksikDil.length > 0) uyarilar.push(`Paketi olmayan hedef dil: ${eksikDil.join(", ")}.`);
  }

  for (const u of uyarilar) console.error(`UYARI: ${u}`);
  for (const h of hatalar) console.error(`HATA: ${h}`);
  if (!t || hatalar.length > 0) cik(`\n${hatalar.length} hata: demo hazırlanmadı.`);
  return t;
}

const [komut, ...rest] = process.argv.slice(2);

if (komut === "denetle") {
  const t = denetleDizin(rest[0]);
  console.log(`Demo geçerli: ${t.firma.slug}/${t.model} (${t.diller.join(", ")}), silinme ${t.silinme}.`);
} else if (komut === "hazirla") {
  const dizin = rest[0];
  const t = denetleDizin(dizin);
  const site = arg(rest, "site") ?? process.env.SITE_URL;
  if (!site) cik("Site adresi gerekli: --site https://… ya da SITE_URL.", 2);
  let adres: string;
  try {
    adres = demoAdresi(site, t);
  } catch (e) {
    cik((e as Error).message, 2);
  }

  writeFileSync(join(dizin, "qr.png"), qrPng(adres));
  const mesaj = gonderimMesaji(t, adres);
  writeFileSync(
    join(dizin, "mesaj.md"),
    `# Gönderim mesajı: ${t.firma.ad}\n\nDemo: ${adres}\nSilinme: ${t.silinme}\n\n${mesaj}\n`,
    "utf8",
  );
  console.log(`Hazır: ${join(dizin, "qr.png")}, ${join(dizin, "mesaj.md")}\n\n${mesaj}\n`);

  const satir = takipSatiri(t, adres, arg(rest, "sorumlu") ?? "pucrix");
  if (rest.includes("--takip")) {
    const mevcut = existsSync(TAKIP) ? readFileSync(TAKIP, "utf8") : "";
    if (mevcut.split(/\r?\n/)[0]?.trim() !== TAKIP_BASLIK) cik(`${TAKIP} başlığı beklenenden farklı; elle kontrol edin.`);
    if (mevcut.includes(`,${adres},`)) {
      console.log(`${TAKIP}: bu demo zaten kayıtlı, eklenmedi.`);
    } else {
      appendFileSync(TAKIP, `${mevcut.endsWith("\n") ? "" : "\n"}${satir}\n`, "utf8");
      console.log(`${TAKIP}: satır eklendi.`);
    }
  } else {
    console.log(`satis/takip.csv satırı (eklemek için --takip):\n${satir}`);
  }
} else if (komut === "suresi-dolan") {
  const bugun = arg(rest, "bugun") ?? new Date().toISOString().slice(0, 10);
  const tanimlar = (existsSync(KOK) ? readdirSync(KOK, { withFileTypes: true }) : [])
    .filter((e) => e.isDirectory() && existsSync(join(KOK, e.name, "demo.json")))
    .map((e) => ({ dizin: join(KOK, e.name), ...(jsonOku(join(KOK, e.name, "demo.json")) as DemoTanimi) }));
  const dolan = suresiDolanlar(tanimlar, bugun);
  if (dolan.length === 0) {
    console.log(`Süresi dolan demo yok (${bugun}).`);
  } else {
    for (const d of dolan) console.log(`${d.dizin}  silinme ${d.silinme}`);
    cik(`\n${dolan.length} demo silinmeli: dizini ve veritabanındaki demo kaydını kaldırın.`);
  }
} else if (komut === "kuyruk" || komut === "asama" || komut === "ozet") {
  const bugun = arg(rest, "bugun") ?? new Date().toISOString().slice(0, 10);
  if (!existsSync(TAKIP)) cik(`${TAKIP} yok.`);
  let satirlar;
  try {
    satirlar = takipOku(readFileSync(TAKIP, "utf8"));
  } catch (e) {
    cik((e as Error).message);
  }

  if (komut === "kuyruk") {
    const demolar = new Map<string, string>();
    if (existsSync(KOK)) {
      for (const e of readdirSync(KOK, { withFileTypes: true })) {
        const yol = join(KOK, e.name, "demo.json");
        if (!e.isDirectory() || !existsSync(yol)) continue;
        const d = denetleDemo(jsonOku(yol));
        if (d.tanim) demolar.set(d.tanim.firma.slug, d.tanim.silinme);
      }
    }
    const adet = Number(arg(rest, "adet") ?? HAFTALIK_ADET);
    const liste = kuyruk(satirlar, demolar, bugun, Number.isInteger(adet) && adet > 0 ? adet : HAFTALIK_ADET);
    const hazir = satirlar.filter((x) => x.asama === "demo_hazir").length;
    if (liste.length === 0) {
      console.log(`Gönderilecek demo yok (demo_hazir: ${hazir}; dosyası olmayan ya da süresi 3 günden az kalanlar atlanır).`);
    }
    liste.forEach((o, i) => {
      const yol = join(KOK, o.firmaSlug, "demo.json");
      const d = denetleDemo(jsonOku(yol)).tanim!;
      const mesaj = gonderimMesaji(d, o.satir.demo_url);
      console.log(`
${i + 1}. ${o.satir.firma}${o.satir.yetkili ? ` (${o.satir.yetkili})` : ""}  silinme ${o.silinme}`);
      console.log(`   Demo: ${o.satir.demo_url}`);
      console.log(`   QR:   ${join(KOK, o.firmaSlug, "qr.png")}`);
      console.log(`   Mesaj: ${mesaj}`);
      console.log(`   WhatsApp (alıcıyı WhatsApp'ta seçin): ${whatsappPaylasim(mesaj)}`);
      console.log(`   Gönderince: npm run demo -- asama ${o.firmaSlug} gonderildi`);
    });
    if (liste.length > 0) console.log(`
${liste.length} demo (haftalık hedef ${HAFTALIK_ADET}; kuyrukta toplam ${hazir}).`);
  } else if (komut === "asama") {
    const [firma, yeni] = rest;
    if (!firma || !yeni) cik("Kullanım: asama <firma-slug> <gonderildi|gorusme|pilot|kapandi>", 2);
    if (!(ASAMALAR as readonly string[]).includes(yeni) || yeni === "demo_hazir") {
      cik(`Aşama: ${ASAMALAR.filter((a) => a !== "demo_hazir").join(" | ")}`, 2);
    }
    try {
      const yeniSatirlar = asamaGuncelle(satirlar, firma, yeni as Asama, bugun, { kanal: arg(rest, "kanal"), not: arg(rest, "not") });
      writeFileSync(TAKIP, takipYaz(yeniSatirlar), "utf8");
      const s = yeniSatirlar.find((x) => x.demo_url.includes(`/demo/${firma}/`))!;
      console.log(`${TAKIP}: ${s.firma} → ${s.asama}. Sonraki adım: ${s.sonraki_adim}`);
    } catch (e) {
      cik((e as Error).message);
    }
  } else {
    const d = donusum(satirlar);
    for (const a of ASAMALAR) console.log(`${a.padEnd(11)} ${d.sayilar[a]}`);
    const y = (v: number | null) => (v === null ? "–" : `%${v}`);
    console.log(`
Gönderilen ${d.gonderilen} → görüşme ${y(d.gorusmeOrani)} → pilot ${y(d.pilotOrani)}`);
  }
} else {
  cik("Komut: denetle | hazirla | suresi-dolan | kuyruk | asama | ozet (başlık yorumuna bakın).", 2);
}
