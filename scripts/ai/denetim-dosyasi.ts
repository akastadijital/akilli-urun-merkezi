// Satış öncesi cevap denetimi: sınavdaki cevapları kılavuz metniyle yan yana, büyük bir modelin okuyacağı dosyalara yazar.
// Kullanım (beceri: /cevap-denetle):
//   npm run ai-denetim -- <çıktı klasörü> <ham.jsonl …> [--parca 25] [--oynat]
// Klasöre yazılanlar: <makine>.<dil>.kilavuz.md (sayfa sayfa bütün kılavuz) ve <makine>.<dil>.<n>.md (en çok --parca cevap).
// Canlıda gösterilen cevap denetlenir. --oynat ile (ya da eski kayıtta cevap yoksa) cevap bugünkü kodla yeniden üretilir;
// üretilemeyen kayıtlar sayılır ve yazılır, sessizce atlanmaz.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { kayitOku, kayitOynat, paketAl } from "./oynat";

async function main() {
  const arg = process.argv.slice(2);
  const oi = arg.indexOf("--oynat");
  if (oi >= 0) arg.splice(oi, 1);
  const pi = arg.indexOf("--parca");
  const parca = pi >= 0 ? Number(arg.splice(pi, 2)[1]) : 25;
  const [klasor, ...dosyalar] = arg;
  if (!klasor || dosyalar.length === 0 || !(parca > 0)) {
    console.error("Kullanım: npm run ai-denetim -- <çıktı klasörü> <ham.jsonl …> [--parca 25] [--oynat]");
    process.exit(2);
  }
  mkdirSync(klasor, { recursive: true });
  const makineler = new Map<string, { paket: string; cevaplar: Map<string, string> }>();
  let uyusmaz = 0;
  let ayni = 0;
  for (const k of dosyalar.flatMap(kayitOku)) {
    const r = oi < 0 && k.cevap ? { cevap: k.cevap } : await kayitOynat(k);
    const paket = paketAl(k.paket);
    if (!r || r === "uyusmaz" || !paket) {
      uyusmaz++;
      continue;
    }
    const ad = `${paket.urun.slug}.${paket.kilavuz.dil}`;
    if (!makineler.has(ad)) makineler.set(ad, { paket: k.paket, cevaplar: new Map() });
    const { cevaplar } = makineler.get(ad)!;
    const a = r.cevap;
    const govde = a.warning && a.answer.startsWith(a.warning) ? a.answer.slice(a.warning.length).trim() : a.answer;
    const metin = [
      ...(k.gecmis ?? []).map((g) => `- Önceki ${g.role === "user" ? "soru" : "cevap"}: ${g.text}`),
      `- Gösterilen sayfalar: ${a.sources.map((s) => (s.pageEnd ? `${s.pageStart}-${s.pageEnd}` : s.pageStart)).join(", ") || "yok"}${a.handoff ? " · servise aktarıldı" : ""}`,
      `- Kırmızı uyarı: ${a.warning ?? "yok"}`,
      `- Cevap: ${govde}`,
      ...(a.followUp ? [`- Netleştirici soru: ${a.followUp} [${(a.choices ?? []).join(" | ")}]`] : []),
    ].join("\n");
    const anahtar = `${k.soru}\n\n${metin}`;
    if (cevaplar.has(anahtar)) ayni++;
    else cevaplar.set(anahtar, k.soru);
  }
  for (const [ad, { paket: yol, cevaplar }] of makineler) {
    const paket = paketAl(yol)!;
    const kod = paket.hataKodlari?.length ? `\n# Hata kodları\n\n${JSON.stringify(paket.hataKodlari, null, 1)}\n` : "";
    writeFileSync(
      join(klasor, `${ad}.kilavuz.md`),
      `# ${paket.urun.ad} · kılavuz (${paket.kilavuz.dil})\n\n${paket.parcalar.map((c) => `## [sayfa ${c.sayfaBaslangic}${c.sayfaBitis > c.sayfaBaslangic ? `-${c.sayfaBitis}` : ""}] ${c.baslik}\n\n${c.metin}\n`).join("\n")}${kod}`,
    );
    const hepsi = [...cevaplar.keys()].map((x, i) => `## C${i + 1}. ${x}\n`);
    for (let i = 0; i * parca < hepsi.length; i++) writeFileSync(join(klasor, `${ad}.${i + 1}.md`), hepsi.slice(i * parca, (i + 1) * parca).join("\n"));
    console.log(`${ad}: ${hepsi.length} cevap, ${Math.ceil(hepsi.length / parca)} dosya`);
  }
  console.log(`Aynı cevap (bir kez yazıldı): ${ayni}; yeniden üretilemeyen kayıt: ${uyusmaz}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
