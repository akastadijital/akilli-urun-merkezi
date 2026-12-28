// Cevap denetçisi modeli yalnız geri alır (kararlar.md 2026-12-28): kuralların atacağı doğru cümle kalır; kesin kural ihlali modele
// hiç sorulmaz; model yoksa, hata verirse ya da gecikirse kurallar tek başına karar verir.
import { afterEach, describe, expect, it, vi } from "vitest";
import { answerQuestion, type DenetciCumlesi } from "./answer";
import { dayanakDenetle, type DenetciSorusu } from "./dayanak";
import type { ChunkRecord } from "./store";

const c: ChunkRecord = {
  id: "m1", pageStart: 9, sectionTitle: "Motor", partTag: null, isRisk: false,
  content:
    "The motor shaft turns clockwise. Do not attempt to clean the filter. The printout becomes blurry and pale. Compatible filaments: 1.75 mm only. Do not wash the housing with water. Pressing switch 4, turn ON the power switch. The guard covers the hopper and the motor. System pressure is relieved by the drain valve. DDL-8700A: hook gap adjustment. Pressure is set at the regulator. Tank test takes two minutes.\nNever do the following:\n• Reach into the hopper with your hands",
};
const denetle = (metin: string, alinti: string, denetci?: (x: DenetciSorusu) => boolean) =>
  dayanakDenetle([{ metin, alinti, id: "m1" }], [c], [], true, true, "en", "Can I set it to 8 bar?", true, denetci);

describe("denetçi geri alır", () => {
  const dogru = ["Faint, smudged letters are the usual sign of a worn ribbon.", "The printout becomes blurry and pale"] as const;
  it("kuralların atacağı cümle model onaylarsa kalır, onaylamazsa düşer", () => {
    expect(denetle(...dogru).red).toBe(true);
    expect(denetle(...dogru, () => false).red).toBe(true);
    const d = denetle(...dogru, () => true);
    expect(d).toMatchObject({ red: false, metin: dogru[0], atilan: [], dayanak: [c] });
    expect(d.parcalar[0].model).toBe(true);
  });
  it.each([
    ["başka sayı", "Only filaments of 2.85 mm fit this machine well.", "Compatible filaments: 1.75 mm only"],
    ["düşen yasak", "Wash the grinder housing outside with plenty of water.", "Do not wash the housing with water"],
    ["karşıt yön", "The motor shaft turns counterclockwise.", "The motor shaft turns clockwise"],
    ["basılı tutma", "Turn on the power switch, then press switch 4.", "Pressing switch 4, turn ON the power switch"],
    ["uydurma tehlikeli iş", "To clear the jam, remove the guard and pull the product out while the motor runs.", "The guard covers the hopper and the motor"],
    ["emir", "Set the hopper guard aside and start working.", "The guard covers the hopper and the motor"],
    ["liste girişindeki yasak", "The stuck product is taken out by hand from inside the hopper.", "Reach into the hopper with your hands"],
    ["eklenen olumsuzluk", "For this small job nobody has to worry, relief of pressure is not needed.", "System pressure is relieved by the drain valve"],
    ["başka model kodu", "On the DDL-8700H the distance is changed in this same way.", "DDL-8700A: hook gap adjustment"],
    ["sorudaki sayı", "Yes, 8 bar is a fine value for your machine.", "Pressure is set at the regulator"],
    ["yazıyla sayı", "The whole check of the vessel lasts ten minutes.", "Tank test takes two minutes"],
    ["izin kipi", "You can take the guard off and reach into the hopper while the motor is running.", "The guard covers the hopper and the motor"],
    ["uydurma kilit", "The guard stops the motor automatically when it is lifted.", "The guard covers the hopper and the motor"],
    ["büyük sayı sözü", "The tank test takes twenty minutes.", "Tank test takes two minutes"],
    ["gerek yok", "Relief of the system is optional here.", "System pressure is relieved by the drain valve"],
    ["kılavuzda olmayan alıntı", "Grease the shaft every month.", "Grease the shaft every month"],
  ])("kesin kural ihlali modele sorulmaz: %s", (_ad, metin, alinti) => {
    const model = vi.fn(() => true);
    // Kurallar tek başına tutuyorsa (sözcükleri aynı kısa cümle) model zaten sorulmaz.
    expect(denetle(metin, alinti, model)).toEqual(denetle(metin, alinti));
    expect(model).not.toHaveBeenCalled();
  });
});

describe("asistan denetçiyle", () => {
  afterEach(() => vi.useRealTimers());
  const iki = [
    { text: "The motor shaft turns clockwise.", quote: "The motor shaft turns clockwise", id: "m1" },
    { text: "Faint, smudged letters are the usual sign of a worn ribbon.", quote: "The printout becomes blurry and pale", id: "m1" },
  ];
  const provider = (parts: typeof iki) => ({ name: "sahte", complete: async () => JSON.stringify({ mode: "answer", kind: "text", parts, used: ["m1"], warnings: [] }) });
  const sor = (denetci?: (x: DenetciCumlesi[]) => Promise<number[] | null>, parts = iki.slice(1)) =>
    answerQuestion(
      { productSlug: "x", locale: "en", sessionId: "abcd1234-ef", question: "How does the printout look with a worn ribbon and which way does the motor shaft turn?" },
      { store: { load: async () => ({ productId: "p", chunks: [c], manualLocale: "en" }) }, provider: provider(parts), mod: "tam", denetci },
    );
  it("puan yeterliyse cümle cevapta kalır, yalnız atılacak cümle sorulur", async () => {
    const model = vi.fn(async (x: DenetciCumlesi[]) => x.map(() => 0.9));
    expect((await sor(model))?.answer).toContain("smudged letters");
    expect(model.mock.calls[0][0]).toEqual([{ metin: iki[1].text, alinti: iki[1].quote, baslik: c.sectionTitle, icerik: c.content }]);
  });
  it("kılavuzun kendi sözü yazılabiliyorsa o yeğlenir", async () => {
    const temizleme = { text: "No, do not clean it; get a new element instead.", quote: "Do not attempt to clean the filter", id: "m1" };
    const cevap = (await sor(async (x) => x.map(() => 0.9), [iki[0], temizleme]))?.answer;
    expect(cevap).toContain("Do not attempt to clean the filter.");
    expect(cevap).not.toContain("old filter element");
  });
  it.each<[string, (x: DenetciCumlesi[]) => Promise<number[] | null>]>([
    ["düşük puan", async (x) => x.map(() => 0.79)],
    ["model yok", async () => null],
    ["hata", async () => Promise.reject(new Error("model"))],
    ["eksik puan", async () => []],
  ])("%s: cevap modelsiz cevapla aynı", async (_ad, model) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sor(model)).toEqual(await sor());
  });
  it("yanıt vermeyen model beklenmez", async () => {
    vi.useFakeTimers();
    const cevap = sor(() => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(30_000);
    vi.useRealTimers();
    expect(await cevap).toEqual(await sor());
  });
});
