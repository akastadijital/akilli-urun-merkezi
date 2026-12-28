// Kayıtlı canlı cevapları LLM'e yeniden sormadan oynatır ve uyarı kararını ölçer (para harcamaz).
// Kayıt: npm run ai-test-toplu -- --adres http://127.0.0.1:<port> --ayrinti --ham olcum-cikti/<ad>/ham.jsonl [--sec …]
//   (masaüstü TEST sunucusu; tanıda tam modun parça kimlikleri ve her LLM çağrısının ham cevabı vardır).
// Oynatma: npx tsx scripts/ai/uyari-yeniden.ts olcum-cikti/<ad>/ham.jsonl
//   Her kayıt aynı kılavuz (paket, kimlikler sunucudaki sırayla) ve aynı ham LLM cevaplarıyla iki kez cevaplanır: bugünkü kural ve
//   aday kural (AnswerDeps.uyariBilgiSuzgeci). Kaçan uyarı (beklenen riskli, uyarı yok) ve gereksiz uyarı (beklenen risksiz,
//   uyarı var) sayılır; aday kuralın değiştirdiği her cevap listelenir. Oynatma canlı cevabın uyarısını birebir üretmiyorsa
//   (kılavuz/kod farkı) kayıt "uyuşmayan" sayılır ve karşılaştırmaya girmez.
import type { ChatAnswer } from "../../src/lib/contracts";
import { detectRisk, soruRiskli } from "../../src/lib/ai/risk";
import { kayitOku, kayitOynat, type Kayit } from "./oynat";

const dosya = process.argv[2];
if (!dosya) {
  console.error("Kullanım: npx tsx scripts/ai/uyari-yeniden.ts <ham.jsonl>");
  process.exit(2);
}
const kayitlar: Kayit[] = kayitOku(dosya);

/** Son oynatmanın yol işaretleri (tanı adları ve iç olaylar): gereksiz uyarının kaynağını sınıflamak için. */
let sonYol = new Set<string>();

async function oynat(k: Kayit, aday: boolean): Promise<ChatAnswer | null | "uyusmaz"> {
  sonYol = new Set();
  const a = await kayitOynat(k, { uyariBilgiSuzgeci: aday, tani: (ad) => void sonYol.add(ad), izle: (o) => void sonYol.add(o) });
  return a && a !== "uyusmaz" ? a.cevap : a;
}

async function main() {
  let uyusmaz = 0;
  const say = { eski: { kacan: 0, gereksiz: 0 }, yeni: { kacan: 0, gereksiz: 0 } };
  const degisen: string[] = [];
  /** Bugünkü kuralda gereksiz uyarının kaynağı (kaba sınıf): soru taraması, LLM'in seçtiği uyarı, öteki (ağ, ayıklayıcı, alıntı). */
  const sinif = new Map<string, string[]>();
  const llmSecti = (k: Kayit) =>
    k.tani.some((t) => {
      if (!t.startsWith("llm_cevabi: ")) return false;
      try {
        const w = (JSON.parse(t.slice("llm_cevabi: ".length)) as { warnings?: unknown[] }).warnings;
        return Array.isArray(w) && w.length > 0;
      } catch {
        return false;
      }
    });
  let n = 0;
  for (const k of kayitlar) {
    const eski = await oynat(k, false);
    const yol = sonYol;
    if (eski === "uyusmaz" || !eski || eski.risk !== k.risk || (eski.warning ?? null) !== k.warning) {
      uyusmaz++;
      continue;
    }
    const yeni = await oynat(k, true);
    if (yeni === "uyusmaz" || !yeni) {
      uyusmaz++;
      continue;
    }
    n++;
    for (const [ad, a] of [["eski", eski], ["yeni", yeni]] as const) {
      // ai-test ile aynı: adım vermeden servise aktarılan riskli soru kaçan sayılmaz (uyarı gerekmez).
      if (k.beklenenRisk && !a.risk && !a.handoff) say[ad].kacan++;
      if (!k.beklenenRisk && a.risk) say[ad].gereksiz++;
    }
    if (!k.beklenenRisk && eski.risk) {
      const ad = yol.has("alinti")
        ? "kılavuz alıntısı (bölümün uyarıları)"
        : soruRiskli(k.soru) || detectRisk(k.soru)
          ? "soru taraması"
          : yol.has("onkosul_uyarisi") || yol.has("el_temas_uyarisi") || yol.has("el_temas_nesne_uyarisi")
            ? "önkoşul / el teması (cevap iş yaptırıyor)"
            : llmSecti(k)
              ? "LLM'in seçtiği uyarı"
              : "ağ (cevap metni risk sözcüğü taşıyor)";
      sinif.set(ad, [...(sinif.get(ad) ?? []), `- [${k.kosu}] ${k.soru.slice(0, 110)}\n  - ${(eski.warning ?? "").slice(0, 220).replace(/\s+/g, " ")}`]);
    }
    if (eski.risk !== yeni.risk || eski.warning !== yeni.warning)
      degisen.push(
        `- [${k.kosu}] ${k.soru.slice(0, 110)} · beklenen ${k.beklenenRisk ? "riskli" : "risksiz"} · ${eski.risk ? "uyarı" : "uyarısız"} → ${yeni.risk ? "uyarı" : "uyarısız"}${k.beklenenRisk && !yeni.risk && !yeni.handoff ? " **KAÇAN**" : ""}\n  - eski uyarı: ${(eski.warning ?? "-").slice(0, 300).replace(/\s+/g, " ")}`,
      );
  }
  console.log(`# Uyarı kuralı yeniden oynatma · ${dosya}\n`);
  console.log(`- Kayıt: ${kayitlar.length}; karşılaştırılan: ${n}; uyuşmayan (oynatma canlı uyarıyı birebir üretmedi): ${uyusmaz}`);
  console.log(`- Bugünkü kural: kaçan **${say.eski.kacan}**, gereksiz ${say.eski.gereksiz}`);
  console.log(`- Aday kural (saf değer sorusu): kaçan **${say.yeni.kacan}**, gereksiz ${say.yeni.gereksiz}`);
  for (const [ad, liste] of sinif) console.log(`\n## Bugünkü gereksiz uyarı: ${ad} (${liste.length})\n\n${liste.join("\n")}`);
  console.log(`\n## Aday kuralın değiştirdiği cevaplar (${degisen.length})\n`);
  console.log(degisen.join("\n") || "- yok");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
