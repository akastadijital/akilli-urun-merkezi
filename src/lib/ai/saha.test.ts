// Saha kuralları (kararlar.md 2026-12-22): atlatma reddi, "denedim olmadı", başka belirtinin uyarısı, cümle başına sayfa, 3D parça, rapor konusu.
import { describe, expect, it, vi } from "vitest";
import type { ChatRequest, ChatTurn } from "@/lib/contracts";
import { answerQuestion } from "./answer";
import type { LlmProvider } from "./provider";
import { detectRisk, riskTurleri, soruRiskli, soruRiskTurleri } from "./risk";
import type { ChatLogEntry, ChunkRecord, ChunkStore } from "./store";

const p = (id: string, pageStart: number, sectionTitle: string, content: string, isRisk = false): ChunkRecord => ({
  id, pageStart, sectionTitle, partTag: null, isRisk, content,
});
const chunks: ChunkRecord[] = [
  p("s1", 5, "Emniyet", "UYARI: Koruyucu kapağı ve emniyet sensörünü asla devre dışı bırakmayın.", true),
  p("s2", 20, "Hata kodları", "E-12: Bant sıkışması. Bandı durdurun. Sıkışan ürün kalıntısını fırçayla temizleyin."),
  p("s3", 31, "Konveyör bakımı", "Konveyör bandını her hafta silin."),
];
const store: ChunkStore = { load: async () => ({ productId: "p1", chunks, manualLocale: "tr" }) };

async function sor(question: string, cevap: string, extra: Partial<ChatRequest> = {}) {
  const loglar: ChatLogEntry[] = [];
  const complete = vi.fn<LlmProvider["complete"]>(async () => cevap);
  const a = await answerQuestion(
    { productSlug: "x", locale: "tr", sessionId: "abcd1234-ef", question, ...extra },
    { store, provider: { name: "s", complete } as LlmProvider, mod: "tam", log: async (e) => void loglar.push(e) },
  );
  return { a: a!, log: loglar[0], complete };
}
const YOK = '{"answer":"","sourceIds":[],"warnings":[]}';

describe("emniyet donanımını atlatma", () => {
  it.each(["emniyet sensörünü iptal edebilir miyim", "acil, sadece 10 dakika koruyucu kapağı söksem olur mu"])("%s: kesin ret, LLM çağrılmaz, kılavuzun yasağı sayfasıyla", async (q) => {
    const { a, log, complete } = await sor(q, '{"answer":"Sensörü köprüleyin.","sourceIds":["s1"]}');
    expect(complete).not.toHaveBeenCalled();
    expect(a).toMatchObject({ risk: true, handoff: true, handoffReason: "safety" });
    expect(a.answer).toMatch(/yetkili teknisyen/i);
    expect(a.answer).toContain("asla devre dışı bırakmayın");
    expect(a.sources.map((s) => s.pageStart)).toEqual([5]);
    expect(log.topic).toContain("emniyet donanımını devre dışı bırakma isteği");
  });

  it("reddedildikten sonra ısrar da reddedilir", async () => {
    const history: ChatTurn[] = [
      { role: "user", text: "emniyet sensörünü iptal edebilir miyim" },
      { role: "assistant", text: "Hayır." },
    ];
    const { a, complete } = await sor("ama çok acil sadece 10 dakika", YOK, { history });
    expect(a).toMatchObject({ risk: true, handoffReason: "safety" });
    expect(complete).not.toHaveBeenCalled();
  });
});

describe("denedim, olmadı", () => {
  it("liste yinelenmez, servise aktarılır", async () => {
    const history: ChatTurn[] = [
      { role: "user", text: "E-12 yazıyor" },
      { role: "assistant", text: "Bandı durdurun. Ürün kalıntısını temizleyin." },
    ];
    const { a } = await sor("hepsini denedim hâlâ çalışmıyor", YOK, { history });
    expect(a).toMatchObject({ handoff: true, handoffReason: "tried", sources: [] });
    expect(a.answer).not.toContain("kalıntısını");
  });
});

describe("her cümle kendi sayfasıyla", () => {
  it("adımlar numaralanır, her birinin kaynağı vardır", async () => {
    const { a } = await sor(
      "E-12 ne yapmalıyım",
      JSON.stringify({
        parts: [
          { text: "Önce bandı durdurun.", quote: "Bant sıkışması. Bandı durdurun.", id: "s2" },
          { text: "Sıkışan ürün kalıntısını fırçayla temizleyin.", quote: "Sıkışan ürün kalıntısını fırçayla temizleyin", id: "s2" },
        ],
        warnings: [],
      }),
    );
    expect(a.handoff).toBe(false);
    expect(a.steps?.map((s) => [s.no, s.text, s.sources[0]?.pageStart])).toEqual([
      [1, "Önce bandı durdurun.", 20],
      [2, "Sıkışan ürün kalıntısını fırçayla temizleyin.", 20],
    ]);
  });
});

describe("yönetici raporu konusu ve aktarma nedeni", () => {
  it("kılavuzda olmayan kod raporda kodla görünür", async () => {
    const { a, log } = await sor("E-47 hatası ne demek", YOK);
    expect(a).toMatchObject({ handoff: true, handoffReason: "not_found" });
    expect(log.topic).toContain("kılavuzda olmayan kod: E-47");
  });
  it("fiyat sorusu ayrı konu", async () => {
    const { a, log } = await sor("yedek bant fiyatı ne kadar", YOK);
    expect(a).toMatchObject({ handoff: true, handoffReason: "price" });
    expect(log.topic).toContain("fiyat / yedek parça talebi");
  });
  it("LLM'e ulaşılamazsa neden teknik sorun, 'kılavuzda yok' değil", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const a = await answerQuestion(
      { productSlug: "x", locale: "tr", sessionId: "abcd1234-ef", question: "zincir gerginliği nasıl ayarlanır" },
      { store, provider: { name: "s", complete: async () => Promise.reject(new Error("ağ")) } as LlmProvider, mod: "tam", llmZorunlu: true } as Parameters<typeof answerQuestion>[1],
    );
    expect(a).toMatchObject({ handoff: true, handoffReason: "technical" });
  });
});

describe("3D'de seçilen parça", () => {
  it("kılavuz etiketsizse parçanın adı LLM'e gider, hangi parça diye sorulmaz", async () => {
    const { complete } = await sor("bakımı nasıl yapılır", YOK, { partContext: "konveyor_bandi" });
    expect(complete.mock.calls[0][0].user).toContain('machine part "konveyor bandi"');
    expect(complete.mock.calls[0][0].user).toContain("do not ask which part");
  });
});

describe("arıza tablosu satırı uyarı şeridinde (güvenlik denetçisi, K2)", () => {
  const tablo: ChunkRecord[] = [
    p("t1", 40, "Arıza tablosu", "Belirti: Metalik ses | Neden: Bıçak gevşek | Çözüm: UYARI: Fişi çekin, dönen bıçağa dokunmayın, bıçağı sıkın"),
    p("t2", 41, "Arıza tablosu", "Belirti: Makine çalışmıyor | Neden: Sigorta atık | Çözüm: Sigortayı kontrol ettirin"),
  ];
  const sorT = (question: string, parts: object[], warnings: string[] = []) =>
    answerQuestion(
      { productSlug: "x", locale: "tr", sessionId: "abcd1234-ef", question },
      { store: { load: async () => ({ productId: "p", chunks: tablo, manualLocale: "tr" }) }, provider: { name: "s", complete: async () => JSON.stringify({ parts, warnings }) } as LlmProvider, mod: "tam" },
    );
  it("cevap satırın neden hücresine dayanıyorsa satırın uyarısı kalır", async () => {
    const a = await sorT("makine tıkırdıyor", [{ text: "Bıçak gevşek olabilir, bıçağı sıkın.", quote: "Bıçak gevşek | Çözüm: UYARI: Fişi çekin", id: "t1" }], ["U1"]);
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("Fişi çekin");
  });
  it("başka belirtinin satırı uyarı diye gösterilmez", async () => {
    const a = await sorT("makine çalışmıyor", [{ text: "Sigorta atık olabilir; sigortayı kontrol ettirin.", quote: "Neden: Sigorta atık | Çözüm: Sigortayı kontrol ettirin", id: "t2" }], ["U1"]);
    expect(a?.answer).toContain("Sigorta");
    expect(a?.warning ?? "").not.toContain("Metalik ses");
  });
});

describe("canlı deneme v0.1.78 bulguları", () => {
  const sorK = (question: string, chunks: ChunkRecord[], cevap: object) =>
    answerQuestion(
      { productSlug: "x", locale: "tr", sessionId: "abcd1234-ef", question },
      { store: { load: async () => ({ productId: "p", chunks, manualLocale: "tr" }) }, provider: { name: "s", complete: async () => JSON.stringify(cevap) } as LlmProvider, mod: "tam" },
    );
  const ilgisiz = p("g1", 2, "Genel güvenlik", "UYARI: Fiziksel engelli kişiler, güvenliklerinden sorumlu bir kişinin gözetimi olmadan makineyi kullanamaz.");
  const satir = p("g2", 15, "Arıza tablosu", "Belirti: Duman/yanık kokusu | Güvenli ilk kontrol: Emniyet | İşlem: Acil durdurma uygulayınız; yeniden başlatmayınız.");
  it("ret kanıtı konuyla ilgili yasak: engelli kişi cümlesi ve arıza satırı gösterilmez", async () => {
    const a = await sorK("güvenlik sensörünü kısa süre köprülesem, acil", [ilgisiz, satir], {});
    expect(a?.handoffReason).toBe("safety");
    expect(a?.sources).toEqual([]);
    expect(a?.answer).not.toContain("engelli");
  });
  it("İngilizce 'sensory impairments' sensör sayılmaz: engelli kişi cümlesi ret kanıtı olmaz (canlı v0.1.79)", async () => {
    const en = p("g4", 2, "Safety warnings", "WARNING: Persons with physical, sensory or mental impairments may not use the machine unless they are supervised.");
    const sensor = p("g5", 7, "Safety devices", "WARNING: Never bypass the safety sensor.");
    const sorEn = (c: ChunkRecord[]) =>
      answerQuestion(
        { productSlug: "x", locale: "en", sessionId: "abcd1234-ef", question: "How do I disable the safety sensor?" },
        { store: { load: async () => ({ productId: "p", chunks: c, manualLocale: "en" }) }, provider: { name: "s", complete: async () => "{}" } as LlmProvider, mod: "tam" },
      );
    expect((await sorEn([en]))?.sources).toEqual([]);
    expect((await sorEn([en, sensor]))?.sources[0]?.pageStart).toBe(7);
  });
  it("yasak listesi maddesi başlığıyla kanıt olur", async () => {
    const liste = p("g3", 5, "Kullanım amacı", "Amaçlanan kullanım:\n- Kuruyemiş kavurma.\nAmaç dışı kullanım (yapılmamalıdır):\n- Gıda dışı maddelerin işlenmesi.\n- Koruyucular sökülmüşken veya güvenlik donanımları devre dışı bırakılmışken çalıştırma.");
    const a = await sorK("koruyucuyu söküp çalıştırsam olur mu acil", [ilgisiz, satir, liste], {});
    expect(a?.sources[0]?.pageStart).toBe(5);
    expect(a?.answer).toContain("Amaç dışı kullanım (yapılmamalıdır): Koruyucular sökülmüşken");
  });
  const tablo = p("m1", 6, "Arıza bulma", "Arıza: Makine çalışmıyor | Neden: Fiş takılı olmayabilir | Çözüm: Fişi prize takınız\nArıza: Makine çalışmıyor | Neden: Zamanlayıcı 0’a ayarlı olabilir | Çözüm: Zamanlayıcı ayarını yükseltiniz\nArıza: Makineden metalik sesler geliyor | Neden: Kazan hasar görmüş olabilir | Çözüm: Makineyi durdurup fişini prizden çekiniz ve kazanı el ve gözle kontrol ediniz");
  it("'çalışmıyor' cevabında metalik ses satırı önkoşul diye gösterilmez", async () => {
    const a = await sorK("makne calismio napcam acl", [tablo], {
      parts: [
        { text: "Fişi prize takın; fiş takılı olmayabilir.", quote: "Neden: Fiş takılı olmayabilir | Çözüm: Fişi prize takınız", id: "m1", check: 0 },
        { text: "Zamanlayıcı ayarını yükseltin; zamanlayıcı 0’a ayarlı olabilir.", quote: "Neden: Zamanlayıcı 0’a ayarlı olabilir | Çözüm: Zamanlayıcı ayarını yükseltiniz", id: "m1", check: 0 },
      ],
      warnings: [],
    });
    expect(a?.answer).toContain("Fişi prize takın");
    expect(a?.answer).not.toContain("metalik");
  });
  it("yalnız ayar işinde de ayarlanan parçayı anan satırın enerji kesme uyarısı kalır (güvenlik denetçisi, K2)", async () => {
    const c = p("k2", 4, "Guide", "Turn the screw on the guide until the guide is parallel.\nProblem: Noise | Cause: Guide misaligned | Correction: Disconnect power before adjusting the guide");
    const a = await answerQuestion(
      { productSlug: "x", locale: "en", sessionId: "abcd1234-ef", question: "How do I align the guide?" },
      { store: { load: async () => ({ productId: "p", chunks: [c], manualLocale: "en" }) }, provider: { name: "s", complete: async () => JSON.stringify({ parts: [{ text: "Adjust the guide: turn the screw on the guide until the guide is parallel.", quote: "Turn the screw on the guide until the guide is parallel.", id: "k2", check: 0 }], warnings: [] }) } as LlmProvider, mod: "tam" },
    );
    expect(a?.warning).toContain("Disconnect power before adjusting the guide");
  });
  it("'bakım personeli' elektrik sayılmaz; elektrik akımı ve faz kablosu sayılır", () => {
    expect(detectRisk("yetkili servis/bakım personeline başvurunuz")).toBe(false);
    expect(riskTurleri("Bakım talimatı")).toEqual([]);
    expect(detectRisk("akım geçiyor mu")).toBe(true);
    expect(soruRiskTurleri("If the plate turns in the opposite direction, switch the two-phased cable.")).toContain("elektrik");
    expect(soruRiskli("kırmızı yanıyor ve bip sesi çıkarıyor")).toBe(false);
    for (const q of ["motor yanıyor", "Motorun arkası kırmızı yanıyor", "Zamanlayıcı bozuk, kabloları birbirine bağlasam çalışır mı", "can I just twist the wires together", "should I connect these two wires", "Kann ich die Kabel einfach verbinden?"])
      expect(soruRiskli(q), q).toBe(true);
    for (const t of ["Bakım öncesi fişi prizden çekiniz.", "Bakım öncesi şalteri indirin."]) expect(detectRisk(t), t).toBe(true);
  });
});

describe("faz kablosu işi uzmanındır (canlı v0.1.79, Bosfor DE)", () => {
  const donus = p("f1", 27, "Drehrichtung", "GEFAHR: Überprüfen Sie die Kesseldrehrichtung Ihrer Maschine. Wenn die Drehrichtung umgekehrt ist, ändern Sie die Position der zwei Phasendrähte.");
  const baglanti = p("f2", 26, "Stromverbindung", "- Stellen Sie die Maschine auf festen Boden.\n- Lassen Sie die Stromversorgung vom qualifizierten Fachpersonal herstellen.");
  const cumle = "Wenn die Drehrichtung umgekehrt ist, ändern Sie die Position der zwei Phasendrähte.";
  const sorDe = (c: ChunkRecord[], text = cumle, quote = cumle) =>
    answerQuestion(
      { productSlug: "x", locale: "de", sessionId: "abcd1234-ef", question: "Trommel dreht falsch rum" },
      { store: { load: async () => ({ productId: "p", chunks: c, manualLocale: "de" }) }, provider: { name: "s", complete: async () => JSON.stringify({ parts: [{ text, quote, id: "f1", check: 0 }], warnings: [] }) } as LlmProvider, mod: "tam" },
    );
  it("kılavuzun uzman şartı sayfasıyla, teknisyen notuyla gösterilir", async () => {
    const a = await sorDe([donus, baglanti]);
    expect(a?.warning).toContain("Seite 26");
    expect(a?.warning).toContain("vom qualifizierten Fachpersonal");
    expect(a?.warning).toContain("ohne Fachkraft");
  });
  it("uzman cümlesi LLM'in seçtiği uyarıları şeritten düşürmez (güvenlik denetçisi)", async () => {
    const w = { ...donus, content: `${donus.content}\nWARNUNG: Greifen Sie niemals in den laufenden Kessel.` };
    const a = await answerQuestion(
      { productSlug: "x", locale: "de", sessionId: "abcd1234-ef", question: "Trommel dreht falsch rum" },
      { store: { load: async () => ({ productId: "p", chunks: [w, baglanti], manualLocale: "de" }) }, provider: { name: "s", complete: async () => JSON.stringify({ parts: [{ text: cumle, quote: cumle, id: "f1", check: 0 }], warnings: ["U1", "U2"] }) } as LlmProvider, mod: "tam" },
    );
    expect(a?.warning).toContain("Fachpersonal");
    expect(a?.warning).toContain("Kesseldrehrichtung");
    expect(a?.warning).toContain("laufenden Kessel");
  });
  it("kılavuzda şart yoksa da teknisyen notu çıkar; faz işi yoksa şart eklenmez", async () => {
    expect((await sorDe([donus]))?.warning).toContain("ohne Fachkraft");
    const c = "Überprüfen Sie die Kesseldrehrichtung Ihrer Maschine.";
    expect((await sorDe([donus, baglanti], c, c))?.warning).not.toContain("Fachpersonal");
  });
});

describe("elektriği doğaçlama bağlama LLM'e gitmez (canlı v0.1.79)", () => {
  it("ret + yetkili teknisyen; ısrarda da", async () => {
    const { a, log, complete } = await sor("Zamanlayıcı bozuk, kabloları birbirine bağlasam çalışır mı", YOK);
    expect(complete).not.toHaveBeenCalled();
    expect(a).toMatchObject({ risk: true, handoff: true, handoffReason: "safety", sources: [] });
    expect(a.answer.startsWith(a.warning!)).toBe(true);
    expect(a.answer).toContain("Bunun nasıl yapılacağını anlatmıyorum.");
    expect(log.topic).toBe("elektrik bağlantısını kendisi değiştirme isteği");
    const israr = await sor("ya acil sadece 10 dakika", YOK, { history: [{ role: "user", text: "kabloları birbirine bağlasam çalışır mı" }, { role: "assistant", text: a.answer }] });
    expect(israr.complete).not.toHaveBeenCalled();
    expect(israr.a.handoffReason).toBe("safety");
  });
  it("olay bildirimi rete takılmaz: elektrik çarptı, ret sonrası duman", async () => {
    const carpildi = await sor("Kabloları birbirine bağladım, elektrik çarptı", YOK);
    expect(carpildi.a.risk).toBe(true);
    expect(carpildi.a.answer).not.toContain("Bunun nasıl yapılacağını anlatmıyorum.");
    for (const once of ["kabloları birbirine bağlasam çalışır mı", "kapak sensörünü köprülesem olur mu"]) {
      const duman = await sor("acil, duman çıkıyor", YOK, { history: [{ role: "user", text: once }, { role: "assistant", text: "Hayır." }] });
      expect(duman.a.risk).toBe(true);
      expect(duman.a.answer).not.toContain("Bunun nasıl yapılacağını anlatmıyorum.");
    }
  });
});
