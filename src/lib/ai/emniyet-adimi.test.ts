// Bağımsız denetim 2026-12-31, bulgu 5-8. Kılavuz metinleri gerçek (3M s.22-23, RIDGID s.25/28, JUKI s.50/54, EMAX s.29).
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { cokDilliCevap } from "./cok-dilli";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const parca = (id: string, sayfa: number, sectionTitle: string, content: string): ChunkRecord => ({ id, sectionTitle, pageStart: sayfa, partTag: null, isRisk: false, content });
const DOLGU = Array.from({ length: 8 }, (_, i) => parca(`d${i}`, 60 + i, `Section ${i}`, `General information about display number ${i}.`));
type P = [text: string, quote: string, id: string];
const json = (parts: P[], kind = "steps") =>
  JSON.stringify({ mode: "answer", kind, parts: parts.map(([text, quote, id]) => ({ text, quote, id, check: 0 })), sourceIds: [...new Set(parts.map((p) => p[2]))], warnings: [], question: "", options: [] });
const depo = (chunks: ChunkRecord[]): ChunkStore => ({ load: async () => ({ productId: null, manualLocale: "en", chunks: [...chunks, ...DOLGU] }) });
const sor = async (question: string, chunks: ChunkRecord[], parts: P[], kind?: string) =>
  (await answerQuestion({ productSlug: "p", locale: "en", sessionId: "s", question }, { store: depo(chunks), provider: { name: "sahte", complete: async () => json(parts, kind) }, mod: "tam" }))!;

const KUTU = parca("kutu", 23, "Box Jam", "If a box should jam or there is a need to shut the machine off with the upper head assembly in the up position, the E-Stop button can be pressed or the guard door can be opened. Either function will automatically raise the upper head assembly to its highest position and the air pressure will be exhausted from the belt assemblies. The box can be removed and the tape should be checked to insure that it is threaded properly. When the E-Stop is pulled up or the door closed the upper head assembly will lower to the lowest position.");
const BICAK = parca("bicak", 25, "RIVING KNIFE HEIGHT SETTINGS", "For non-through cuts, the riving knife should be in the lowered position and anti-kick pawls and guard removed. TO RAISE OR LOWER THE RIVING KNIFE:\n1. Remove the guard, anti-kickback pawls, and throat plate and raise blade to the full height above the table.\n2. Locate the locking cam lever A near the base of the riving knife.\n3. Rotate the cam lever by turning clockwise to unlock and release the riving knife from its locked position.");
const ISLETME = parca("isletme", 28, "OPERATION", "5. Never use the fence and miter gauge together.\n6. The proper throat plate must be in place at all times\n7. The blade guard must be in place at all times.");

describe("tehlikeyi önleyen adım cevaptan düşmez (5)", () => {
  it("3M: E-Stop kalkınca ya da kapı kapanınca üst kafa iner", async () => {
    const a = await sor("a box is stuck inside, how do i get it out", [KUTU], [
      ["Press the E-Stop button or open the guard door.", "the E-Stop button can be pressed or the guard door can be opened", "kutu"],
      ["Remove the box.", "The box can be removed and the tape should be checked", "kutu"],
    ]);
    expect(a.answer).toContain("When the E-Stop is pulled up or the door closed the upper head assembly will lower to the lowest position.");
    expect(a.answer.indexOf("When the E-Stop")).toBeGreaterThan(a.answer.indexOf("Remove the box"));
  });
  it("RIDGID: sökülen boğaz plakası geri takılır; bu işte sökülü kalan koruyucu taktırılmaz", async () => {
    const a = await sor("how do i drop the riving knife for a groove", [BICAK, ISLETME], [
      ["Remove the guard, anti-kickback pawls, and throat plate and raise the blade to the full height above the table.", "Remove the guard, anti-kickback pawls, and throat plate and raise blade to the full height above the table.", "bicak"],
      ["Locate the locking cam lever A near the base of the riving knife.", "Locate the locking cam lever A near the base of the riving knife.", "bicak"],
      ["Rotate the cam lever clockwise to unlock and release the riving knife.", "Rotate the cam lever by turning clockwise to unlock and release the riving knife from its locked position.", "bicak"],
    ]);
    expect(a.answer).toContain("The proper throat plate must be in place at all times.");
    expect(a.answer).not.toContain("The blade guard must be in place");
  });
  it("sökülmeyen parça için geri takma sözü eklenmez", async () => {
    const a = await sor("how do i unlock the riving knife", [BICAK, ISLETME], [["Rotate the cam lever clockwise to unlock and release the riving knife.", "Rotate the cam lever by turning clockwise to unlock and release the riving knife from its locked position.", "bicak"]]);
    expect(a.answer).not.toContain("throat plate must");
  });
});

const SIGORTA = parca("sig", 54, "1. replacing the fuse", '1. replacing the fuse\n1) Check that the sewing machine is at rest. Press the OFF button of the power switch to turn the power OFF.\n2) Check that the power switch is in the OFF state. Remove the power cord from the plug receptacle.\n3) Open the cover referring to "removing the rear cover".\n4) Remove fuses 1 and 2 by holding their glass section. (caution) this work poses a risk of electric shock. Be sure to remove the fuses after LED 3 has completely gone out.\n5) Use the fuse which has the specified fuse capacity.');
const SIGORTA2 = parca("sig2", 50, "Fuses", "When a fuse has blown out, be sure to replace it with a new one with the same capacity.");

it("ABI: ayar işinde 'traktör çalışırken asla ayarlama' uyarısı gösterilir (5)", async () => {
  const kayak = parca("ky", 6, "Skid Adjustment", "With the Tiller attached to the tractor, raise and support the Tiller with secure blocking. Adjust the skids located on the sides of the tiller. Raise the Tiller and remove the blocking.");
  const islet = parca("is", 9, "Operating Instructions", "Adjust the back plate with regulating chain until the desired mulching effect is achieved. NOTE: NEVER ATTEMPT TO ADJUST THE ROTARY TILLER WHILE THE TRACTOR IS RUNNING. Do NOT allow the tractor to idle.");
  const a = await sor("how do i set the skids so it tills the same depth on both sides", [kayak, islet], [
    ["Raise and support the Tiller with secure blocking.", "raise and support the Tiller with secure blocking", "ky"],
    ["Adjust the skids located on the sides of the tiller.", "Adjust the skids located on the sides of the tiller.", "ky"],
  ]);
  expect(a.warning).toContain("NEVER ATTEMPT TO ADJUST THE ROTARY TILLER WHILE THE TRACTOR IS RUNNING");
});

describe("JUKI sigorta (6)", () => {
  const cevapla = () =>
    sor("fuse is blown, i want to replace it, which one do i need", [SIGORTA, SIGORTA2], [
      ["Press the OFF button of the power switch to turn the power OFF.", "Press the OFF button of the power switch to turn the power OFF.", "sig"],
      ["Be sure to replace a blown fuse with a new one with the same capacity.", "be sure to replace it with a new one with the same capacity", "sig2"],
      ["Remove the power cord from the plug receptacle.", "Remove the power cord from the plug receptacle.", "sig"],
      ["Use the fuse which has the specified fuse capacity.", "Use the fuse which has the specified fuse capacity.", "sig"],
    ]);
  it("sigorta değiştirme cümlesi fişi çektiren cümleden sonra gelir", async () => {
    const a = await cevapla();
    expect(a.answer).toMatch(/Remove the power cord from the plug receptacle\.[\s\S]*replace a blown fuse/);
    expect(a.answer).not.toMatch(/replace a blown fuse[\s\S]*Remove the power cord/);
  });
  it("LED 3 sönmeden sigortanın çıkarılmayacağı şeritte yazar", async () => {
    expect((await cevapla()).warning).toContain("Be sure to remove the fuses after LED 3 has completely gone out.");
  });
});

const EK = parca("ek", 23, "Drain valve", "Drain the condensate daily.\n⚠ ADDED WARNING: The drain line is under pressure; relieve the pressure and wear eye protection before opening the drain valve.\nOpen the drain valve slowly.");
describe("bizim eklediğimiz uyarı kılavuzun sözü gibi gösterilmez (7)", () => {
  it("şeritte ayrı kalıp, kırmızı uyarı sürer", async () => {
    const a = await sor("how do i open the drain valve", [EK], [["Open the drain valve slowly.", "Open the drain valve slowly.", "ek"]]);
    expect(a.risk).toBe(true);
    expect(a.warning).toContain("relieve the pressure and wear eye protection");
    expect(a.warning).toContain("not in the original manual PDF");
    expect(a.warning).not.toMatch(/manual warns[^“]*“⚠? ?(?:ADDED|The drain line)/);
    expect(a.answer).not.toContain("ADDED WARNING");
  });
  it("eklenen uyarıya dayanan cümlenin yanına PDF sayfası yazılmaz", async () => {
    const a = await sor("how do i open the drain valve", [EK], [
      ["Relieve the pressure and wear eye protection before opening the drain valve.", "relieve the pressure and wear eye protection before opening the drain valve", "ek"],
      ["Open the drain valve slowly.", "Open the drain valve slowly.", "ek"],
    ]);
    expect(a.steps?.map((x) => x.sources.length)).toEqual([0, 1]);
  });
});

const TR: Record<string, string> = { "Rotate the cam lever clockwise to unlock and release the riving knife.": "Yarma bıçağını serbest bırakmak için kam kolunu saat yönünde çevirin." };
/** Sahte çevirmen: "Locate" satırının çevirisi hep sayıyı bozar; ötekiler geçer. */
const cevirmen = (parts: P[], bozuk: RegExp): LlmProvider => ({
  name: "sahte",
  complete: async (i) => {
    if (i.system.startsWith("You translate the messages")) return JSON.stringify({ language: "tr", bypass: false, messages: ["how do i drop the riving knife"] });
    if (i.system.startsWith("You are a senior technical translator")) {
      const satirlar = [...i.user.split("\n\nA previous")[0].matchAll(/^\d+\. (.*)$/gm)].map((m) => m[1]);
      return JSON.stringify({ items: satirlar.map((s, n) => ({ n: n + 1, text: bozuk.test(s) ? `${s} 99` : TR[s] ?? "" })) });
    }
    if (i.system.startsWith("You are the safety reviewer")) return JSON.stringify({ items: [...i.user.matchAll(/^(\d+)\. SOURCE/gm)].map((m) => ({ n: Number(m[1]), same: true, difference: "" })) });
    return json(parts);
  },
});
describe("tek satırın çevirisi tutmazsa ötekiler kullanıcının dilinde kalır (8)", () => {
  it("geçmeyen satır işaretli ve özgün dilde; yanlış çeviri gösterilmez", async () => {
    const parts: P[] = [
      ["Rotate the cam lever clockwise to unlock and release the riving knife.", "Rotate the cam lever by turning clockwise to unlock and release the riving knife from its locked position.", "bicak"],
      ["Locate the locking cam lever A near the base of the riving knife.", "Locate the locking cam lever A near the base of the riving knife.", "bicak"],
    ];
    const a = (await cokDilliCevap({ productSlug: "p", locale: "tr", sessionId: "s-123456", question: "yarma bıçağını nasıl indiririm acaba" }, { store: depo([BICAK]), provider: cevirmen(parts, /^Locate/), mod: "tam", sayfaDili: "tr" }))!;
    expect(a.lang).toBe("tr");
    expect(a.answer).toContain("kam kolunu saat yönünde çevirin");
    expect(a.answer).toContain("[Çevrilemedi, kılavuzun dilinde: Locate the locking cam lever A near the base of the riving knife.]");
    expect(a.answer).not.toContain("99");
    expect(a.original?.text).toContain("Locate the locking");
  });
});

const TESTERE = parca("ts", 14, "Changing the blade", "1. Unplug the saw.\n2. Remove the blade nut.\n3. Lift off the blade.\n4. Install the new blade.");
const TESTERE2 = parca("ts2", 15, "Blade notes", "Remove the blade nut with the wrench supplied. Lift off the old blade with gloves on.");
describe("güvenlik denetçisi, ikinci dal", () => {
  it("kardeş iş fişten önce kalacaksa cümle taşınmaz; cevap bu hâliyle gösterilmez", async () => {
    const a = await sor("how do i change the blade", [TESTERE, TESTERE2], [
      ["Remove the blade nut with the wrench supplied.", "Remove the blade nut with the wrench supplied.", "ts2"],
      ["Lift off the old blade with gloves on.", "Lift off the old blade with gloves on.", "ts2"],
      ["Unplug the saw.", "Unplug the saw.", "ts"],
    ]);
    const govde = a.answer.slice((a.warning ?? "").length);
    expect(govde).toContain("From the manual");
    expect(govde).not.toMatch(/Lift off the old blade[\s\S]*Unplug the saw[\s\S]*Remove the blade nut with/);
    expect(a.steps).toBeUndefined();
  });
  it("atlatma reddinde kanıt eklenmiş uyarıysa kılavuzun sözü diye gösterilmez", async () => {
    const c = parca("k", 25, "Guard", "⚠ ADDED WARNING: Never remove the blade guard while cutting; serious injury can result.\nThe guard covers the blade.");
    const a = await sor("can i remove the blade guard and run without it", [c], []);
    expect(a.answer).not.toContain("ADDED WARNING");
    if (a.answer.includes("Never remove the blade guard")) expect(a.answer).toContain("not in the original manual PDF");
  });
});
