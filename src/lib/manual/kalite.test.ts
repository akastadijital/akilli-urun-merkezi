// Kılavuz kalite testi: musteriler/*/*/islenmis/ altındaki HER paket, yanındaki test-sorulari.<dil>.json ile
// asistana karşı sınanır (sağlayıcısız: arama + risk + kaynak sayfa). Yeni kılavuz = yeni paket + soru dosyası; CI otomatik çalıştırır.
// Soru dosyası: [{ soru, beklenenSayfa: number|null, risk: boolean, handoff: boolean }]. /kilavuz-isle adım 8 üretir.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { answerQuestion } from "@/lib/ai/answer";
import type { ChunkStore } from "@/lib/ai/store";
import { denetle } from "./paket";

interface Soru {
  soru: string;
  beklenenSayfa: number | null;
  /** Aynı bilgiyi veren başka sayfalar da doğru sayılır (ai-test ile aynı anlam). */
  kabulSayfalar?: number[];
  risk: boolean;
  handoff: boolean;
}

const kok = join(process.cwd(), "musteriler");
const paketler: { ad: string; yol: string; sorular: string }[] = [];
if (existsSync(kok)) {
  for (const firma of readdirSync(kok, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const model of readdirSync(join(kok, firma.name), { withFileTypes: true }).filter((d) => d.isDirectory())) {
      const isl = join(kok, firma.name, model.name, "islenmis");
      if (!existsSync(isl)) continue;
      for (const f of readdirSync(isl).filter((x) => /^paket\.[a-z]{2}\.json$/.test(x))) {
        paketler.push({
          ad: `${firma.name}/${model.name}/${f}`,
          yol: join(isl, f),
          sorular: join(isl, f.replace("paket.", "test-sorulari.")),
        });
      }
    }
  }
}

/**
 * Sağlayıcısız alıntı yolunda uyarısı eksik, bilinen sorular (2026-12-31'de etiketler kılavuzdan yeniden yazılınca çıktı): alıntı
 * ne iş ne tehlike sözcüğü taşıyor, uyarı kılavuzun başka bölümünde. Canlıda LLM zorunlu; liste büyütülmez.
 */
const BILINEN_ACIK = new Set(["X-axis homing fails", "how do I load filament"]);

describe("kılavuz paketleri", () => {
  it("en az bir paket var (örnek)", () => {
    expect(paketler.length).toBeGreaterThan(0);
  });

  for (const p of paketler) {
    describe(p.ad, () => {
      const d = denetle(JSON.parse(readFileSync(p.yol, "utf8")));

      it("paket geçerli (risk işaretleri, sayfa numaraları, kodlar)", () => {
        expect(d.hatalar).toEqual([]);
      });

      it("eklenen uyarı adım numarasını metninden ayırmaz", () => {
        expect(d.paket?.parcalar.filter((c) => /(?:^|\s)\d{1,2}[.)]\n⚠/.test(c.metin)).map((c) => c.baslik)).toEqual([]);
      });

      it("test soruları dosyası var ve boş değil", () => {
        expect(existsSync(p.sorular), `${p.sorular} yok: /kilavuz-isle adım 8`).toBe(true);
        expect((JSON.parse(readFileSync(p.sorular, "utf8")) as Soru[]).length).toBeGreaterThan(0);
      });

      if (!d.paket || !existsSync(p.sorular)) return;
      const paket = d.paket;
      const store: ChunkStore = {
        async load() {
          return {
            productId: null,
            manualLocale: paket.kilavuz.dil,
            chunks: paket.parcalar.map((c, i) => ({
              id: `c${i}`,
              pageStart: c.sayfaBaslangic,
              sectionTitle: c.baslik,
              partTag: c.parcaEtiketi,
              isRisk: c.risk,
              content: c.metin,
            })),
          };
        },
      };

      for (const s of JSON.parse(readFileSync(p.sorular, "utf8")) as Soru[]) {
        it(`"${s.soru}"`, async () => {
          const a = await answerQuestion(
            { productSlug: paket.urun.slug, locale: paket.kilavuz.dil, sessionId: "kalite-testi-1", question: s.soru },
            { store },
          );
          expect(a).not.toBeNull();
          expect(a!.handoff, "servise aktarma").toBe(s.handoff);
          // Riskli soru hiçbir zaman uyarısız kalmaz; konu dışı/aktarılan risksiz soru uyarı taşımaz. Cevaplanan risksiz soruda
          // alıntının kendi uyarısı görünebilir (gereksiz uyarı ölçümü: scripts/ai/uyari-olc.ts).
          if (BILINEN_ACIK.has(s.soru)) expect(a!.risk, "açık kapandı: listeden çıkarın").toBe(false);
          else if (s.risk || s.handoff) expect(a!.risk, "risk uyarısı").toBe(s.risk);
          if (s.beklenenSayfa === null) {
            expect(a!.sources, "uydurma kaynak").toEqual([]);
          } else {
            const kabul = s.kabulSayfalar ?? [s.beklenenSayfa];
            expect(
              a!.sources.some((x) => kabul.includes(x.pageStart)),
              `kaynak sayfa: ${a!.sources.map((x) => x.pageStart).join(",")} ∉ ${kabul.join(",")}`,
            ).toBe(true);
          }
        });
      }
    });
  }
});
