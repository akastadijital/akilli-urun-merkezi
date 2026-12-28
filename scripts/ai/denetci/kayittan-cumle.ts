// Kayıtlı canlı cevaplardaki her LLM cümlesini, dayandığı alıntı ve kılavuz bölümüyle ve bugünkü denetimin kararıyla yazar.
// Çalıştır: npx tsx scripts/ai/denetci/kayittan-cumle.ts <kaynak ham.jsonl …> --cikti <dosya.jsonl>
import { readFileSync, writeFileSync } from "node:fs";
import { dayanaksizSayilar } from "../../../src/lib/ai/answer";
import { dayanakDenetle } from "../../../src/lib/ai/dayanak";
import type { ChunkRecord } from "../../../src/lib/ai/store";
import { denetle } from "../../../src/lib/manual/paket";

const a = process.argv.slice(2);
const c = a.indexOf("--cikti");
const cikti = a[c + 1];
const girdiler = a.slice(0, c);
const paketler = new Map<string, NonNullable<ReturnType<typeof denetle>["paket"]>>();
const goruldu = new Map<string, Record<string, unknown>>();
let sayac = 0, kimliksiz = 0, uymayan = 0;
for (const dosya of girdiler) {
  for (const satir of readFileSync(dosya, "utf8").split("\n").filter((x) => x.trim())) {
    const k = JSON.parse(satir) as { paket: string; soru: string; dil: string; gecmis?: { role: string; text: string }[]; tani: string[] };
    const yol = k.paket.replace(/\\/g, "/");
    if (!paketler.has(yol)) paketler.set(yol, denetle(JSON.parse(readFileSync(yol, "utf8"))).paket!);
    const paket = paketler.get(yol)!;
    const kim = k.tani.find((t) => t.startsWith("kimlikler: "));
    if (!kim) continue;
    const ids = kim.slice(11).split(",");
    if (ids.length !== paket.parcalar.length) { uymayan++; continue; }
    const chunks: ChunkRecord[] = paket.parcalar.map((p, i) => ({ id: ids[i], pageStart: p.sayfaBaslangic, sectionTitle: p.baslik, partTag: p.parcaEtiketi, isRisk: p.risk, content: p.metin }));
    const byId = new Map(chunks.map((x) => [x.id, x]));
    const soru = [k.soru, ...(k.gecmis ?? []).filter((g) => g.role === "user").map((g) => g.text)].join(" ");
    for (const t of k.tani.filter((x) => x.startsWith("llm_cevabi: "))) {
      let o: { parts?: { text?: string; quote?: string; id?: string }[] };
      try { o = JSON.parse(t.slice(12)); } catch { continue; }
      for (const p of o.parts ?? []) {
        if (!p.text?.trim() || !p.quote?.trim()) continue;
        sayac++;
        const kaynak = p.id ? byId.get(p.id) : undefined;
        if (!kaynak) { kimliksiz++; continue; }
        const an = JSON.stringify([yol, p.text, p.quote]);
        const v = goruldu.get(an);
        if (v) { v.kez = (v.kez as number) + 1; continue; }
        const d = dayanakDenetle([{ metin: p.text, alinti: p.quote, id: p.id }], chunks, [], true, true, paket.kilavuz.dil as "en", soru, true);
        const s = d.parcalar[0];
        // Kanıt LLM'in yazdığı bölümde değilse canlı kod gibi alıntının geçtiği bölüm yazılır.
        const duz = (m: string) => m.replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
        const yer = [s?.kaynak, kaynak, ...chunks].find((x) => x && duz(x.content).includes(duz(p.quote!))) ?? kaynak;
        goruldu.set(an, { kaynakDosya: dosya.split(/[\\/]/).pop(), paket: yol, dil: paket.kilavuz.dil, soru, metin: p.text, alinti: p.quote, baslik: yer.sectionTitle, sayfa: yer.pageStart, icerik: yer.content, tutuldu: !!s?.tutuldu && !d.red && !s.satir && !s.cumle && !s.baslik && dayanaksizSayilar(p.text, [s.kaynak ?? kaynak]).length === 0, giris: !!s?.giris, kez: 1 });
      }
    }
  }
}
const sonuc = [...goruldu.values()];
writeFileSync(cikti, sonuc.map((x) => JSON.stringify(x)).join("\n") + "\n");
console.log({ cumle: sayac, tekil: sonuc.length, reddedilen: sonuc.filter((x) => !x.tutuldu).length, kimliksiz, uymayanKayit: uymayan });
