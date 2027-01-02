// Derin değişmez taraması (A, 2026-12-12): depodaki her kılavuz paketinin her test sorusu, üç sayfa dilinde (tr/en/de),
// sağlayıcısız cevap motorundan geçer. Her cevapta: hata fırlatmaz, cevap boş değildir, risk ⇔ uyarı, uyarı cevabın başında,
// soruRiskli(soru) ise uyarı vardır, her kaynak gerçek bir parçaya ve onun sayfa/başlığına karşılık gelir.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { denetle } from "@/lib/manual/paket";
import type { Locale } from "@/lib/types";
import { answerQuestion } from "./answer";
import { soruRiskli } from "./risk";
import type { ChunkRecord, ChunkStore } from "./store";

const kok = join(process.cwd(), "musteriler");
const paketler: string[] = [];
if (existsSync(kok))
  for (const f of readdirSync(kok, { withFileTypes: true }).filter((d) => d.isDirectory()))
    for (const m of readdirSync(join(kok, f.name), { withFileTypes: true }).filter((d) => d.isDirectory())) {
      const isl = join(kok, f.name, m.name, "islenmis");
      if (existsSync(isl)) for (const x of readdirSync(isl).filter((x) => /^paket\.[a-z]{2}\.json$/.test(x))) paketler.push(join(isl, x));
    }

describe("derin değişmez taraması", () => {
  it("paket ve soru var", () => expect(paketler.length).toBeGreaterThan(0));

  for (const yol of paketler) {
    const d = denetle(JSON.parse(readFileSync(yol, "utf8")));
    if (!d.paket) continue;
    const paket = d.paket;
    const dil = paket.kilavuz.dil as Locale;
    const isl = join(yol, "..");
    const sorular: string[] = [];
    for (const tf of readdirSync(isl).filter((x) => x.startsWith("test-sorulari") && !/^test-sorulari-(?:son|kapali)\./.test(x) && x.endsWith(`.${dil}.json`))) {
      const j = JSON.parse(readFileSync(join(isl, tf), "utf8"));
      for (const s of Array.isArray(j) ? j : (j.sorular ?? [])) if (typeof s.soru === "string") sorular.push(s.soru);
    }
    if (sorular.length === 0) continue;

    it(`${paket.urun.slug}/${dil}: ${sorular.length} soru × 3 dil`, { timeout: 120_000 }, async () => {
      const chunks: ChunkRecord[] = paket.parcalar.map((c, i) => ({
        id: `c${i}`,
        pageStart: c.sayfaBaslangic,
        sectionTitle: c.baslik,
        partTag: c.parcaEtiketi,
        isRisk: c.risk,
        content: c.metin,
      }));
      const byId = new Map(chunks.map((c) => [c.id, c]));
      const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: dil, chunks }) };
      for (const q of sorular)
        for (const locale of ["tr", "en", "de"] as Locale[]) {
          const etiket = `[${locale}] ${q}`;
          const a = await answerQuestion({ productSlug: paket.urun.slug, locale, sessionId: "derin-degismez", question: q }, { store });
          if (!a) throw new Error(`cevap yok ${etiket}`);
          expect(a.answer.trim(), `boş cevap ${etiket}`).not.toBe("");
          expect(a.risk, `risk ⇔ uyarı ${etiket}`).toBe(Boolean(a.warning));
          if (a.warning) expect(a.answer.startsWith(a.warning), `uyarı başta değil ${etiket}`).toBe(true);
          if (soruRiskli(q)) expect(a.risk, `riskli soruda uyarı yok ${etiket}`).toBe(true);
          for (const s of a.sources) {
            const c = byId.get(s.chunkId);
            expect(c, `olmayan parça ${s.chunkId} ${etiket}`).toBeDefined();
            expect([c?.pageStart, c?.sectionTitle], `kaynak sayfa/başlık ${etiket}`).toEqual([s.pageStart, s.sectionTitle]);
          }
        }
    });
  }
});
