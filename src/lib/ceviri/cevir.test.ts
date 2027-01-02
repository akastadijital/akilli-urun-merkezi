import { describe, expect, it } from "vitest";
import type { LlmIstek, LlmProvider } from "@/lib/ai/provider";
import { ekUyarilar, uyariSatiriEkle } from "@/lib/manual/eksik-uyari";
import type { SayfaDili } from "@/lib/types";
import { cumleleri, kilavuzKusuru, metinleriCevir } from "./cevir";
import { duzeyKusuru, terimMetni, TERIMLER, UYARI_SOZCUKLERI, uyariDuzeyi } from "./terimler";

const DILLER: SayfaDili[] = ["tr", "en", "de", "fr", "it", "es", "ar"];

/** Sahte çevirmen: `cevir` satırı çevirir; `fark` denetçinin itirazıdır. */
function sahte(cevir: (s: string, tur: number) => string, fark: (kaynak: string, ceviri: string) => string | null = () => null) {
  const cagri: LlmIstek[] = [];
  const gorulen = new Map<string, number>();
  const provider: LlmProvider = {
    name: "sahte",
    async complete(i) {
      cagri.push(i);
      if (i.system.startsWith("You are the safety reviewer")) {
        const c = [...i.user.matchAll(/^\d+\. SOURCE: (.*)\n {3}TRANSLATION: (.*)$/gm)];
        return JSON.stringify({ items: c.map((m, n) => ({ n: n + 1, same: !fark(m[1], m[2]), difference: fark(m[1], m[2]) ?? "" })) });
      }
      const satirlar = [...i.user.split("\n\nA previous")[0].matchAll(/^\d+\. (.*)$/gm)].map((m) => m[1]);
      return JSON.stringify({
        items: satirlar.map((s, n) => {
          const tur = gorulen.get(s) ?? 0;
          gorulen.set(s, tur + 1);
          return { n: n + 1, text: cevir(s, tur) };
        }),
      });
    },
  };
  return { provider, cagri };
}

describe("kılavuz çevirisi", () => {
  it("satır yapısı korunur; boş satır, yalnız sayı satırı ve (part N) çevrilmez; aynı cümle bir kez gider", async () => {
    const { provider, cagri } = sahte((s) => `FR ${s}`);
    const r = await metinleriCevir(provider, ["Clean the belt.\n\n12 | 24\nClean the belt.", "Cleaning (part 2)"], "en", "fr");
    expect(r[0]).toEqual({ metin: "FR Clean the belt.\n\n12 | 24\nFR Clean the belt.", kusurlar: [] });
    expect(r[1].metin).toBe("FR Cleaning (part 2)");
    const giden = cagri.filter((c) => !c.system.startsWith("You are the safety")).flatMap((c) => c.user.match(/^\d+\. .*/gm) ?? []);
    expect(giden).toHaveLength(2);
  });

  it("eklenmiş uyarı satırı hedef dilde de eklenmiş uyarı olarak tanınır", async () => {
    const metin = uyariSatiriEkle("Remove the belt.", "Remove the belt.", "Turn off the power first.", "en");
    const { provider } = sahte((s) => (s.startsWith("Turn off") ? "Coupez d’abord l’alimentation." : "Retirez la courroie."));
    const [r] = await metinleriCevir(provider, [metin], "en", "fr");
    expect(r.metin).toBe("⚠ AVERTISSEMENT AJOUTÉ : Coupez d’abord l’alimentation.\nRetirez la courroie.");
    expect(ekUyarilar(r.metin)).toEqual(["Coupez d’abord l’alimentation."]);
  });

  it("sayı değişmişse bir kez yeniden istenir; yine bozuksa cümle nedeniyle birlikte kontrole düşer", async () => {
    const duzelen = sahte((_s, tur) => (tur === 0 ? "Réglez la pression à 60 bar." : "Réglez la pression à 6 bar."));
    expect(await metinleriCevir(duzelen.provider, ["Set the pressure to 6 bar."], "en", "fr")).toEqual([{ metin: "Réglez la pression à 6 bar.", kusurlar: [] }]);
    const bozuk = sahte(() => "Réglez la pression à 60 bar.");
    const [r] = await metinleriCevir(bozuk.provider, ["Set the pressure to 6 bar."], "en", "fr");
    expect(r.kusurlar).toEqual([{ kaynak: "Set the pressure to 6 bar.", ceviri: "Réglez la pression à 60 bar.", neden: expect.stringMatching(/numbers/) }]);
  });

  it("yasak düşerse ya da ikinci denetçi anlam farkı bulursa kontrole düşer", async () => {
    const yasak = sahte(() => "Ouvrez le capot pendant la marche.");
    expect((await metinleriCevir(yasak.provider, ["Do not open the cover while running."], "en", "fr"))[0].kusurlar[0].neden).toMatch(/prohibition/);
    const yon = sahte(() => "Graissez la vanne.", (_k, c) => (c.startsWith("Graissez") ? "open instead of close" : null));
    expect((await metinleriCevir(yon.provider, ["Close the valve."], "en", "fr"))[0].kusurlar[0].neden).toMatch(/meaning changed: open instead/);
  });

  it("boş dönen çeviride kaynak cümle yerinde kalır, eksik metin sessizce yayınlanmaz", async () => {
    const { provider } = sahte((s) => (s.startsWith("Stop") ? "" : `FR ${s}`));
    const [r] = await metinleriCevir(provider, ["Clean it.\nStop the machine."], "en", "fr");
    expect(r.metin).toBe("FR Clean it.\nStop the machine.");
    expect(r.kusurlar).toHaveLength(1);
  });

  it("uyarı düzeyi değişirse kontrole düşer (WARNING, ATTENTION olamaz)", async () => {
    const { provider } = sahte(() => "ATTENTION : surface chaude.");
    const [r] = await metinleriCevir(provider, ["WARNING: Hot surface."], "en", "fr");
    expect(r.kusurlar[0].neden).toMatch(/AVERTISSEMENT/);
  });

  it("LLM düşerse hata fırlar (yarım çeviri kaydedilmez)", async () => {
    const provider: LlmProvider = { name: "x", complete: async () => { throw new Error("503"); } };
    await expect(metinleriCevir(provider, ["Clean the belt."], "en", "fr")).rejects.toThrow("503");
  });

  it("uzun kılavuz çok gruba bölünür, sıra karışmaz", async () => {
    const metinler = Array.from({ length: 60 }, (_, i) => `Section text number ${i + 1} about the conveyor belt and its rollers.`);
    const { provider, cagri } = sahte((s) => `FR ${s}`);
    const r = await metinleriCevir(provider, metinler, "en", "fr");
    expect(r.map((x) => x.metin)).toEqual(metinler.map((m) => `FR ${m}`));
    expect(cagri.length).toBeGreaterThan(4);
  });
});

describe("cümle bölme", () => {
  it("kısa satır da bölünür, kısaltmada ve sayıda bölünmez, Arapça tanınır", () => {
    expect(cumleleri("Do not open the cover. Do not touch the blade.")).toEqual(["Do not open the cover.", "Do not touch the blade."]);
    expect(cumleleri("max. Druck 6 bar, siehe Abb. A und Nr. Zwei")).toHaveLength(1);
    expect(cumleleri("Set 1.5 bar on Rev. 2 valve")).toHaveLength(1);
    expect(cumleleri("لا تفتح الغطاء. لا تلمس الشفرة.")).toHaveLength(2);
    expect(cumleleri("Kapağı açmayın. İğneye dokunmayın.")).toHaveLength(2);
  });
  it("kısa satırdaki iki yasaktan biri düşerse kontrole düşer", () => {
    expect(kilavuzKusuru("Smoking is prohibited here.", "Vous pouvez fumer ici.", "en", "fr")).toMatch(/prohibition/);
    expect(kilavuzKusuru("Smoking is prohibited here.", "Il est interdit de fumer ici.", "en", "fr")).toBeNull();
  });
});

describe("uyarı sözcükleri ve terimler", () => {
  it("düzey satır başındaki işaretten okunur, düz cümleden okunmaz", () => {
    expect(uyariDuzeyi("⚠ WARNING: Hot surface.", "en")).toBe("uyari");
    expect(uyariDuzeyi("DANGER High voltage", "en")).toBe("tehlike");
    expect(uyariDuzeyi("Caution: sharp edges", "en")).toBe("dikkat");
    expect(uyariDuzeyi("Danger of crushing exists here.", "en")).toBeNull();
    expect(uyariDuzeyi("WARNINGS", "en")).toBeNull();
    expect(uyariDuzeyi("DİKKAT! Eldiven kullanın.", "tr")).toBe("dikkat");
    expect(uyariDuzeyi("UYARI: Sıcak yüzey.", "tr")).toBe("uyari");
  });
  it("her dilin karşılığı kabul edilir; başka düzeyinki reddedilir", () => {
    for (const dil of DILLER) {
      expect(duzeyKusuru("WARNING: Hot.", `${UYARI_SOZCUKLERI.uyari[dil][0]}: x`, "en", dil), dil).toBeNull();
      if (dil !== "en") expect(duzeyKusuru("WARNING: Hot.", `${UYARI_SOZCUKLERI.dikkat[dil][0]}: x`, "en", dil), dil).not.toBeNull();
    }
  });
  it("terimler yedi dilde dolu ve isteme girer", () => {
    for (const t of TERIMLER) for (const dil of DILLER) expect(t[dil].trim(), JSON.stringify(t)).not.toBe("");
    expect(terimMetni("tr", "ar")).toContain("Acil durdurma butonu = زر الإيقاف في حالات الطوارئ");
  });
});
