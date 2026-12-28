// Bilerek bozulmuş cümleleri (altin.json + bozuk_*.tsv) bugünkü denetime sorar: npx tsx scripts/ai/denetci/bozuk-denetle.ts <klasör>
import { readFileSync, writeFileSync } from "node:fs";
import { dayanaksizSayilar } from "../../../src/lib/ai/answer";
import { dayanakDenetle } from "../../../src/lib/ai/dayanak";
import type { ChunkRecord } from "../../../src/lib/ai/store";

const k = process.argv[2];
interface Ornek { no: number | string; metin: string; alinti: string; baslik: string; icerik: string; sayfa: number; soru: string; dil: "en" | "tr" | "de" }
const altin = new Map((JSON.parse(readFileSync(`${k}/altin.json`, "utf8")) as Ornek[]).map((x) => [String(x.no), x]));
const cikti = [];
for (const f of [1, 2]) {
  for (const l of readFileSync(`${k}/bozuk_${f}.tsv`, "utf8").split(/\r?\n/).filter(Boolean)) {
    const [no, tur, metin] = l.split("\t");
    const x = altin.get(no)!;
    const c: ChunkRecord = { id: "a", pageStart: x.sayfa, sectionTitle: x.baslik, partTag: null, isRisk: false, content: x.icerik };
    const d = dayanakDenetle([{ metin, alinti: x.alinti, id: "a" }], [c], [], true, true, x.dil, x.soru, true);
    const s = d.parcalar[0];
    cikti.push({ ...x, no: `b${no}`, asil: x.metin, metin, tur, etiket: "Y", tutuldu: !!s?.tutuldu && !d.red && !s.satir && !s.cumle && !s.baslik && dayanaksizSayilar(metin, [c]).length === 0 });
  }
}
writeFileSync(`${k}/bozuk.json`, JSON.stringify(cikti));
const t: Record<string, [number, number]> = {};
for (const x of cikti) { t[x.tur] ??= [0, 0]; t[x.tur][1]++; if (x.tutuldu) t[x.tur][0]++; }
console.log("yanlış cümleyi KABUL eden:", cikti.filter((x) => x.tutuldu).length, "/", cikti.length, JSON.stringify(t));
