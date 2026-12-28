// Kuralların attığı etiketli cümlelerde modele sormayı engelleyen koşullar (geriAlmaEngelleri): npx tsx engel.ts <klasör> -> engel.json
import { readFileSync, writeFileSync } from "node:fs";
import { geriAlmaEngelleri } from "../../../src/lib/ai/dayanak";
const k = process.argv[2];
const oku = (d: string) => JSON.parse(readFileSync(`${k}/${d}.json`, "utf8")) as Record<string, string>[];
const o: Record<string, string[]> = {};
for (const x of [...oku("altin"), ...oku("bozuk")])
  if (!x.tutuldu) o[x.no] = geriAlmaEngelleri(x.metin, x.alinti, { id: "a", pageStart: 1, sectionTitle: x.baslik, partTag: null, isRisk: false, content: x.icerik }, x.soru);
writeFileSync(`${k}/engel.json`, JSON.stringify(o));
