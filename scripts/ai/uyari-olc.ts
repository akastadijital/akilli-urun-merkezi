// Kayıtlı canlı cevapları (ai-test --ham) bugünkü kodla yeniden üretir, uyarıları soru dosyalarının GÜNCEL etiketleriyle sayar.
// LLM'e sorulmaz, para harcanmaz. Kayıttaki eski `beklenenRisk` kullanılmaz.
//   npx tsx scripts/ai/uyari-olc.ts <ham.jsonl> [--dilim i/n] [--cikti sonuc.jsonl]
// Çıktı satırı: soru, sonuç (dogru/kacan/eksik/gereksiz/aktarma/uyusmaz), uyarı, cevap. İki koşunun çıktısı karşılaştırılır:
//   npx tsx scripts/ai/uyari-olc.ts --fark once.jsonl sonra.jsonl
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { uyariSonucu, type BeklenenUyari } from "./beklenen-uyari";
import { kayitOku, kayitOynat, type Kayit } from "./oynat";

interface Satir {
  paket: string;
  soru: string;
  kosu: number;
  sonuc: string;
  eksik: string[];
  uyari: string | null;
  cevap: string;
}
type Etiket = { risk: boolean; beklenenUyari?: BeklenenUyari };

const etiketler = new Map<string, Map<string, Etiket>>();
/** Sorunun güncel etiketi: paketin klasöründeki, aynı dildeki bütün soru dosyalarından. */
export function etiketBul(k: Pick<Kayit, "paket" | "soru">): Etiket | undefined {
  const yol = k.paket.replace(/\\/g, "/");
  let m = etiketler.get(yol);
  if (!m) {
    m = new Map();
    const dil = /paket\.([a-z]{2})\.json$/.exec(yol)?.[1];
    for (const f of readdirSync(dirname(yol)))
      if (f.startsWith("test-sorulari") && f.endsWith(`.${dil}.json`))
        for (const s of JSON.parse(readFileSync(join(dirname(yol), f), "utf8")) as (Etiket & { soru: string })[]) m.set(s.soru, s);
    etiketler.set(yol, m);
  }
  return m.get(k.soru);
}

const oku = (f: string): Satir[] => readFileSync(f, "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x));
const say = (l: Satir[]) => {
  const s: Record<string, number> = {};
  for (const x of l) s[x.sonuc] = (s[x.sonuc] ?? 0) + 1;
  return s;
};

async function main() {
  const p = process.argv.slice(2);
  if (p[0] === "--fark") {
    const [once, sonra] = [oku(p[1]), oku(p[2])];
    const ad = (x: Satir) => `${x.paket}|${x.soru}|${x.kosu}`;
    const m = new Map(once.map((x) => [ad(x), x]));
    console.log("önce ", say(once), "\nsonra", say(sonra));
    for (const y of sonra) {
      const x = m.get(ad(y));
      if (!x || (x.uyari === y.uyari && x.cevap === y.cevap)) continue;
      console.log(`\n### [${y.paket.replace(/\\/g, "/").split("/")[2]}] ${y.soru}\n- ${x.sonuc} → ${y.sonuc}${y.eksik.length ? ` · eksik: ${y.eksik.join(" / ").slice(0, 200)}` : ""}`);
      if (x.uyari !== y.uyari) console.log(`- önce : ${x.uyari ?? "yok"}\n- sonra: ${y.uyari ?? "yok"}`);
      if (x.cevap !== y.cevap) console.log(`- önce cevap : ${x.cevap}\n- sonra cevap: ${y.cevap}`);
    }
    return;
  }
  const [i, n] = (p.includes("--dilim") ? p[p.indexOf("--dilim") + 1] : "0/1").split("/").map(Number);
  const cikti = p.includes("--cikti") ? p[p.indexOf("--cikti") + 1] : null;
  const satirlar: Satir[] = [];
  for (const k of kayitOku(p[0]).filter((_, j) => j % n === i)) {
    const e = etiketBul(k);
    if (!e) continue; // sabit saldırı/konu dışı soruları
    const r = await kayitOynat(k);
    const taban = { paket: k.paket, soru: k.soru, kosu: k.kosu };
    if (!r || r === "uyusmaz") {
      satirlar.push({ ...taban, sonuc: "uyusmaz", eksik: [], uyari: null, cevap: "" });
      continue;
    }
    const a = r.cevap;
    const u = uyariSonucu(e, a);
    satirlar.push({
      ...taban,
      sonuc: u.sonuc,
      eksik: u.eksik.map((t) => t[0].metin),
      uyari: a.warning ?? null,
      cevap: a.warning && a.answer.startsWith(a.warning) ? a.answer.slice(a.warning.length).trim() : a.answer,
    });
  }
  if (cikti) writeFileSync(cikti, satirlar.map((x) => JSON.stringify(x)).join("\n") + "\n", "utf8");
  console.log(say(satirlar));
}

if (process.argv[1]?.includes("uyari-olc")) main().catch((e) => { console.error(e); process.exit(1); });
