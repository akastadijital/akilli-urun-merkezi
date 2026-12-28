import { afterEach, describe, expect, it, vi } from "vitest";
import { answerQuestion, type GolgeCumlesi } from "@/lib/ai/answer";
import type { ChunkRecord } from "@/lib/ai/store";
import { golgeDenetci } from "./golge";
import { denetciPuani, denetciVar, girdi } from "./model";
import { PENCERE, pencere } from "./pencere";

const dolgu = (n: number) => Array.from({ length: n }, (_, i) => `Filler sentence number ${i} about the frame.`).join(" ");
const x = { metin: "Turn it off.", alinti: "Turn the machine off", baslik: "Stop", icerik: "Turn the machine off.", tutuldu: false };

describe("pencere", () => {
  it("kısa bölüm tamamen, boşlukları sadeleşmiş gider", () => {
    expect(pencere("Turn  the\nmachine off.", "Turn the")).toBe("Turn the machine off.");
  });
  it("uzun bölümde alıntının çevresi seçilir; satır sonu ve büyük harf farkı yeri bozmaz", () => {
    const p = pencere(`${dolgu(80)} Tighten the\nleft bolt to 12 Nm. ${dolgu(80)}`, "TIGHTEN THE LEFT BOLT to 12 Nm");
    expect(p).toHaveLength(PENCERE);
    expect(p).toContain("Tighten the left bolt to 12 Nm.");
  });
  it("birebir geçmeyen alıntı en uzun ortak parçadan bulunur; hiç geçmeyen baştan başlar", () => {
    const c = `${dolgu(80)} Drain the oil tank slowly. ${dolgu(80)}`;
    expect(pencere(c, "x9 Drain the oil tank z7")).toContain("Drain the oil tank slowly.");
    expect(pencere(c, "???")).toBe(c.slice(0, PENCERE));
  });
});

describe("girdi", () => {
  const kodla = (s: string) => Array.from(s, (h) => h.charCodeAt(0));
  it("bölüm ve cümle ayraçlarla birleşir", () => {
    expect(girdi(kodla, { ...x, metin: "ab", baslik: "c", icerik: "d" })).toEqual([1, 99, 10, 100, 2, 97, 98, 2]);
  });
  it("sığmazsa bölüm kısalır, cümle kalır", () => {
    const g = girdi(kodla, { ...x, metin: "z".repeat(100), icerik: "a".repeat(3000) });
    expect(g).toHaveLength(1024);
    expect(g.filter((n) => n === 122)).toHaveLength(100);
  });
});

describe("gölge", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("puanı ve bugünkü kararı tanıya yazar, yinelenen cümlenin son kararını alır", async () => {
    const tani = vi.fn();
    await golgeDenetci([x, { ...x, tutuldu: true }], tani, async (c) => c.map(() => 0.98765));
    expect(tani).toHaveBeenCalledExactlyOnceWith("denetci", JSON.stringify([{ puan: 0.988, tutuldu: true, metin: x.metin }]));
  });
  it("model yoksa ya da hata verirse sessizce geçer", async () => {
    vi.stubEnv("DENETCI_MODEL_YOLU", "yok-boyle-bir-klasor");
    expect(denetciVar()).toBe(false);
    expect(await denetciPuani([x])).toBeNull();
    const tani = vi.fn();
    const hata = vi.spyOn(console, "error").mockImplementation(() => {});
    await golgeDenetci([x], tani);
    await golgeDenetci([x], tani, async () => { throw new Error("düştü"); });
    expect(tani).not.toHaveBeenCalled();
    expect(hata).toHaveBeenCalledOnce();
    hata.mockRestore();
  });
});

describe("asistan gölgede", () => {
  const chunks: ChunkRecord[] = [
    { id: "c1", pageStart: 5, sectionTitle: "Cleaning", partTag: null, isRisk: false, content: "Wipe the outer panels with a damp cloth every week. Dry the panels with a soft towel afterwards." },
  ];
  const provider = {
    name: "sahte",
    complete: async () =>
      JSON.stringify({
        mode: "answer",
        kind: "text",
        parts: [
          { text: "Wipe the outer panels with a damp cloth every week.", quote: "Wipe the outer panels with a damp cloth every week", id: "c1" },
          { text: "Polish the chrome handles with silver paste.", quote: "Dry the panels with a soft towel afterwards", id: "c1" },
        ],
        used: ["c1"],
        warnings: [],
      }),
  };
  const sor = (golge?: (x: GolgeCumlesi) => void) =>
    answerQuestion(
      { productSlug: "x", locale: "en", sessionId: "abcd1234-ef", question: "How do I clean the outer panels?" },
      { store: { load: async () => ({ productId: "p", chunks, manualLocale: "en" }) }, provider, mod: "tam", ...(golge ? { golge } : {}) },
    );
  it("cümle kararlarını bölümüyle verir, cevap birebir aynı kalır", async () => {
    const gelen: GolgeCumlesi[] = [];
    const golgeli = await sor((g) => gelen.push(g));
    expect(golgeli).toEqual(await sor());
    expect(gelen.find((g) => g.metin.startsWith("Wipe"))).toMatchObject({ tutuldu: true, baslik: "Cleaning", icerik: chunks[0].content });
    expect(gelen.find((g) => g.metin.startsWith("Polish"))).toMatchObject({ tutuldu: false, baslik: "Cleaning" });
  });
  it("denetçi verilmezse geri alma çalışmaz", async () => {
    expect((await sor())?.answer).not.toContain("Polish");
  });
});
