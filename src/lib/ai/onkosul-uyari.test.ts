// Önkoşul uyarısı ve uyarı ayıklama genişletmeleri (B, 2026-12-15). Canlı ölçüm t1a (usta2, 152 soru): 10 kaçan uyarının 6'sı
// kılavuzun kendi önkoşulunun cevaba taşınmamasıydı: başka bölümdeki "… before beginning adjustments" (3M s.28), aynı bölümde
// uyarı sayılmayan adım ("Turn off tractor engine and remove key", ABI), kendi satırındaki etiketin altındaki numaralı
// uyarılar (JUKI yağlama), "take extreme caution not to allow your fingers…" (JUKI kanca).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import {
  enerjiKesmeUyarisi,
  isTurleri,
  onkosulKapsami,
  onkosulNesnesi,
  onkosulUyarisi,
  uyariCumleleri,
} from "./kilavuz-uyarisi";
import type { LlmIstek, LlmProvider } from "./provider";
import { detectRisk, riskTurleri } from "./risk";
import type { ChunkRecord, ChunkStore } from "./store";

describe("uyarı ayıklama", () => {
  it("kendi satırındaki etiketin altındaki numaralı maddeler uyarıdır; biçim değişince kapsam biter", () => {
    const metin = [
      "8. LUBRICATION",
      "WARNING :",
      "1. Do not connect the power plug until the lubrication has been completed so as to prevent accidents.",
      "2. If oil is mistakenly swallowed, diarrhea or vomitting may occur.",
      "Fill the oil tank with JUKI MACHINE OIL #7.",
      "1) Remove the oil tank cover.",
    ].join("\n");
    const u = uyariCumleleri(metin);
    expect(u.some((x) => x.includes("Do not connect the power plug until the lubrication"))).toBe(true);
    expect(u.some((x) => x.includes("If oil is mistakenly swallowed"))).toBe(true);
    expect(u.some((x) => x.includes("Fill the oil tank"))).toBe(false);
    expect(u.some((x) => x.includes("Remove the oil tank cover"))).toBe(false);
  });

  it("iki nokta ya da tire olmadan satır sonundaki çıplak etiket kapsam açmaz (EMAX sorun giderme tablosu)", () => {
    const u = uyariCumleleri("Troubleshooting Chart WARNING\n1. Drain oil completely.\n2. Refill with new oil.");
    expect(u.some((x) => x.includes("Drain oil completely"))).toBe(false);
  });

  it("el/parmak teması önlemi uyarıdır (JUKI kanca)", () => {
    const u = uyariCumleleri(
      "* When carrying out the procedure described below in 2, remove the slide plate and take extreme caution not to allow your fingers to come in contact with the hook.",
    );
    expect(u).toHaveLength(1);
  });

  it("enerji kesme: önlem bağlamlı adım uyarıdır, işletme adımı değildir; olumsuzlanmış kesme önlem değildir", () => {
    for (const m of [
      "Turn off tractor engine and remove key",
      "Shut off compressor and allow it to cool before checking or adding lubricant.",
      "Be sure to turn the power OFF before connecting the connector.",
    ])
      expect(uyariCumleleri(m), m).toHaveLength(1);
    for (const m of ["When cut is complete, turn saw OFF.", "Turn OFF the power switch, and turn ON the power switch again."])
      expect(uyariCumleleri(m), m).toHaveLength(0);
    expect(enerjiKesmeUyarisi("Do not turn OFF the power on the way of initializing operation.")).toBe(false);
    expect(enerjiKesmeUyarisi("Turn off tractor engine and remove key")).toBe(true);
  });

  it("ani çalışma hareketli parça riskidir (tr/en/de)", () => {
    for (const m of [
      "so as to prevent accidents due to abrupt start of the sewing machine",
      "um Verletzungen durch plötzliches Anlaufen der Maschine zu vermeiden",
      "makine aniden çalışabilir",
    ]) {
      expect(detectRisk(m), m).toBe(true);
      expect(riskTurleri(m), m).toContain("hareketli");
    }
  });
});

describe("iş türü (cevabın yaptırdığı elle iş)", () => {
  it("ayar, yağlama, temizlik, değiştirme (tr/en/de)", () => {
    expect([...isTurleri(["Adjust the centering guides."])]).toEqual(["ayar"]);
    expect([...isTurleri(["Tahrik kayışları ortalanmamışsa merkezleme kılavuzlarını ayarlayın."])]).toEqual(["ayar"]);
    expect([...isTurleri(["Lösen Sie die Schraube."])]).toEqual(["ayar"]);
    expect([...isTurleri(["Kompresyon makaralarını yağlayın."])]).toEqual(["yaglama"]);
    expect([...isTurleri(["Clean the hook with a brush."])]).toEqual(["temizlik"]);
    expect([...isTurleri(["Replace the discs after 1/16 inch of wear."])]).toEqual(["degistirme"]);
  });

  it("menü/ekran işi ve sarf malzemesi işi elle makine işi değildir", () => {
    for (const t of [
      "Adjust the Live Z value in the menu while the first layer prints.",
      "Remove the filament and cut its tip.",
      "Insert the USB flash drive and select the file.",
      "Check box specifications.",
    ])
      expect(isTurleri([t]).size, t).toBe(0);
  });
});

describe("önkoşul kapsamı", () => {
  it("işe özgü, genel bakım ve önkoşul olmayan enerji cümleleri", () => {
    expect(onkosulKapsami("WARNING – Turn air supply and electrical power off and disconnect power cord from power supply before beginning adjustments.")).toEqual(new Set(["ayar"]));
    expect(onkosulKapsami("WARNING – Turn air supply and electrical power off and disconnect power cord from power supply before beginning maintenance.")).toBe("hepsi");
    expect(onkosulKapsami("Turn the power switch OFF before replacing the needle.")).toEqual(new Set(["degistirme"]));
    expect(onkosulKapsami("Do not turn OFF the power on the way of initializing operation.")).toBeNull();
    expect(onkosulKapsami("Turn off tractor engine and remove key")).toBeNull();
  });

  it("nesne yalnız fiil biçiminden sonra okunur; nesnesiz ya da genel nesneli kapsam türle eşleşir", () => {
    expect(onkosulNesnesi("Turn the power switch OFF before replacing the needle.")).toBe("needle");
    expect(onkosulNesnesi("Unplug the saw before changing the blades.")).toBe("blade");
    expect(onkosulNesnesi("Do not connect the power plug until the lubrication has been completed.")).toBeUndefined();
    expect(onkosulNesnesi("Disconnect the power cord before beginning adjustments.")).toBeUndefined();
    expect(onkosulNesnesi("Unplug the unit before cleaning the machine.")).toBeUndefined();
  });
});

const parca = (id: string, pageStart: number, sectionTitle: string, content: string): ChunkRecord => ({
  id,
  pageStart,
  sectionTitle,
  partTag: null,
  isRisk: false,
  content,
});
const BAKIM = parca("bakim", 24, "Maintenance", "Maintenance WARNING – Turn air supply and electrical power off and disconnect power cord from power supply before beginning maintenance.");
const AYAR = parca("ayar", 28, "Adjustments", "Adjustments WARNING – Turn air supply and electrical power off and disconnect power cord from power supply before beginning adjustments. Drive belt tension may be adjusted.");
const IGNE = parca("igne", 12, "Replacing the needle", "Turn the power switch OFF before replacing the needle. Loosen the needle clamp screw.");
const HATA = parca("hata", 50, "Error codes", "E-07 Motor overload: The fabric is caught in the hook. Remove the fabric and turn the power on again.");
const DEBRIYAJ = [
  parca("debriyaj1", 7, "Slip clutch (part 1)", "Slip clutch adjustment\n1. Turn off tractor engine and remove key\n2. Loosen the lock nuts."),
  parca("debriyaj2", 7, "Slip clutch (part 2)", "3. Tighten the spring nuts another half turn until the clutch stops slipping."),
];
const SORUN = [
  parca("sorun", 32, "Troubleshooting", "Squeaking noise: Dry compression rollers. Lubricate the compression rollers. Tape not centered: Adjust the centering guides."),
  parca("kablo", 53, "Troubleshooting (part 2)", "⚠ ADDED WARNING: Turn the printer off, unplug it and let the hotend and heatbed cool down before checking the wiring. Check that both belts are properly tightened."),
];

describe("onkosulUyarisi", () => {
  it("aynı bölümdeki enerji kesme adımı uyarıdır (ABI kayar debriyaj: 'Turn off tractor engine and remove key')", () => {
    const tum = [BAKIM, ...DEBRIYAJ];
    const u = onkosulUyarisi([DEBRIYAJ[1]], tum, ["Tighten the spring nuts another half turn."]);
    expect(u?.metin).toContain("Turn off tractor engine and remove key");
    expect(u?.sayfa).toBe(7);
  });

  it("kılavuz geneli: işe özgü kapsam genel bakımdan önce; tür uymazsa genel bakım (3M s.28 / s.24)", () => {
    const tum = [BAKIM, AYAR, ...SORUN];
    expect(onkosulUyarisi([SORUN[0]], tum, ["Adjust the centering guides."])?.sayfa).toBe(28);
    expect(onkosulUyarisi([SORUN[0]], tum, ["Lubricate the compression rollers."])?.sayfa).toBe(24);
  });

  it("işe özgü kapsamın nesnesi aynı talimatta olmalı: kumaşı çıkarmak iğne değiştirme önkoşulunu almaz", () => {
    const tum = [IGNE, HATA];
    expect(onkosulUyarisi([HATA], tum, ["Remove the fabric and turn the power on again."])).toBeUndefined();
    expect(onkosulUyarisi([HATA], tum, ["Replace the needle with a new one."])?.sayfa).toBe(12);
    // Nesne başka bir talimatta: "Replace the motor" + "Use a thicker needle" iğne değiştirme değildir.
    expect(onkosulUyarisi([HATA], tum, ["Replace the motor with a stronger motor.", "Use a thicker needle."])).toBeUndefined();
  });

  it("bölüm içinde başka nesneye bağlı önkoşul atlanır ('… before checking the wiring' kayış ayarına değil)", () => {
    const tum = [BAKIM, ...SORUN];
    expect(onkosulUyarisi([SORUN[1]], tum, ["Check that both belts are properly tightened."])?.sayfa).toBe(24);
    expect(onkosulUyarisi([SORUN[1]], tum, ["Replace the wiring harness."])?.sayfa).toBe(53);
  });

  it("veri kaybı notu önkoşul değildir; iş yoksa önkoşul yoktur", () => {
    const baslatma = parca("baslatma", 60, "Initialization", "Do not turn OFF the power on the way of initializing operation. Adjust the presser foot pressure.");
    expect(onkosulUyarisi([baslatma], [baslatma], ["Adjust the presser foot pressure."])).toBeUndefined();
    const tum = [BAKIM, AYAR, ...SORUN];
    expect(onkosulUyarisi([SORUN[0]], tum, ["Adjust the Live Z value in the menu.", "Remove the filament and cut its tip."])).toBeUndefined();
    expect(onkosulUyarisi([SORUN[0]], tum, [])).toBeUndefined();
  });
});

/** 3M-Matic 800r3 gerçek paketi: s.33 sorun giderme tablosu, s.28 ayar önkoşulu. */
function uc3m(): { store: ChunkStore; chunks: ChunkRecord[] } {
  const p = JSON.parse(readFileSync(join(process.cwd(), "musteriler/3m-matic/3m-800r3/islenmis/paket.en.json"), "utf8"));
  const chunks: ChunkRecord[] = p.parcalar.map(
    (c: { sayfaBaslangic: number; sayfaBitis?: number; baslik: string; risk: boolean; metin: string }, i: number) => ({
      id: `c${i}`,
      pageStart: c.sayfaBaslangic,
      ...(c.sayfaBitis && c.sayfaBitis > c.sayfaBaslangic ? { pageEnd: c.sayfaBitis } : {}),
      sectionTitle: c.baslik,
      partTag: null,
      isRisk: c.risk,
      content: c.metin,
    }),
  );
  return { store: { load: async () => ({ productId: null, manualLocale: "en", chunks }) }, chunks };
}

/** Sorgu yeniden yazmada s.33 bölümünü seçen, cevapta verilen adımı s.33'ten alıntılayan sahte LLM. */
function yazan(id: string, baslik: string, metin: string, alinti: string): LlmProvider {
  return {
    name: "sahte:onkosul",
    async complete(i: LlmIstek) {
      if (i.system.includes("search keywords")) return JSON.stringify({ titles: [baslik], keywords: ["force", "regulator"] });
      return JSON.stringify({
        mode: "answer",
        kind: "steps",
        parts: [{ text: metin, quote: alinti, id, check: 0 }],
        sourceIds: [id],
        warnings: [],
        question: "",
        options: [],
      });
    },
  };
}

describe("answerQuestion: önkoşul uyarısı (3M gerçek paket, t1a 'top head slams down on the boxes')", () => {
  const { store, chunks } = uc3m();
  const s33 = chunks.find((c) => c.pageStart === 33 && c.content.includes("decrease force against top of box"))!;

  it("ayar yaptıran cevap kılavuzun ayar önkoşuluyla (s.28) başlar", async () => {
    const olaylar: string[] = [];
    const a = await answerQuestion(
      { productSlug: "3m", locale: "en", sessionId: "onkosul-0001", question: "top head slams down on the boxes" },
      {
        store,
        provider: yazan(
          s33.id,
          s33.sectionTitle,
          "Adjust the upper drive assembly force adjust regulator to decrease the force against the top of the box.",
          "Adjust upper drive assembly force adjust regulator to decrease force against top of box",
        ),
        izle: (o) => olaylar.push(o),
      },
    );
    expect(a?.handoff).toBe(false);
    expect(a?.answer).toContain("decrease the force against the top of the box");
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("before beginning adjustments");
    expect(a?.answer.startsWith(a!.warning!)).toBe(true);
    expect(olaylar).toContain("onkosul_uyarisi");
  });

  it("elle iş yaptırmayan cevaba önkoşul eklenmez", async () => {
    const olaylar: string[] = [];
    const a = await answerQuestion(
      { productSlug: "3m", locale: "en", sessionId: "onkosul-0002", question: "what does it mean when the upper drive assembly does not move up" },
      {
        store,
        provider: yazan(s33.id, s33.sectionTitle, "Make sure the main pressure regulator reads zero.", "Make sure main pressure regulator reads zero"),
        izle: (o) => olaylar.push(o),
      },
    );
    expect(a?.handoff).toBe(false);
    expect(a?.answer).toContain("Make sure the main pressure regulator reads zero.");
    expect(olaylar).not.toContain("onkosul_uyarisi");
  });
});

describe("answerQuestion: el/parmak teması uyarısı (JUKI kanca yağı, t1a 'getting oil marks on the cloth')", () => {
  const kanca = parca(
    "kanca",
    13,
    "Adjusting the amount of oil in the hook",
    "Adjusting the amount of oil in the hook. * When carrying out the procedure described below, remove the slide plate and take extreme caution not to allow your fingers to come in contact with the hook. If there is too much oil in the hook, the sewing product may be stained with oil. Turn the oil amount adjust screw to adjust the amount of oil in the hook.",
  );
  const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: [kanca] }) };

  it("enerji kesme önkoşulu yokken aynı prosedürün el/parmak uyarısı gösterilir", async () => {
    const olaylar: string[] = [];
    const a = await answerQuestion(
      { productSlug: "juki", locale: "en", sessionId: "onkosul-0003", question: "getting oil marks on the cloth" },
      {
        store,
        provider: yazan(
          "kanca",
          kanca.sectionTitle,
          "Turn the oil amount adjust screw to adjust the amount of oil in the hook.",
          "Turn the oil amount adjust screw to adjust the amount of oil in the hook",
        ),
        izle: (o) => olaylar.push(o),
      },
    );
    expect(a?.handoff).toBe(false);
    expect(a?.answer).toContain("Turn the oil amount adjust screw");
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("fingers to come in contact with the hook");
    expect(olaylar).toContain("el_temas_uyarisi");
  });
});
