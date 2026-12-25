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
  isEmriBasta,
  isTurleri,
  onkosulKapsami,
  onkosulKarsilaniyor,
  onkosulOgeleri,
  onkosulUyarisi,
  uyariCumleleri, beklemeliOnkosul,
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
      "Adjust the value shown on the screen.",
      "Ekrandaki değeri ayarlayın.",
    ])
      expect(isTurleri([t]).size, t).toBe(0);
  });

  it("ekran/gösterge yalnız gösterge bağlamında yazılım işidir: elek, filtre, panel elle iştir (güvenlik incelemesi 2026-12-15, madde 6)", () => {
    expect([...isTurleri(["Clean the intake screen."])]).toEqual(["temizlik"]);
    expect([...isTurleri(["Remove the screen filter and wash it."])].sort()).toEqual(["degistirme", "temizlik"]);
    expect([...isTurleri(["Replace the display panel."])]).toEqual(["degistirme"]);
    expect([...isTurleri(["Kapağı çıkarın."])]).toEqual(["degistirme"]);
  });
});

describe("kılavuz alıntısında iş emri (İngilizce)", () => {
  it("iş fiili yan cümle başında emir olmalı; amaç yan cümlesi ve sıfat iş değildir", () => {
    expect(isEmriBasta("5. Adjust the blade height by turning the bevel/height handwheel.", "en")).toBe(true);
    expect(isEmriBasta("If the throat plate sits above the table, adjust its height with the four leveling screws.", "en")).toBe(true);
    expect(isEmriBasta("Loosen nut 2 and then tighten the regulator.", "en")).toBe(true);
    expect(isEmriBasta("Use the IPA-infused cleaning wipe that came with your printer to clean it before you start.", "en")).toBe(false);
    expect(isEmriBasta("Make sure the steel sheet is clean and there's no grease on it.", "en")).toBe(false);
    expect(isEmriBasta("Kompresyon makaralarını yağlayın.", "tr")).toBe(true);
  });

  it("emrin önündeki 'Always', 'Never', 'Be sure to', 'You must', 'Remember to', 'Every 50 hours' emir başıdır (madde 4)", () => {
    for (const t of [
      "Always lubricate the pivot points with light oil.",
      "Be sure to clean the intake screen daily.",
      "You must grease the fitting every 50 hours.",
      "Every 50 hours grease the fitting.",
      "Remember to adjust the belt tension monthly.",
      "Never adjust the tiller while the tractor is running.",
    ])
      expect(isEmriBasta(t, "en"), t).toBe(true);
    expect(isEmriBasta("The cleaning wipe is used to clean the sheet.", "en")).toBe(false);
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

  it("kapsam öğeleri: tür ve nesne aynı yan cümleden; fiil nesneyi doğrudan, ad biçimi edatla alır; bağlı fiil nesnesiz kalır", () => {
    expect(onkosulOgeleri("Turn the power switch OFF before replacing the needle.")).toEqual([{ tur: "degistirme", nesneler: ["needle"] }]);
    expect(onkosulOgeleri("Unplug the saw before changing the blades.")).toEqual([{ tur: "degistirme", nesneler: ["blade"] }]);
    expect(
      onkosulOgeleri("⚠ ADDED WARNING: Turn the saw off and unplug it before removing or adjusting the blade guard, pawls or riving knife; reinstall them before cutting."),
    ).toEqual([
      // "removing or adjusting the …": bağlı fiil sonrakinin nesnesini paylaşmaz, şüphede uyar (güvenlik incelemesi 2026-12-15, madde 7).
      { tur: "degistirme" },
      { tur: "ayar", nesneler: ["guard", "pawl", "knife"] },
    ]);
    expect(onkosulOgeleri("Disconnect power before cleaning, lubricating or adjusting the blade guard.")).toEqual([
      { tur: "temizlik" },
      { tur: "yaglama" },
      { tur: "ayar", nesneler: ["guard"] },
    ]);
    expect(onkosulOgeleri("Turn the power off before adjusting the belt tension to prevent injury.")).toEqual([{ tur: "ayar", nesneler: ["tension"] }]);
    // RIDGID s.7: ayar yalnız rıza bıçağı/koruyucuya; bıçak değiştirme ayrı öğe.
    expect(
      onkosulOgeleri(
        "Turn off the table saw and disconnect the power cord when removing the table insert, changing the saw blade or making adjustments to the riving knife, anti-kickback device or saw blade guard, and when the machine is left unattended.",
      ),
    ).toEqual([
      { tur: "degistirme", nesneler: ["insert"] },
      { tur: "degistirme", nesneler: ["blade"] },
      { tur: "ayar", nesneler: ["knife", "guard"] },
    ]);
    // RIDGID s.5: "storing power tools" yeni fiil, nesne değil; "accessories" genel.
    expect(onkosulOgeleri("Disconnect the plug from the power source before making any adjustments, changing accessories, or storing power tools.")).toEqual([
      { tur: "ayar" },
      { tur: "degistirme" },
    ]);
    expect(onkosulOgeleri("Do not connect the power plug until the lubrication has been completed.")).toEqual([{ tur: "yaglama" }]);
    expect(onkosulOgeleri("Disconnect the power cord before beginning adjustments.")).toEqual([{ tur: "ayar" }]);
    expect(onkosulOgeleri("Unplug the unit before cleaning the machine.")).toEqual([{ tur: "temizlik" }]);
    expect(onkosulOgeleri("WARNING – Turn air supply and electrical power off and disconnect power cord from power supply before beginning maintenance.")).toBe("hepsi");
    expect(onkosulOgeleri("Turn off tractor engine and remove key")).toBeNull();
    // Türkçe/Almanca: yalnız tür.
    expect(onkosulOgeleri("Ayar yapmadan önce makineyi kapatın ve fişini çekin.")).toEqual([{ tur: "ayar" }]);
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

  it("işe özgü önkoşulun baş adı talimatta yoksa genel bakım önkoşulu seçilir (RIDGID bıçak yüksekliği)", () => {
    const koruyucu = parca(
      "koruyucu",
      25,
      "Blade guard",
      "⚠ ADDED WARNING: Turn the saw off and unplug it before removing or adjusting the blade guard, pawls or riving knife; reinstall them before cutting.",
    );
    const bakim = parca(
      "bakim2",
      36,
      "Maintenance",
      "MAINTENANCE To reduce the risk of injury, turn unit off and disconnect it from power source before cleaning or servicing, before installing and removing accessories, before adjusting and when not in use.",
    );
    const yukseklik = parca("yukseklik", 23, "Adjusting the blade height", "Adjust the blade height by turning the bevel/height handwheel.");
    const tum = [yukseklik, koruyucu, bakim];
    expect(onkosulUyarisi([yukseklik], tum, ["Adjust the blade height by turning the bevel/height handwheel."])?.sayfa).toBe(36);
    expect(onkosulUyarisi([yukseklik], tum, ["Adjust the riving knife so it is aligned with the blade."])?.sayfa).toBe(25);
  });

  it("gerçek RIDGID paketi: bıçak yüksekliği ayarı s.7'deki rıza bıçağı/koruyucu ayarı uyarısını değil, s.5'teki 'before making any adjustments' uyarısını alır", () => {
    const { chunks } = paket("ridgid/ridgid-r4540");
    const s23 = chunks.filter((c) => c.pageStart === 23 && /BLADE HEIGHT/i.test(c.content));
    expect(s23.length).toBeGreaterThan(0);
    const yukseklik = onkosulUyarisi(s23, chunks, ["5. Adjust the blade height by turning the bevel/height handwheel."]);
    expect(yukseklik?.sayfa).toBe(5);
    expect(yukseklik?.metin).toContain("before making any adjustments");
    const rizaBicagi = onkosulUyarisi(s23, chunks, ["Adjust the riving knife so it is aligned with the blade."]);
    expect(rizaBicagi?.metin).toMatch(/riving knife/);
  });

  it("bölüm içinde başka nesneye bağlı önkoşul atlanır ('… before checking the wiring' kayış ayarına değil)", () => {
    const tum = [BAKIM, ...SORUN];
    expect(onkosulUyarisi([SORUN[1]], tum, ["Check that both belts are properly tightened."])?.sayfa).toBe(24);
    expect(onkosulUyarisi([SORUN[1]], tum, ["Replace the wiring harness."])?.sayfa).toBe(53);
  });

  it("farklı dilde talimat: nesne kılavuz dilindeki alıntısında aranır; alıntı yoksa nesne şartı aranmaz (madde 2)", () => {
    const tum = [IGNE, HATA];
    // TR talimatta "needle" geçmez: alıntı verilmezse işe özgü önkoşul bulunamıyordu.
    expect(onkosulUyarisi([HATA], tum, ["İğneyi yenisiyle değiştirin."])).toBeUndefined();
    expect(onkosulUyarisi([HATA], tum, ["İğneyi yenisiyle değiştirin."], { metinler: ["Replace the needle with a new one"] })?.sayfa).toBe(12);
    expect(onkosulUyarisi([HATA], tum, ["Nadel durch eine neue ersetzen."], { joker: [true] })?.sayfa).toBe(12);
    // Alıntı başka nesne söylüyorsa yine eşleşmez.
    expect(onkosulUyarisi([HATA], tum, ["Kumaşı çıkarın."], { metinler: ["Remove the fabric"] })).toBeUndefined();
  });

  it("gösterilen enerji kesme uyarısı önkoşulu yalnız bu işi kapsıyorsa karşılar; veri kaybı notu karşılamaz (madde 3)", () => {
    expect(onkosulKarsilaniyor("Turn off the printer before replacing the nozzle.", ["Adjust the belt tension."])).toBe(false);
    expect(onkosulKarsilaniyor("Turn off the printer before replacing the nozzle.", ["Replace the nozzle."])).toBe(true);
    expect(onkosulKarsilaniyor("Turn the power switch off.", ["Adjust the belt tension."])).toBe(true);
    expect(onkosulKarsilaniyor("Turn air supply and electrical power off before beginning maintenance.", ["Adjust the belt tension."])).toBe(true);
    expect(onkosulKarsilaniyor("If the power is turned off while the needle moves, the setting data will be lost.", ["Adjust the needle bar."])).toBe(false);
    expect(onkosulKarsilaniyor("The hook area may be hot after operation.", ["Clean the hook."])).toBe(false);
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
  return paket("3m-matic/3m-800r3");
}
function paket(yol: string): { store: ChunkStore; chunks: ChunkRecord[] } {
  const p = JSON.parse(readFileSync(join(process.cwd(), `musteriler/${yol}/islenmis/paket.en.json`), "utf8"));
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

/** Sorgu yeniden yazmada verilen bölümü seçen; cevapta TR/EN metin + kılavuz alıntısı ve istemdeki uyarı numaralarını veren sahte LLM. */
function uyarili(baslik: string, parcalar: { text: string; quote: string; id: string }[], uyariMetinleri: string[] = []): LlmProvider {
  return {
    name: "sahte:onkosul2",
    async complete(i: LlmIstek) {
      if (i.system.includes("search keywords")) return JSON.stringify({ titles: [baslik], keywords: ["hook", "needle", "clean"] });
      const numaralar = uyariMetinleri
        .map((m) => new RegExp(`\\[(U\\d+) \\| page \\d+(?:-\\d+)?\\] [^\\n]*${m}`).exec(i.user)?.[1])
        .filter((x): x is string => !!x);
      return JSON.stringify({
        mode: "answer",
        kind: "steps",
        parts: parcalar.map((p) => ({ ...p, check: 0 })),
        sourceIds: [...new Set(parcalar.map((p) => p.id))],
        warnings: numaralar,
        question: "",
        options: [],
      });
    },
  };
}

describe("answerQuestion: önkoşul bastırma, şerit tavanı ve farklı dil (güvenlik incelemesi 2026-12-15, madde 2-3)", () => {
  const kanca = parca(
    "kanca2",
    10,
    "Hook maintenance",
    [
      "WARNING: The hook area may be hot after operation; do not touch it with bare hands.",
      "CAUTION: Keep fingers away from the moving hook to avoid injury.",
      "WARNING: Turn off the machine before replacing the needle.",
      "Clean the hook with a brush.",
    ].join("\n"),
  );
  const bakim = parca("bakim3", 4, "Maintenance safety", "WARNING: Unplug the machine before cleaning.");
  const igne = parca("igne2", 12, "Replacing the needle", "WARNING: Turn the power switch OFF before replacing the needle.\nLoosen the needle clamp screw.");
  const kirik = parca(
    "kirik",
    50,
    "Troubleshooting",
    "Needle breaks: The needle is bent or blunt. Replace the needle with a new needle of the correct size.",
  );
  const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: [bakim, kanca, igne, kirik] }) };

  it("başka işe bağlı enerji kesme uyarısı önkoşulu bastırmaz; önkoşul gösterilen iki uyarıyı şeritten düşürmez", async () => {
    const olaylar: string[] = [];
    const a = await answerQuestion(
      { productSlug: "dikis", locale: "en", sessionId: "onkosul-0101", question: "how do i clean the hook" },
      {
        store,
        provider: uyarili(
          kanca.sectionTitle,
          [{ text: "Clean the hook with a brush.", quote: "Clean the hook with a brush", id: "kanca2" }],
          ["may be hot after operation", "Keep fingers away from the moving hook", "before replacing the needle"],
        ),
        izle: (o) => olaylar.push(o),
      },
    );
    expect(a?.handoff).toBe(false);
    expect(olaylar).toContain("onkosul_uyarisi");
    expect(a?.warning).toContain("Unplug the machine before cleaning");
    expect(a?.warning).toContain("may be hot after operation");
    expect(a?.warning).toContain("Keep fingers away from the moving hook");
  });

  it("TR cevap, EN kılavuz: talimatın nesnesi alıntısından okunur, iğne değiştirme önkoşulu gösterilir", async () => {
    const olaylar: string[] = [];
    const a = await answerQuestion(
      { productSlug: "dikis", locale: "tr", sessionId: "onkosul-0102", question: "iğne kırılıyor ne yapayım" },
      {
        store,
        provider: uyarili("Troubleshooting", [
          { text: "İğne eğrilmiş ya da körelmiş olabilir.", quote: "The needle is bent or blunt", id: "kirik" },
          { text: "İğneyi doğru boyda yeni bir iğneyle değiştirin.", quote: "Replace the needle with a new needle of the correct size", id: "kirik" },
        ]),
        izle: (o) => olaylar.push(o),
      },
    );
    expect(a?.handoff).toBe(false);
    expect(a?.answer).toContain("İğneyi doğru boyda yeni bir iğneyle değiştirin");
    expect(olaylar).toContain("onkosul_uyarisi");
    expect(a?.warning).toContain("before replacing the needle");
  });
});

describe("basınçlı parçada iş: enerji kesme + basınç boşaltma önce gelir (EMAX, anlamsal denetim v0.1.94)", () => {
  const ch = (id: string, sectionTitle: string, pageStart: number, content: string) => ({ id, sectionTitle, pageStart, partTag: null, isRisk: true, content });
  const genel = ch("g", "Safety Steps", 28, "To avoid shock and serious personal injury, disconnect, tag and lock out power source then release all pressure from the system before attempting to install, service, relocate or perform ANY maintenance.");
  const tablo = ch("t", "Troubleshooting Chart", 33, "TURN OFF POWER before attempting to move pump. Problem: Water in air lines | Correction: Inspect and clean drain trap");
  it.each(["Inspect and clean the moisture separator.", "Replace the drain trap.", "Nem ayırıcıyı temizleyin.", "Reinigen Sie den Wasserabscheider."])("%s", (t) => {
    expect(onkosulUyarisi([tablo], [genel, tablo], [t])?.sayfa).toBe(28);
  });
  it("başka işe bağlı önkoşul kayış ayarına sayılmaz", () => {
    expect(onkosulKarsilaniyor("TURN OFF POWER before attempting to move pump.", ["Adjust the belt."])).toBe(false);
    expect(onkosulKarsilaniyor("TURN OFF POWER before attempting to move pump.", ["Remove the pump."])).toBe(true);
  });
});

describe("iç kablo/konnektör işi: kılavuzun 'önce gücü kes' uyarısı (canlı ölçüm v0.1.95, JUKI kaldırıcı)", () => {
  const UYARI = "WARNING: To protect against personal injury resulting from abrupt start of the sewing machine, be sure to turn the power OFF, unplug the machine and wait for five minutes or more before connecting the connectors.";
  it.each([
    "Connect the cord properly.",
    "Reconnect the motor signal connector (CN30).",
    "Change the jumper to PFL setting.",
    "Kaldırıcının kablosunu CN37 konnektörüne takın.",
    "Motor kablosunu doğru şekilde bağlayın.",
    "Schließen Sie das Kabel richtig an.",
    "Den Stecker CN37 fest einstecken.",
    "Attach the connector firmly.",
    "Check the outlet, then reconnect the motor connector.",
    "Reconnect the cable near the air outlet.",
    "Remove the connector.",
    "Connect CN37.",
    "The connector should be properly connected to CN37.",
    "Konektörü takmalısınız.",
    "Kablo yerine takılmalıdır.",
    "Stecker CN30 abstecken.",
    "Klemmen Sie die Leitung ab.",
  ])("iç bağlantı işi: %s", (t) => {
    expect(isTurleri([t]).has("baglanti")).toBe(true);
    expect(onkosulKarsilaniyor(UYARI, [t])).toBe(true);
  });
  it.each([
    "Plug in the power cord.",
    "Connect the USB cable to the printer.",
    "Disconnect the power cord from the outlet.",
    "Elektrik kablosunu prize takın.",
    "Fişi prize takın.",
    "Stecken Sie den Netzstecker ein.",
    "Change the print settings and set the temperature.",
    "Connect the air hose to the inlet.",
    "Insert the power plug coming from the power switch into the plug receptacle.",
    "Connect the cord to a grounded outlet.",
    "Kabloyu prize takın.",
    "Reconnect the plug to the power source.",
    "Connect the cord to the mains.",
    "Stecken Sie den Stecker in die Steckdose.",
  ])("iç bağlantı işi değil: %s", (t) => {
    expect(isTurleri([t]).has("baglanti")).toBe(false);
  });

  it("yalnız kabloyu adlandıran önkoşul bölümdeki öteki işlerde de sürer; karışık işte öteki işi karşılamış sayılmaz", () => {
    const u = "Turn the printer off and unplug it before checking or reconnecting the wiring.";
    for (const t of ["Replace the fan.", "Clean the fan."]) expect(onkosulKarsilaniyor(u, [t]), t).toBe(true);
    expect(onkosulKarsilaniyor("Be sure to turn OFF the power before connecting the connector.", ["Replace the needle.", "Reconnect the cable."])).toBe(false);
  });

  it("gerçek JUKI kılavuzu: 'kabloyu takın' cevabı s.56 uyarısını taşır, 'ayrı uyarı yok' demez", async () => {
    const p = JSON.parse(readFileSync(join(process.cwd(), "musteriler/juki/juki-ddl8700/islenmis/paket.en.json"), "utf8"));
    const chunks: ChunkRecord[] = p.parcalar.map((c: Record<string, unknown>, i: number) => ({
      id: `p${i}`, pageStart: c.sayfaBaslangic, pageEnd: c.sayfaBitis, sectionTitle: c.baslik, partTag: null, isRisk: c.risk, content: c.metin,
    }));
    const kaynak = chunks.find((c) => c.content.includes("Connect the cord properly") && c.content.includes("CN37"))!;
    const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () =>
        JSON.stringify({ mode: "answer", kind: "text", parts: [{ text: "Connect the cord properly.", quote: "Connect the cord properly.", id: kaynak.id, check: 0 }], warnings: [], used: [kaynak.id] }),
    };
    const a = await answerQuestion({ productSlug: "juki-ddl8700", locale: "en", sessionId: "kablo-test-1", question: "put the auto lifter on but the foot still wont go up when i press the back of the pedal" }, { store, provider, mod: "tam" });
    expect(a?.warning).toMatch(/page 56/);
    expect(a?.warning).toContain("wait for five minutes or more before connecting the connectors");
    expect(a?.warning).not.toContain("no separate warning");
  });

  it("s.52'nin kısa uyarısı seçilse de s.56'nın 'fişi çekin, beş dakika bekleyin' uyarısı eklenir", async () => {
    const p = JSON.parse(readFileSync(join(process.cwd(), "musteriler/juki/juki-ddl8700/islenmis/paket.en.json"), "utf8"));
    const chunks: ChunkRecord[] = p.parcalar.map((c: Record<string, unknown>, i: number) => ({
      id: `p${i}`, pageStart: c.sayfaBaslangic, pageEnd: c.sayfaBitis, sectionTitle: c.baslik, partTag: null, isRisk: c.risk, content: c.metin,
    }));
    const kaynak = chunks.find((c) => c.content.includes("Connect the cord properly") && c.content.includes("CN37"))!;
    const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
    const provider: LlmProvider = {
      name: "sahte",
      complete: async (i: LlmIstek) => {
        const no = /\[(U\d+) \| page 5[12][^\]]*\] [^\n]*before connecting the connector/i.exec(i.system)?.[1];
        expect(no).toBeDefined();
        return JSON.stringify({ mode: "answer", kind: "steps", parts: [{ text: "Connect the cord properly.", quote: "Connect the cord properly.", id: kaynak.id, check: 0 }], sourceIds: [kaynak.id], warnings: [no], question: "", options: [] });
      },
    };
    const a = await answerQuestion({ productSlug: "juki-ddl8700", locale: "en", sessionId: "kablo-test-2", question: "presser foot does not go up with the auto lifter" }, { store, provider, mod: "tam" });
    expect(a?.warning).toContain("wait for five minutes or more before connecting the connectors");
    expect(a?.warning).toMatch(/page 5[12]/);
  });

  it("pedal nötr düzeltmesi: 'bir saniye geçmeden açmayın' cümlesi cevaba ve adımlara eklenir (JUKI s.46)", async () => {
    const p = JSON.parse(readFileSync(join(process.cwd(), "musteriler/juki/juki-ddl8700/islenmis/paket.en.json"), "utf8"));
    const chunks: ChunkRecord[] = p.parcalar.map((c: Record<string, unknown>, i: number) => ({
      id: `p${i}`, pageStart: c.sayfaBaslangic, pageEnd: c.sayfaBitis, sectionTitle: c.baslik, partTag: null, isRisk: false, content: c.metin,
    }));
    const adim = "Turn OFF the power switch, and turn ON the power switch again to return to the normal mode.";
    const id = chunks.find((c) => c.pageStart === 46 && c.content.includes(adim))!.id;
    const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () =>
        JSON.stringify({ mode: "answer", kind: "steps", parts: [
          { text: "1. Pressing switch 4, turn ON the power switch.", quote: "Pressing switch 4, turn ON the power switch.", id, check: 0 },
          { text: "2. Turn OFF the power switch, then turn it ON again to return to normal mode.", quote: adim, id, check: 0 },
        ], sourceIds: [id], warnings: [], question: "", options: [] }),
    };
    const a = await answerQuestion({ productSlug: "juki-ddl8700", locale: "en", sessionId: "pedal-test", question: "machine keeps running after i release the pedal" }, { store, provider, mod: "tam" });
    expect(a?.answer).toMatch(/normal mode\. Be sure to re-turn ON the power switch when one or more seconds have passed after turning it OFF\.$/);
    expect(JSON.stringify(a?.steps)).toContain("one or more seconds");
    expect(a?.warning ?? "").not.toContain("Warning sound");
  });

  it("'Warning sound' makinenin sesidir, uyarı cümlesi değildir; gerçek uyarı kalır", () => {
    expect(uyariCumleleri('Warning sound "blips" and the correct compensation value is not displayed.')).toEqual([]);
    expect(uyariCumleleri("If the warning lamp lights, do not touch the hot nozzle, it may cause burns.")).toHaveLength(1);
    expect(uyariCumleleri("WARNING: Do not touch the hot surface.")).toHaveLength(1);
    expect(uyariCumleleri("WARNING Light from the welding arc may cause blindness.")).toHaveLength(1);
    expect(uyariCumleleri("CAUTION Signal bystanders before you start the engine.")).toHaveLength(1);
  });

  it("bekleme isteyen uyarı yalnız aynı işe ve bekleme anlatıyorsa eklenir", () => {
    const k = (content: string): ChunkRecord => ({ id: content.slice(0, 20), pageStart: 3, sectionTitle: "Wartung", partTag: null, isRisk: false, content });
    const dene = (uyari: string, is: string) => { const c = k(uyari); return beklemeliOnkosul([c], [c], [is], {}, [])?.metin; };
    const duse = "Vor dem Wechseln der Düse den Netzstecker ziehen und 30 Minuten warten.";
    expect(dene(duse, "Wechseln Sie die Düse.")).toBe(duse);
    expect(dene(duse, "Wechseln Sie den Keilriemen.")).toBeUndefined();
    expect(dene("Before cleaning the pump, run the pump for 5 minutes, then turn off the power.", "Clean the pump.")).toBeUndefined();
  });
});
