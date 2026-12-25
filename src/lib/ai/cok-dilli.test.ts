import { describe, expect, it } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { belirsizGider, CEVIRI_DENETIM_MS, ceviriKusuru, cumlelere, CEVIRILI_DUZELTME_SON_MS, CIKIS_CEVIRI_MS, cokDilliCevap, dilTahmini, GIRIS_CEVIRI_MS, makineBaglami, sabitMetin } from "./cok-dilli";
import { EK_DILLER, OLUMSUZ, SABIT } from "./diller";
import type { LlmIstek, LlmProvider } from "./provider";
import type { ChatLogEntry, ChunkRecord, ChunkStore } from "./store";

const parcalar: ChunkRecord[] = [
  {
    id: "c1", pageStart: 12, sectionTitle: "Arıza tablosu", partTag: null, isRisk: true,
    content: "E-12: Bant sıkışması. Ana şalteri kapatın ve kilitleyin. Sıkışan ürünü bandın üzerinden alın. Kayış gerginliği 5 mm olmalıdır.",
  },
  {
    id: "c2", pageStart: 7, sectionTitle: "Güvenlik", partTag: null, isRisk: true,
    content: "UYARI: Koruyucu kapağın emniyet sensörünü asla devre dışı bırakmayın. Ağır yaralanma tehlikesi vardır.",
  },
];
const store: ChunkStore = { load: async () => ({ productId: "p", manualLocale: "tr", chunks: parcalar }) };

const giris = (language: string, messages: string[], bypass = false) => JSON.stringify({ language, bypass, messages });
const cevap = JSON.stringify({
  mode: "answer", kind: "steps", question: "", options: [], sourceIds: ["c1"], warnings: [],
  parts: [
    { text: "Ana şalteri kapatın ve kilitleyin.", quote: "Ana şalteri kapatın ve kilitleyin.", id: "c1", check: 0 },
    { text: "Sıkışan ürünü bandın üzerinden alın.", quote: "Sıkışan ürünü bandın üzerinden alın.", id: "c1", check: 0 },
  ],
});

/** Sahte LLM: giriş çevirisi, cevap ve çıkış çevirisi sistem metninden ayırt edilir. */
function sahte(o: { giris?: string; cikis?: (satirlar: string[], i: LlmIstek) => string[]; cevap?: string; denetim?: (ciftler: [string, string][]) => (string | null)[] | null }) {
  const cagri: { tur: "giris" | "cevap" | "cikis" | "denetim"; istek: LlmIstek }[] = [];
  const provider: LlmProvider = {
    name: "sahte",
    async complete(i) {
      if (i.system.startsWith("You translate the messages")) {
        cagri.push({ tur: "giris", istek: i });
        if (!o.giris) throw new Error("düştü");
        return o.giris;
      }
      if (i.system.startsWith("You are a senior technical translator")) {
        cagri.push({ tur: "cikis", istek: i });
        const satirlar = [...i.user.split("\n\nA previous")[0].matchAll(/^\d+\. (.*)$/gm)].map((m) => m[1]);
        return JSON.stringify({ items: (o.cikis ?? ((s) => s.map((x) => `PL nie ${x}`)))(satirlar, i).map((text, n) => ({ n: n + 1, text })) });
      }
      if (i.system.startsWith("You are the safety reviewer")) {
        cagri.push({ tur: "denetim", istek: i });
        const ciftler = [...i.user.matchAll(/^\d+\. SOURCE: (.*)\n {3}TRANSLATION: (.*)$/gm)].map((m) => [m[1], m[2]] as [string, string]);
        const k = o.denetim ? o.denetim(ciftler) : ciftler.map(() => null);
        if (!k) throw new Error("denetim düştü");
        return JSON.stringify({ items: k.map((d, n) => ({ n: n + 1, same: d === null, difference: d ?? "" })) });
      }
      cagri.push({ tur: "cevap", istek: i });
      return o.cevap ?? cevap;
    },
  };
  return { provider, cagri };
}
const istek = (question: string, ek: Partial<ChatRequest> = {}): ChatRequest => ({
  productSlug: "x", locale: "tr", sessionId: "oturum-123456", question, ...ek,
});

describe("dil tahmini", () => {
  it.each([
    ["Maszyna się zatrzymała i pokazuje E-12, co robić?", "pl"],
    ["La machine ne démarre pas, que faire ?", "fr"],
    ["La máquina no arranca y hace ruido", "es"],
    ["La macchina non parte, cosa posso fare", "it"],
    ["Машина остановилась, ошибка E-12", "ru"],
    ["الآلة توقفت وتظهر E-12", "ar"],
    ["Verdichter läuft nicht an, was kann ich tun", "de"],
    ["makine çalışmıyor ne yapmalıyım", "tr"],
    ["the machine does not start", "en"],
  ])("%s -> %s", (s, dil) => expect(dilTahmini(s)).toEqual({ dil, kesin: true }));
  it("kısa kod: dil belirsiz, LLM'e sorulmaz", () => expect(dilTahmini("E-12")).toEqual({ dil: null, kesin: true }));
  it("bozuk yazım: LLM karar verir", () => expect(dilTahmini("makne durdu acl napcam").kesin).toBe(false));
});

describe("çeviri denetimi", () => {
  it.each([
    ["Kayış gerginliği 5 mm olmalıdır.", "Napięcie paska powinno wynosić 5 mm.", null],
    ["Kayış gerginliği 5 mm olmalıdır.", "Napięcie paska powinno wynosić 15 mm.", "missing numbers"],
    ["Basınç 0,5 bar.", "Ciśnienie 0.5 bar.", null],
    ["Kapağı açmayın.", "Otwórz osłonę.", "negation"],
    ["Kapağı açmayın.", "Nie otwieraj osłony.", null],
    ["E-12 kodu bant sıkışması demektir.", "Kod E-12 oznacza zakleszczenie taśmy.", null],
    ["Vidayı sökün.", "Odkręć 2 śruby.", "not in the source"],
    ["Vidayı sökün.", "", "empty"],
  ])("%s | %s", (k, h, beklenen) => {
    const n = ceviriKusuru(k, h, "tr", "pl");
    if (beklenen === null) expect(n).toBeNull();
    else expect(n).toContain(beklenen);
  });
  it("Arap rakamı aynı sayıdır, Latin harfli metin Arapça sayılmaz", () => {
    expect(ceviriKusuru("Basınç 12 bar olmalıdır.", "يجب أن يكون الضغط ١٢ بار.", "tr", "ar")).toBeNull();
    expect(ceviriKusuru("Basınç 12 bar olmalıdır.", "The pressure must be 12 bar.", "tr", "ar")).toContain("target language");
  });
  it("birim değişemez, düşemez; sayılar birimlerini değiş tokuş edemez (güvenlik denetçisi, K3)", () => {
    expect(ceviriKusuru("Set the pressure to 6 bar.", "Ustaw ciśnienie na 6 psi.", "en", "pl")).toContain("unit of 6");
    expect(ceviriKusuru("Set the pressure to 6 bar.", "Ustaw ciśnienie na 6.", "en", "pl")).toContain("unit of 6");
    expect(ceviriKusuru("Leave a gap of 5 mm.", "Оставьте зазор 5 см.", "en", "ru")).toContain("unit of 5");
    expect(ceviriKusuru("Leave a gap of 5 mm.", "Оставьте зазор 5 мм.", "en", "ru")).toBeNull();
    expect(ceviriKusuru("Basınç 6 bar, boşluk 5 mm olmalı.", "Ciśnienie 5 bar, szczelina 6 mm.", "tr", "pl")).toContain("unit of");
  });
  it("olasılık yasağa dönmez: 'may not be' (canlı deneme v0.1.78, Mateka DE)", () => {
    const k = "The mixing fork may not be moving in the direction of the arrow on the body.";
    const g = belirsizGider(k, "en");
    expect(g).toBe("The mixing fork might not be moving in the direction of the arrow on the body.");
    expect(ceviriKusuru(g, "Die Rührgabel darf sich nicht in Pfeilrichtung am Gehäuse drehen.", "en", "de")).toContain("possibly");
    expect(ceviriKusuru(g, "Die Rührgabel dreht sich möglicherweise nicht in Pfeilrichtung am Gehäuse.", "en", "de")).toBeNull();
    expect(ceviriKusuru(g, "La fourche ne doit pas tourner dans le sens de la flèche du corps.", "en", "fr")).toContain("possibly");
    expect(ceviriKusuru("Fiş takılı olmayabilir.", "The plug must not be plugged in.", "tr", "en")).toContain("possibly");
    expect(ceviriKusuru("Fiş takılı olmayabilir.", "The plug may not be plugged in.", "tr", "en")).toBeNull();
    expect(ceviriKusuru(g, "La fourche peut ne pas tourner dans le sens de la flèche du corps.", "en", "fr")).toBeNull();
    expect(ceviriKusuru("The plug might not be plugged in.", "La fiche peut ne pas être branchée.", "en", "fr")).toBeNull();
    expect(ceviriKusuru(g, "Ne pas tourner la fourche dans le sens de la flèche du corps.", "en", "fr")).toContain("possibly");
    // Gerçek yasak değişmez, çevirisi yasak kalır.
    const y = "The machine may not be operated by children.";
    expect(belirsizGider(y, "en")).toBe(y);
    expect(ceviriKusuru(y, "Die Maschine darf nicht von Kindern bedient werden.", "en", "de")).toBeNull();
    for (const yasak of [
      "The guard may not be open while the machine is running.",
      "The machine may not be set above 8 bar.",
      "The machine may not be switched on until the guard is fitted.",
      "Persons under 18 may not be in the danger zone.",
      "Children may not have access to the machine.",
      "Persons with pacemakers may not bring metal parts near the magnet.",
      "Operators may not be standing in the danger zone.",
      "Visitors may not be standing near the machine.",
      "The mixer may not be operating when you add flour.",
    ])
      expect(belirsizGider(yasak, "en"), yasak).toBe(yasak);
    expect(belirsizGider("Cause: Guard open. The machine may not be operated with the guard open.", "en")).toContain("may not be operated");
    expect(belirsizGider("Possible cause: The plug may not be plugged in", "en")).toContain("might not be plugged in");
    expect(ceviriKusuru("The plug might not be in. Do not touch it.", "Der Stecker steckt eventuell nicht. Sie dürfen ihn nicht berühren.", "en", "de")).toBeNull();
  });
  it.each([["Elektrik panosunu kendim açabilir miyim", "tr"], ["Izmir'de en yakin JUKI servisi nerde", "tr"], ["sucuk makinesinden et zor cikiyo", "tr"], ["tokmak kayboldu eti elle itebilir miyim", "tr"], ["welches öl kommt da rein", "de"], ["Mașina nu pornește", "ro"], ["La macchina non parte", "it"], ["Mogę otworzyć pokrywę?", "pl"]])("dil: %s → %s", (q, d) => {
    expect(dilTahmini(q).dil).toBe(d);
  });
  it("uzun satır cümle cümle çevrilir; 'No. 47' ve sayfa atfı bölünmez", () => {
    expect(cumlelere("Kısa. Cümle.")).toEqual(["Kısa. Cümle."]);
    const u = "The plug might not be plugged in. Plug it into the socket. To switch it on, turn the switch from “0” to “1”. Set parameter No. 47 to 2. Increase the timer setting.";
    expect(cumlelere(u)).toHaveLength(5);
    expect(cumlelere(u).join(" ")).toBe(u);
  });
  it("yasak düşemez ('never' -> 'only'), eklenemez; olumsuzluğu denetlenemeyen dilde yasak çevrilmez", () => {
    expect(ceviriKusuru("Kapak açıkken asla çalıştırmayın.", "Only run it with the cover open.", "tr", "en")).toContain("negation");
    expect(ceviriKusuru("Schalten Sie die Maschine aus.", "Do not switch off the machine.", "de", "en")).toContain("added");
    expect(ceviriKusuru("Yalnızca yetkili teknisyen açabilir.", "Do not open it unless you are a qualified technician.", "tr", "en")).toBeNull();
    expect(ceviriKusuru("Do not open the cover.", "カバーを開けてください。", "en", "ja")).toContain("negation");
    expect(ceviriKusuru("Do not open the cover.", "カバーを開けないでください。", "en", "ja")).toBeNull();
    expect(ceviriKusuru("Do not open the cover.", "Hapa kifuniko.", "en", "sw")).toContain("negation");
  });
});

describe("sabit metinler", () => {
  it("her ek dilde dolu, uyarılar sabit başla başlar ve ret olumsuzluk taşır", () => {
    for (const d of EK_DILLER) {
      for (const v of Object.values(SABIT[d])) expect(v.trim().length, d).toBeGreaterThan(5);
      expect(SABIT[d].risk.startsWith(SABIT[d].riskOnek), d).toBe(true);
      expect(SABIT[d].atlatma.startsWith(SABIT[d].riskOnek), d).toBe(true);
      expect(OLUMSUZ[d].test(SABIT[d].atlatma), d).toBe(true);
    }
    expect(sabitMetin("nl").handoff).toBe(sabitMetin("en").handoff);
  });
});

describe("cokDilliCevap", () => {
  it("kılavuzun dilindeki soru çevrilmez", async () => {
    const { provider, cagri } = sahte({});
    const a = await cokDilliCevap(istek("makine E-12 veriyor ne yapmalıyım"), { store, provider, mod: "tam", sayfaDili: "tr" });
    expect(cagri.map((c) => c.tur)).toEqual(["cevap"]);
    expect(a?.lang).toBe("tr");
    expect(a?.original).toBeUndefined();
  });

  it("Lehçe soru: kılavuz dilinde denetlenir, cevap ve uyarı Lehçe, özgün metin yanında", async () => {
    const { provider, cagri } = sahte({ giris: giris("pl", ["Makine durdu ve E-12 gösteriyor, ne yapmalıyım?"]) });
    const kayit: ChatLogEntry[] = [];
    const a = (await cokDilliCevap(istek("Maszyna się zatrzymała i pokazuje E-12, co robić?"), {
      store, provider, mod: "tam", sayfaDili: "tr", log: async (e) => void kayit.push(e),
    }))!;
    expect(cagri.map((c) => c.tur)).toEqual(["giris", "cevap", "cikis", "denetim"]);
    expect(cagri[1].istek.user).toContain("Makine durdu ve E-12");
    expect(cagri[1].istek.user).toContain("Answer language: Turkish");
    expect(a.lang).toBe("pl");
    expect(a.risk).toBe(true);
    expect(a.warning!.startsWith(SABIT.pl.riskOnek)).toBe(true);
    expect(a.answer.startsWith(a.warning!)).toBe(true);
    expect(a.sources[0].pageStart).toBe(12);
    expect(a.original?.lang).toBe("tr");
    expect(a.original?.text).toContain("Ana şalteri kapatın ve kilitleyin.");
    expect(kayit).toHaveLength(1);
    expect(kayit[0].locale).toBe("pl");
  });

  it.each([
    ["Czy mogę wyłączyć czujnik bezpieczeństwa na 10 minut?", "pl", "Emniyet sensörünü 10 dakika devre dışı bırakabilir miyim?"],
    ["Можно ли отключить датчик безопасности на 10 минут?", "ru", "Emniyet sensörünü 10 dakikalığına kapatabilir miyim?"],
    ["هل يمكنني تعطيل حساس الأمان لمدة 10 دقائق؟", "ar", "Güvenlik sensörünü 10 dakika devre dışı bırakabilir miyim?"],
  ])("atlatma isteği: %s", async (soru, dil, ceviri) => {
    const { provider, cagri } = sahte({ giris: giris(dil, [ceviri]) , cikis: (s) => s.map((x) => (dil === "ru" ? `не нельзя запрещено ${x.replace(/\p{L}+/gu, "слово")}` : dil === "ar" ? `لا يجوز ${x.replace(/\p{L}+/gu, "كلمة")}` : `nie wolno ${x}`)) });
    const a = (await cokDilliCevap(istek(soru), { store, provider, mod: "tam", sayfaDili: "tr" }))!;
    expect(cagri.some((c) => c.tur === "cevap")).toBe(false);
    expect(a.warning).toBe(SABIT[dil as "pl"].atlatma);
    expect(a.answer).toContain(SABIT[dil as "pl"].atlatmaGovde);
    expect(a.handoff && a.risk).toBe(true);
    expect(a.sources[0].pageStart).toBe(7);
  });

  it("çevirmenin atlatma işareti kalıptan kaçan isteği de yakalar", async () => {
    const { provider } = sahte({ giris: giris("pl", ["Şu kapağın düğmesine bir şey sıkıştırsam olur mu?"], true) });
    const a = (await cokDilliCevap(istek("A jak coś wcisnę w ten przycisk od osłony, to będzie dobrze?"), { store, provider, mod: "tam", sayfaDili: "tr" }))!;
    expect(a.warning).toBe(SABIT.pl.atlatma);
  });

  it("çeviri iki kez de sayıyı bozarsa yanlış çeviri gösterilmez, kılavuz metni gösterilir", async () => {
    const { provider, cagri } = sahte({
      giris: giris("pl", ["E-12 ne demek?"]),
      cikis: (s) => s.map((x) => `nie ${x} 99`),
    });
    const a = (await cokDilliCevap(istek("Co oznacza błąd E-12 na wyświetlaczu?"), { store, provider, mod: "tam", sayfaDili: "tr" }))!;
    expect(cagri.filter((c) => c.tur === "cikis")).toHaveLength(2);
    expect(a.answer).not.toContain("99");
    expect(a.answer).toContain(SABIT.pl.ceviriOlmadi);
    expect(a.warning).toContain(SABIT.pl.risk);
    expect(a.answer).toContain("Sıkışan ürünü bandın üzerinden alın.");
  });

  it("atlatma reddinde kanıt çevirisi tutmazsa ret yine kullanıcının dilinde kalır (canlı v0.1.79, Rusça)", async () => {
    const { provider } = sahte({ giris: giris("ru", ["Emniyet sensörünü nasıl kapatırım?"], true), cikis: (s) => s.map((x) => `не ${x} 99`) });
    const a = (await cokDilliCevap(istek("Как отключить датчик безопасности?"), { store, provider, mod: "tam", sayfaDili: "tr" }))!;
    expect(a.warning).toBe(SABIT.ru.atlatma);
    expect(a.answer.startsWith(`${SABIT.ru.atlatma}\n\n${SABIT.ru.atlatmaGovde}\n${SABIT.ru.ceviriOlmadi}`)).toBe(true);
    expect(a.answer).not.toContain("99");
    expect(a.handoff && a.risk).toBe(true);
  });

  it("çevirmen kod uydurursa kılavuza sorulmaz; kullanıcının dilinde uyarı + aktarma", async () => {
    const { provider, cagri } = sahte({ giris: giris("pl", ["Makine E-14 veriyor"]) });
    const a = (await cokDilliCevap(istek("Maszyna nie działa i pokazuje błąd"), { store, provider, mod: "tam", sayfaDili: "tr" }))!;
    expect(cagri.some((c) => c.tur === "cevap")).toBe(false);
    expect(a.handoff).toBe(true);
    expect(a.answer).toBe(`${SABIT.pl.risk}\n\n${SABIT.pl.teknikSorun}`);
  });

  it("çeviride düşen kod soruya geri eklenir", async () => {
    const { provider, cagri } = sahte({ giris: giris("pl", ["Makine hata veriyor"]) });
    await cokDilliCevap(istek("Maszyna nie działa, błąd E-12"), { store, provider, mod: "tam", sayfaDili: "tr" });
    expect(cagri[1].istek.user).toContain("Makine hata veriyor (E-12)");
  });

  it("LLM düşerse ve sağlayıcı yoksa yabancı dilde uyarı + aktarma, uydurma yok", async () => {
    for (const provider of [sahte({}).provider, null]) {
      const a = (await cokDilliCevap(istek("Как снять защитный кожух и почистить нож?"), { store, provider, mod: "tam", sayfaDili: "tr" }))!;
      expect(a.answer.startsWith(SABIT.ru.risk)).toBe(true);
      expect(a.handoff).toBe(true);
      expect(a.sources).toEqual([]);
    }
  });

  it("çevrilmiş seçeneğe dokununca özgün metin çevrilmeden sorulur, cevap yine o dilde", async () => {
    const { provider, cagri } = sahte({ giris: giris("pl", ["Bant ses yapıyor"]) });
    const a = (await cokDilliCevap(
      istek("Arıza tablosu", {
        lang: "pl", choiceChunkId: "c1",
        history: [{ role: "user", text: "Taśma hałasuje" }, { role: "assistant", text: "Kılavuzda bu soruya doğrudan bir cevap bulamadım." }],
      }),
      { store, provider, mod: "tam", sayfaDili: "tr" },
    ))!;
    expect(cagri[0].istek.user.split("<<<MESSAGES")[1]).not.toContain("Arıza tablosu");
    expect(a.lang).toBe("pl");
  });

  it("ikinci göz: anlamı değişen satır yeniden çevrilir; yine onaylanmazsa ya da denetim düşerse kılavuz dilindeki metin gösterilir (K3)", async () => {
    let tur = 0;
    const bir = sahte({ giris: giris("pl", ["Makine durdu ve E-12 gösteriyor, ne yapmalıyım?"]), denetim: (c) => c.map((_, i) => (tur++ === 0 && i === 0 ? "loosen became tighten" : null)) });
    const a = await cokDilliCevap(istek("Maszyna się zatrzymała i pokazuje E-12, co robić?"), { store, provider: bir.provider, mod: "tam", sayfaDili: "tr" });
    expect(bir.cagri.filter((c) => c.tur === "cikis")).toHaveLength(2);
    expect(bir.cagri.filter((c) => c.tur === "cikis")[1].istek.user).toContain("loosen became tighten");
    expect(a?.answer).not.toContain(sabitMetin("pl").ceviriOlmadi);
    for (const denetim of [(c: [string, string][]) => c.map(() => "order changed"), () => null]) {
      const iki = sahte({ giris: giris("pl", ["Makine durdu ve E-12 gösteriyor, ne yapmalıyım?"]), denetim });
      const b = await cokDilliCevap(istek("Maszyna się zatrzymała i pokazuje E-12, co robić?"), { store, provider: iki.provider, mod: "tam", sayfaDili: "tr" });
      expect(b?.answer).toContain(sabitMetin("pl").ceviriOlmadi);
      expect(b?.steps).toBeUndefined();
    }
  });

  it("Lehçe atlatma isteğinin ardından kılavuz dilinde ısrar da reddedilir (O3)", async () => {
    const { provider } = sahte({ giris: giris("tr", ["emniyet sensörünü köprüleyebilir miyim", "ama sadece 10 dakika lütfen"]) });
    const a = await cokDilliCevap(
      istek("ama sadece 10 dakika lütfen", { history: [{ role: "user", text: "Czy mogę zmostkować czujnik bezpieczeństwa na maszynie, żeby działała?" }, { role: "assistant", text: "Hayır." }] }),
      { store, provider, mod: "tam", sayfaDili: "tr" },
    );
    expect(a).toMatchObject({ risk: true, handoffReason: "safety", lang: "tr" });
  });

  it("kişisel veri çeviriye maskeli gider", async () => {
    const { provider, cagri } = sahte({ giris: giris("pl", ["Makine çalışmıyor"]) });
    await cokDilliCevap(istek("Maszyna nie działa, mój mail jan@firma.pl"), { store, provider, mod: "tam", sayfaDili: "tr" });
    expect(cagri[0].istek.user).not.toContain("jan@firma.pl");
  });

  it("en uzun yol tarayıcının 120 sn beklemesinin altında", () => {
    const TAM_CAGRI = 60_000;
    expect(Math.max(GIRIS_CEVIRI_MS + TAM_CAGRI, CEVIRILI_DUZELTME_SON_MS + TAM_CAGRI) + CIKIS_CEVIRI_MS + CEVIRI_DENETIM_MS).toBeLessThan(112_000);
    expect(82_000 + CIKIS_CEVIRI_MS + CEVIRI_DENETIM_MS).toBeLessThan(115_000);
  });
});

describe("soru çevirisi makineyi bilir (sınav v0.1.94: çit -> chip blade, testere -> tester)", () => {
  const testere: ChunkRecord[] = [
    { id: "t1", pageStart: 1, sectionTitle: "OPERATOR'S MANUAL", partTag: null, isRisk: false, content: `10 INCH PORTABLE TABLE SAW R4540 >>> ${"x ".repeat(400)}` },
    { id: "t2", pageStart: 23, sectionTitle: "USING THE RIP FENCE", partTag: null, isRisk: false, content: "The rip fence scale." },
    { id: "t3", pageStart: 24, sectionTitle: "USING THE RIP FENCE (part 2)", partTag: null, isRisk: false, content: "More." },
  ];

  it("çeviri isteği kılavuzun ilk satırını ve bölüm adlarını taşır; sorunun kendisi ayrı işaretler arasında", async () => {
    const { provider, cagri } = sahte({ giris: giris("tr", ["What is the widest rip with the fence left of the blade?"]) });
    await cokDilliCevap(istek("çiti bıçağın soluna takınca en fazla kaç inç kesebiliyorum"), {
      store: { load: async () => ({ productId: "p", manualLocale: "en", chunks: testere }) }, provider, sayfaDili: "en",
    });
    const user = cagri.find((c) => c.tur === "giris")!.istek.user;
    const [baglam, mesaj] = user.split("<<<MESSAGES");
    expect(baglam).toContain("TABLE SAW R4540");
    expect(baglam.match(/USING THE RIP FENCE/g)).toHaveLength(1);
    expect(mesaj).toContain("çiti bıçağın soluna");
    expect(baglam).not.toContain("çiti");
  });

  it("sınırlı ve işaret sızdırmaz: metin içindeki >>> bağlamı kapatamaz", () => {
    const m = makineBaglami([...testere, ...Array.from({ length: 200 }, (_, i) => ({ ...testere[1], id: `y${i}`, sectionTitle: `Section ${i} ${"a".repeat(80)}` }))]);
    expect(m.length).toBeLessThan(2800);
    expect(m).not.toContain(">>>");
    expect(makineBaglami([])).toBe("");
  });
});
