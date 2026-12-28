// Kuralların tek başına kararını (tutuldu), modelin olumlu puanıyla kalıp kalmayacağını (geriAlinir) ve kesin kural ihlalini (kati) yeniden yazar.
// npx tsx scripts/ai/denetci/bugun-yeniden.ts <klasör> [kayıt.jsonl]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dayanaksizSayilar } from "../../../src/lib/ai/answer";
import { alintiBaglamiSinif, basiliTutmaKayip, dayanakDenetle, karsitDegisim, modelIstisnasiEksik, olumsuzSinif, yasakKorunur } from "../../../src/lib/ai/dayanak";
import type { ChunkRecord } from "../../../src/lib/ai/store";

interface Cumle { metin: string; alinti: string; baslik: string; icerik: string; sayfa: number; soru: string; dil: "en" | "tr" | "de"; tutuldu: boolean; kati?: string; geriAlinir?: boolean }
const say: Record<string, number> = {};
function karar(x: Cumle): Cumle {
  const c: ChunkRecord = { id: "a", pageStart: x.sayfa, sectionTitle: x.baslik, partTag: null, isRisk: false, content: x.icerik };
  const denetle = (model: boolean) => {
    const d = dayanakDenetle([{ metin: x.metin, alinti: x.alinti, id: "a" }], [c], [], true, true, x.dil, x.soru, true, model ? () => true : undefined);
    const s = d.parcalar[0];
    return !!s?.tutuldu && !d.red && !s.satir && !s.cumle && !s.baslik && dayanaksizSayilar(x.metin, [c]).length === 0;
  };
  const kati = dayanaksizSayilar(x.metin, [c]).length > 0 ? "sayı"
    : basiliTutmaKayip(x.metin, x.alinti) ? "basılı tutma"
    : modelIstisnasiEksik(x.metin, x.alinti, c, x.soru) ? "model istisnası"
    : karsitDegisim(x.metin, x.alinti) ? "karşıt sözcük"
    : !yasakKorunur(alintiBaglamiSinif(x.alinti, c), olumsuzSinif(x.metin)) ? "yasak düştü" : "";
  const tutuldu = denetle(false);
  const geriAlinir = !tutuldu && denetle(true);
  if (tutuldu !== x.tutuldu) say.degisen = (say.degisen ?? 0) + 1;
  if (!tutuldu) say[kati || "başka"] = (say[kati || "başka"] ?? 0) + 1;
  return { ...x, tutuldu, kati, geriAlinir };
}
const [k, kayit] = process.argv.slice(2);
for (const ad of ["altin.json", "bozuk.json"]) {
  if (!existsSync(`${k}/${ad}`)) continue;
  writeFileSync(`${k}/${ad}`, JSON.stringify((JSON.parse(readFileSync(`${k}/${ad}`, "utf8")) as Cumle[]).map(karar)));
}
console.log(k, JSON.stringify(say));
if (kayit) {
  for (const a of Object.keys(say)) delete say[a];
  const l = readFileSync(kayit, "utf8").split(/\r?\n/).filter(Boolean).map((s) => karar(JSON.parse(s) as Cumle));
  writeFileSync(kayit, l.map((x) => JSON.stringify(x)).join("\n"));
  console.log(kayit, l.length, "silinen", l.filter((x) => !x.tutuldu).length, JSON.stringify(say));
}
