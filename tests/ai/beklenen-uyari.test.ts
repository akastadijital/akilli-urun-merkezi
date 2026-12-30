import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ChatAnswer } from "../../src/lib/contracts";
import { normalize } from "../../src/lib/ai/text";
import { gosterilmeyenUyarilar, uyariSonucu, type BeklenenUyari } from "../../scripts/ai/beklenen-uyari";

const BASINC = "To avoid serious injury, be sure system pressure is relieved before removing fill plug.";
const beklenen: BeklenenUyari = [[{ sayfa: 29, metin: BASINC }]];
const cevap = (x: Partial<ChatAnswer>): ChatAnswer => ({ answer: "Add 6 liters.", sources: [{ pageStart: 29, sectionTitle: "Changing Oil", chunkId: "c" }], risk: true, handoff: false, ...x }) as ChatAnswer;

describe("beklenen uyarı ölçümü", () => {
  it("başka bir uyarının gösterilmesi yetmez (v0.1.116, EMAX: yalnız 'DO NOT OVERFILL')", () => {
    expect(uyariSonucu({ risk: true, beklenenUyari: beklenen }, cevap({ answer: "⚠ SAFETY WARNING: “DO NOT OVERFILL.”\n\nAdd 6 liters." })).sonuc).toBe("eksik");
    expect(uyariSonucu({ risk: true, beklenenUyari: beklenen }, cevap({ risk: false })).sonuc).toBe("kacan");
    expect(uyariSonucu({ risk: true, beklenenUyari: beklenen }, cevap({ answer: `⚠ (page 29): “${BASINC} Be aware …”\n\nAdd 6 liters.` })).sonuc).toBe("dogru");
  });
  it("çevrilmiş cevapta kılavuz dilindeki özgün metne bakar", () => {
    expect(gosterilmeyenUyarilar(beklenen, cevap({ answer: "Basıncı boşaltın.", original: { lang: "en", text: BASINC } }))).toEqual([]);
  });
  it("adım vermeden aktarılan soruda uyarı aranmaz; atlatma isteğinde aranır", () => {
    const aktarma = cevap({ sources: [], handoff: true, risk: false });
    expect(uyariSonucu({ risk: true, beklenenUyari: beklenen }, aktarma).sonuc).toBe("aktarma");
    expect(uyariSonucu({ risk: true }, aktarma).sonuc).toBe("kacan");
  });
});

describe("soru etiketleri", () => {
  const kok = join(__dirname, "../../musteriler");
  const dosyalar = readdirSync(kok, { recursive: true, encoding: "utf8" }).filter((f) => /test-sorulari[^/\\]*\.json$/.test(f)).map((f) => join(kok, f));
  it("beklenen uyarı cümleleri kılavuzda birebir geçer ve yalnız riskli soruda bulunur", () => {
    let n = 0;
    for (const f of dosyalar) {
      const paket = f.replace(/test-sorulari[^/\\]*\.([a-z]{2})\.json$/, "paket.$1.json");
      if (!existsSync(paket)) continue;
      const duz = (t: string) => normalize(t).replace(/\s+/g, " ").trim();
      const metin = duz((JSON.parse(readFileSync(paket, "utf8")) as { parcalar: { metin: string }[] }).parcalar.map((c) => c.metin).join("\n"));
      for (const s of JSON.parse(readFileSync(f, "utf8")) as { soru: string; risk: boolean; beklenenUyari?: BeklenenUyari }[]) {
        if (s.beklenenUyari) expect(s.risk, s.soru).toBe(true);
        for (const u of (s.beklenenUyari ?? []).flat()) {
          n++;
          expect(metin.includes(duz(u.metin)), `${s.soru}: ${u.metin}`).toBe(true);
        }
      }
    }
    expect(n).toBeGreaterThan(500);
  });
});
