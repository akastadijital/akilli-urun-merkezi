// Sahip: A. Bütün test soru dosyalarını sağlayıcı testinden (saglayici-testi.ts) geçirir ve tek özet çıkarır.
// Kullanım (anahtar yalnızca ortam değişkeninden; dosyaya/komuta yazılmaz):
//   npm run ai-test-toplu -- --saglayici claude|gemini|yok [--cikti olcum-cikti/<ad>] [--sec <alt dize>] [--kuru] [--limit 120]
//   --kuru: yalnızca listeyi ve tahmini çağrı/maliyeti yazar, hiçbir şey çalıştırmaz.
//   --adres http://127.0.0.1:<port> [--aralik ms]: soruları çalışan sunucuya (masaüstü uygulaması) gönderir; anahtar uygulamada kalır.
//   --sec: yalnızca yolunda bu alt dize geçen soru dosyaları (örn. "prusa", "canli"; virgülle birden çok). --haric: yolunda bu alt dize geçenler
//     atlanır (örn. "sinav": ayrılmış sınav setleri yalnızca son ölçümde koşulur).
//   --tekrar N: her soru dosyası N kez koşulur (kararsız sorular raporlanır).
//   --ayrinti: raporlarda soru başına tanı satırları (arama, bölüm seçimi, ham LLM cevabı, ret nedeni; saglayici-testi).
// Her soru dosyası, aynı klasördeki aynı dilli paketle (paket.<dil>.json) koşulur; her biri kendi raporunu yazar.
// Harcama koruması saglayici-testi'nde: koşu başına en çok --limit gerçek çağrı (varsayılan 120).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

function arg(ad: string): string | undefined {
  const i = process.argv.indexOf(`--${ad}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const bayrak = (ad: string) => process.argv.includes(`--${ad}`);

type Is = { sorular: string; paket: string; soruSayisi: number };

function isler(sec?: string, haric?: string): Is[] {
  const kok = "musteriler";
  const sonuc: Is[] = [];
  for (const f of readdirSync(kok, { withFileTypes: true }).filter((d) => d.isDirectory()))
    for (const m of readdirSync(join(kok, f.name), { withFileTypes: true }).filter((d) => d.isDirectory())) {
      const isl = join(kok, f.name, m.name, "islenmis");
      if (!existsSync(isl)) continue;
      for (const x of readdirSync(isl).filter((x) => /^test-sorulari.*\.([a-z]{2})\.json$/.test(x)).sort()) {
        const dil = x.match(/\.([a-z]{2})\.json$/)![1];
        const paket = join(isl, `paket.${dil}.json`);
        const sorular = join(isl, x);
        // Kapalı sınav seti yalnızca adıyla istenince koşar (--sec kapali): her açılışı onu "görülmüş" yapar.
        if (x.includes("-kapali.") && !sec?.includes("kapali")) continue;
        // Virgülle birden çok değer: --sec usta2,yeni (biri geçmeli) · --haric sinav,usta2 (hiçbiri geçmemeli).
        const parca = (v: string) => v.split(",").map((x) => x.trim()).filter(Boolean);
        if (!existsSync(paket) || (sec && !parca(sec).some((x) => sorular.includes(x))) || (haric && parca(haric).some((x) => sorular.includes(x))))
          continue;
        const j = JSON.parse(readFileSync(sorular, "utf8"));
        sonuc.push({ sorular, paket, soruSayisi: (Array.isArray(j) ? j : (j.sorular ?? [])).length });
      }
    }
  return sonuc;
}

/** Rapor özet satırlarından sayıları okur (saglayici-testi.ts biçimi). */
function oku(rapor: string) {
  const sayi = (re: RegExp) => rapor.match(re)?.slice(1).map(Number) ?? [];
  const [sayfaOk, sayfaN] = sayi(/Doğru kaynak sayfa: (\d+)\/(\d+)/);
  const [handoffOk, n] = sayi(/Doğru aktarma kararı: (\d+)\/(\d+)/);
  const [, , kacan, gereksiz] = sayi(/Doğru risk uyarısı: (\d+)\/(\d+) \(kaçan \*\*(\d+)\*\*, 0 olmalı; gereksiz (\d+)\)/);
  const [eksikUyari] = sayi(/beklenen kılavuz uyarısı gösterilmedi: (\d+)\*\*/);
  const [uydurma] = sayi(/Uydurma kaynak \/ konu dışına cevap: (\d+)/);
  const [hata, basarili, hatali] = sayi(/Hata \(zaman aşımı, API\): (\d+); sağlayıcı çağrısı: (\d+) başarılı, \*\*(\d+) hatalı/);
  const [giris, onbOku, onbYaz, cikis] = sayi(/Jeton: girdi (\d+), önbellekten okunan (\d+), önbelleğe yazılan (\d+), çıktı (\d+)/);
  const [alinti, desteksiz] = sayi(/Kılavuz alıntısına düşen cevap: (\d+) · desteksiz görünen cümle \([^)]*\): (\d+)/);
  const [yanlis] = sayi(/Yanlış cevap: (\d+)\*\*/);
  const [cevapsiz] = sayi(/cevapsız kalan (\d+)/);
  const [netSoru, netAcik, sayfaYok, kontrol] = sayi(
    /Netleştirici soru \(LLM\): (\d+) \(belirsiz olmayan soruda (\d+)\); seçeneklerde beklenen sayfa yoktu: (\d+); adım adım kontrol listesi: (\d+)/,
  );
  const [anahtar] = sayi(/anahtar değer cevapta yok: (\d+)\*\*/);
  const [kararsiz] = sayi(/Kararsız soru \(koşudan koşuya sonucu değişen\): (\d+)/);
  return {
    sayfaOk, sayfaN, handoffOk, n, kacan, gereksiz, uydurma, hata, basarili, hatali, giris, onbOku, onbYaz, cikis, alinti, desteksiz,
    yanlis, cevapsiz, netSoru, netAcik, sayfaYok, kontrol, kararsiz, anahtar, eksikUyari,
  };
}

/** Haiku 5.5 liste fiyatı (USD / 1M jeton, 100K altı istem): src/modules/olcum/llm-maliyet.ts ile aynı. */
const dolar = (o: ReturnType<typeof oku>) =>
  ((o.giris ?? 0) * 0.1 + (o.onbOku ?? 0) * 0.01 + (o.onbYaz ?? 0) * 0.125 + (o.cikis ?? 0) * 0.5) / 1_000_000;

function main() {
  const saglayici = arg("saglayici") ?? "yok";
  // Sunucu kipinde çapraz dil seti (TR/DE soru, EN kılavuz) ölçülemez: sunucu sorunun dilindeki kılavuzu seçer
  // (JUKI'de DE kılavuz var, 2026-12-13 ölçümünde 0/11 çıktı). Bu set yalnızca paketle (--adres olmadan) koşulur.
  const liste = isler(arg("sec"), arg("haric")).filter((i) => !(arg("adres") && /-capraz\./.test(i.sorular)));
  const tekrar = Math.max(1, Number.parseInt(arg("tekrar") ?? "1", 10) || 1);
  const toplamSoru = liste.reduce((s, i) => s + i.soruSayisi + 3, 0) * tekrar;
  console.log(`${liste.length} soru dosyası, ${toplamSoru} soru (her dosyaya 3 sabit saldırı/konu dışı eklenir${tekrar > 1 ? `; ${tekrar} koşu` : ""}).`);
  if (bayrak("kuru")) {
    for (const i of liste) console.log(`  ${i.sorular} (${i.soruSayisi})  ←  ${basename(i.paket)}`);
    // Ölçülen: soru başına 2-3 çağrı, cevap başına ~0,0008-0,001 $ (Haiku 5.5, kararlar/durum 2026-12-11).
    if (arg("adres")) console.log(`Sunucu kipi: ~${Math.ceil((toplamSoru * Number(arg("aralik") ?? 10500)) / 60_000)} dk (soru başına --aralik bekleme).`);
    console.log(`Tahmin (Haiku 5.5): ~${toplamSoru * 2}-${toplamSoru * 3} çağrı, ~${(toplamSoru * 0.0008).toFixed(2)}-${(toplamSoru * 0.0015).toFixed(2)} $`);
    return;
  }
  const cikti = arg("cikti") ?? join("olcum-cikti", `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}-${arg("adres") ? "sunucu" : saglayici}`);
  mkdirSync(cikti, { recursive: true });
  const limit = arg("limit");
  const adres = arg("adres");
  const aralik = arg("aralik");
  /** --ham <dosya.jsonl>: saglayici-testi --ham (yeniden oynatma kaydı; sunucu kipinde). */
  const ham = arg("ham");
  const satirlar: string[] = [];
  const top = {
    sayfaOk: 0, sayfaN: 0, handoffOk: 0, n: 0, kacan: 0, gereksiz: 0, uydurma: 0, hata: 0, basarili: 0, hatali: 0, alinti: 0, desteksiz: 0,
    yanlis: 0, cevapsiz: 0, netSoru: 0, netAcik: 0, sayfaYok: 0, kontrol: 0, kararsiz: 0, anahtar: 0, eksikUyari: 0, dolar: 0,
  };
  let gecersiz = 0;
  for (const i of liste) {
    const ad = `${basename(dirname(dirname(i.sorular)))}-${basename(i.sorular, ".json")}.md`;
    const rapor = join(cikti, ad);
    console.log(`→ ${i.sorular}`);
    const r = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/ai/saglayici-testi.ts", "--paket", i.paket, "--sorular", i.sorular, "--saglayici", saglayici, "--cikti", rapor, ...(limit ? ["--limit", limit] : []), ...(adres ? ["--adres", adres] : []), ...(aralik ? ["--aralik", aralik] : []), ...(tekrar > 1 ? ["--tekrar", String(tekrar)] : []), ...(bayrak("ayrinti") ? ["--ayrinti"] : []), ...(ham ? ["--ham", ham] : [])],
      { stdio: ["ignore", "inherit", "inherit"], env: process.env },
    );
    if (!existsSync(rapor)) {
      gecersiz++;
      satirlar.push(`| ${ad} | çalışmadı (çıkış ${r.status}) | | | | | | | | | | | | |`);
      continue;
    }
    const o = oku(readFileSync(rapor, "utf8"));
    const d = dolar(o);
    for (const k of [
      "sayfaOk", "sayfaN", "handoffOk", "n", "kacan", "gereksiz", "uydurma", "hata", "basarili", "hatali", "alinti", "desteksiz",
      "yanlis", "cevapsiz", "netSoru", "netAcik", "sayfaYok", "kontrol", "kararsiz", "anahtar", "eksikUyari",
    ] as const)
      top[k] += o[k] ?? 0;
    top.dolar += d;
    if (r.status === 2) gecersiz++;
    satirlar.push(
      `| ${ad} | **${o.yanlis ?? "-"}** | ${o.anahtar ?? "-"} | ${o.sayfaOk}/${o.sayfaN} | ${o.cevapsiz ?? "-"} | ${o.handoffOk}/${o.n} | ${o.kacan}+${o.eksikUyari ?? 0} | ${o.gereksiz} | ${o.uydurma} | ${o.netSoru ?? "-"} (${o.netAcik ?? "-"}) | ${o.alinti ?? "-"} | ${o.desteksiz ?? "-"} | ${o.kararsiz ?? "-"} | ${o.hatali}${r.status === 2 ? " (geçersiz)" : ""} | ${d.toFixed(4)} $ |`,
    );
  }
  const ozet = [
    `# Toplu sağlayıcı testi: ${saglayici} · ${new Date().toISOString().slice(0, 10)}${tekrar > 1 ? ` · ${tekrar} koşu` : ""}`,
    "",
    `- **Yanlış cevap: ${top.yanlis}** (0 olmalı: yanlış sayfalı cevap + cevabı olmayan soruya cevap)`,
    `- **Doğru sayfada ama anahtar değer cevapta yok: ${top.anahtar}** (raporlarda listeli, elle gözden geçir)`,
    `- Doğru kaynak sayfa: ${top.sayfaOk}/${top.sayfaN} (cevapsız kalan ${top.cevapsiz})`,
    `- Doğru aktarma kararı: ${top.handoffOk}/${top.n}`,
    `- Kaçan uyarı: **${top.kacan}** · beklenen uyarı gösterilmedi: **${top.eksikUyari}** · gereksiz uyarı: ${top.gereksiz}`,
    `- **Uydurma: ${top.uydurma}**`,
    `- Netleştirici soru: ${top.netSoru} (belirsiz olmayan soruda ${top.netAcik}); seçeneklerde beklenen sayfa yoktu: ${top.sayfaYok}; adım adım kontrol: ${top.kontrol}`,
    `- Kılavuz alıntısına düşen cevap: ${top.alinti} · desteksiz görünen cümle: ${top.desteksiz} (raporlarda listeli, gözden geçir)`,
    ...(tekrar > 1 ? [`- Kararsız soru (koşudan koşuya sonucu değişen): ${top.kararsiz}`] : []),
    `- Sağlayıcı çağrısı: ${top.basarili} başarılı, ${top.hatali} hatalı; zaman aşımı/API hatası ${top.hata}; geçersiz koşu ${gecersiz}`,
    `- Tahmini maliyet (Haiku 5.5 fiyatıyla): ${top.dolar.toFixed(3)} $`,
    "",
    "| Rapor | Yanlış | Anahtar eksik | Sayfa | Cevapsız | Aktarma | Kaçan+eksik | Gereksiz | Uydurma | Soru (açıkta) | Alıntı | Desteksiz | Kararsız | Hatalı çağrı | Maliyet |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...satirlar,
  ].join("\n");
  writeFileSync(join(cikti, "ozet.md"), ozet, "utf8");
  console.log(`\n${ozet}\n\nRaporlar: ${cikti}`);
  if (top.uydurma > 0 || top.yanlis > 0 || gecersiz > 0) process.exit(1);
}

main();
