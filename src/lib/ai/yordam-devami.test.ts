import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { denetle } from "@/lib/manual/paket";
import { answerQuestion } from "./answer";
import type { ChunkRecord, ChunkStore } from "./store";
import { yordamParcalari } from "./yordam-devami";

const p = (id: string, sayfa: number, baslik: string, content: string): ChunkRecord => ({
  id,
  pageStart: sayfa,
  sectionTitle: baslik,
  partTag: null,
  isRisk: false,
  content,
});

const ids = (r: { parcalar: ChunkRecord[] }) => r.parcalar.map((x) => x.id);

describe("yordam parçaları", () => {
  const a = p("a", 25, "Maintenance", "Maintenance 1. Turn air off. 2. Push switch (A). 3. Remove the cover.");
  const b = p("b", 26, "Maintenance (Continued)", "Maintenance (Continued) Figure 4-3 4. Loosen nuts (H). 5. Remove the belt.");
  const c = p("c", 26, "6. To set tension, turn screws", "6. To set tension, turn screws (J). 7. Check the tension.");
  const d = p("d", 27, "Cleaning", "Cleaning Wipe the frame with a dry cloth.");

  it("adım numarası kesintisiz süren sonraki parçalar eklenir (işleme adımı başlık sanmış olsa da)", () => {
    expect(ids(yordamParcalari(a, [a, b, c, d]))).toEqual(["a", "b", "c"]);
  });

  it("ortadaki parçadan gelinse de yordam baştan gösterilir", () => {
    expect(ids(yordamParcalari(c, [a, b, c, d]))).toEqual(["a", "b", "c"]);
  });

  it("numaralı bölüm başlıkları (büyük harf ya da küçük harfli) yordam sayılmaz", () => {
    const x = p("x", 10, "15. THREAD TENSION", "15. THREAD TENSION Turn the nut to adjust the tension.");
    const y = p("y", 11, "16. PRESSER FOOT", "16. PRESSER FOOT Turn the screw to adjust the pressure.");
    expect(ids(yordamParcalari(x, [x, y]))).toEqual(["x"]);
    const z = p("z", 30, "25. Adjusting the knee lifter", "25. Adjusting the knee lifter 1. Loosen the screw. 2. Move the lever.");
    const w = p("w", 31, "26. Adjustment of the pedal", "26. Adjustment of the pedal 1. Loosen nut. 2. Turn the rod.");
    expect(ids(yordamParcalari(z, [z, w]))).toEqual(["z"]);
  });

  it("başka bölümde ortada geçen numara ya da çapraz atıf devam sayılmaz", () => {
    const x = p("x", 5, "Belt", "Belt 1. Open the cover. 2. Remove the belt.");
    const y = p("y", 6, "Lubrication", "Lubrication Oil the shaft every week. For belt wear see the table under item 3. Check the oil level daily.");
    expect(ids(yordamParcalari(x, [x, y]))).toEqual(["x"]);
  });

  it("numara kopuksa, sayfa atlıyorsa ya da önceki tek adımsa eklenmez", () => {
    const x = p("x", 5, "X", "X 1. Open the cover. 2. Remove the belt.");
    expect(ids(yordamParcalari(x, [x, p("b", 6, "X", "X 4. Fit the belt.")]))).toEqual(["x"]);
    expect(ids(yordamParcalari(x, [x, p("b", 8, "X", "X 3. Fit the belt.")]))).toEqual(["x"]);
    const tek = p("t", 5, "Y", "Y 1. Open the cover.");
    expect(ids(yordamParcalari(tek, [tek, p("b", 5, "Y", "Y 2. Close it.")]))).toEqual(["t"]);
  });

  it("sınıra takılan yordam kesik sayfasını bildirir", () => {
    const uzun = (id: string, sayfa: number, n: number) =>
      p(id, sayfa, "Z", `Z ${n}. ${"Turn the screw slowly. ".repeat(80)}${n + 1}. Check it.`);
    const zincir = [uzun("z1", 1, 1), uzun("z2", 2, 3), uzun("z3", 3, 5), uzun("z4", 4, 7)];
    const r = yordamParcalari(zincir[0], zincir);
    expect(r.parcalar.length).toBeLessThan(4);
    expect(r.kesik).toBe(zincir[r.parcalar.length].pageStart);
  });
});

describe("yedek alıntıda bölünmüş yordam (3M kayış değiştirme, gerçek paket)", () => {
  const d = denetle(JSON.parse(readFileSync(join(process.cwd(), "musteriler/3m-matic/3m-800r3/islenmis/paket.en.json"), "utf8")));
  const chunks: ChunkRecord[] = d.paket!.parcalar.map((c, i) => ({
    id: `c${i}`,
    pageStart: c.sayfaBaslangic,
    sectionTitle: c.baslik,
    partTag: c.parcaEtiketi,
    isRisk: c.risk,
    content: c.metin,
  }));
  const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };

  it("1–17. adımlar ve s.26'daki ağırlık uyarısı gösterilir, kaynak s.25–26", async () => {
    const a = await answerQuestion(
      { productSlug: "3m-800r3", locale: "en", sessionId: "yordam", question: "drive belts replacement: remove snap rings and lift the side drive assembly" },
      { store },
    );
    expect(a?.answer).toContain("1. Turn air and electrical supply on");
    expect(a?.answer).toContain("10. Loosen, but do not remove lock nuts");
    expect(a?.answer).toContain("14. To set drive belt tension");
    expect(a?.answer).toContain("20.4 kg [45 lbs]");
    expect(a?.answer).toContain("pages 25–26");
    expect(a?.sources.map((s) => s.pageStart)).toEqual(expect.arrayContaining([25, 26]));
    expect(a?.risk).toBe(true);
  });

  it("yordamın ortasından (kayış gerginliği, s.26) sorulsa da 1. adımdan ve s.25'teki enerji kesme uyarısıyla gösterilir", async () => {
    const a = await answerQuestion(
      { productSlug: "3m-800r3", locale: "en", sessionId: "yordam", question: "turn adjustment screws to set drive belt tension, force gauge midspan" },
      { store },
    );
    expect(a?.answer).toContain("14. To set drive belt tension");
    expect(a!.answer).toContain("1. Turn air and electrical supply on");
    expect(a!.answer).toContain("disconnect power cord");
    expect(a!.risk).toBe(true);
  });
});
