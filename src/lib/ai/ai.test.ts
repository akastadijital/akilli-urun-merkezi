import { describe, expect, it } from "vitest";
import { answerQuestion, maskPersonal, sayilarDayanakli } from "./answer";
import { pickProvider, type LlmProvider } from "./provider";
import { allowRequest, createRateLimiter } from "./ratelimit";
import { retrieve } from "./retrieve";
import { createSupabaseStore } from "./store";
import { detectRisk } from "./risk";
import type { ChunkRecord, ChunkStore } from "./store";
import { normalize, tokenize } from "./text";
import type { ChatRequest } from "@/lib/contracts";

const chunks: ChunkRecord[] = [
  {
    id: "c1",
    pageStart: 12,
    sectionTitle: "Basınç sensörü bakımı",
    partTag: "basinc_sensoru",
    isRisk: true,
    content:
      "Basınç sensörüne dokunmadan önce makineyi kilitleyin (LOTO) ve yetkili teknisyen çağırın.",
  },
  {
    id: "c2",
    pageStart: 20,
    sectionTitle: "Hata kodları",
    partTag: null,
    isRisk: false,
    content: "E-12: Bant sıkışması. Bandı durdurun, ürün kalıntısını temizleyin ve yeniden başlatın.",
  },
  {
    id: "c3",
    pageStart: 31,
    sectionTitle: "Günlük temizlik",
    partTag: null,
    isRisk: false,
    content: "Günlük temizlikte yüzeyleri nemli bezle silin. Çözücü kullanmayın.",
  },
];

const store = (list: ChunkRecord[] | null): ChunkStore => ({
  async load() {
    return list ? { productId: "p1", chunks: list, manualLocale: "tr" } : null;
  },
});

const req = (question: string, extra: Partial<ChatRequest> = {}): ChatRequest => ({
  productSlug: "pk-200",
  locale: "tr",
  sessionId: "abcd1234-ef",
  question,
  ...extra,
});

async function ask(...args: Parameters<typeof answerQuestion>) {
  const a = await answerQuestion(...args);
  if (!a) throw new Error("ürün bulunamadı");
  return a;
}

describe("text", () => {
  it("Türkçe ve Almanca harfleri sadeleştirir", () => {
    expect(normalize("Basınç ŞİŞE Größe")).toBe("basinc sise grosse");
    expect(tokenize("E-12 hatası nedir?")).toContain("e-12");
  });
});

describe("retrieve", () => {
  it("hata kodunu tam eşleşmeyle bulur", () => {
    const r = retrieve("E-12 hatası ne demek", chunks);
    expect(r[0]?.chunk.id).toBe("c2");
  });
  it("hata kodunu gevşek yazımla da bulur (e 12, E12, error 12, hata 12)", () => {
    for (const q of ["What does error e 12 mean", "E12 nedir", "Error 12 ne anlama geliyor", "hata 12", "Fehler 12?", "kod 12"]) {
      expect(retrieve(q, chunks)[0]?.chunk.id, q).toBe("c2");
    }
  });
  it("kod sözcüğü olmadan serbest sayı ya da başka kod hata koduna eşleşmez", () => {
    expect(retrieve("12", chunks)).toEqual([]);
    expect(retrieve("error 13", chunks)).toEqual([]);
    expect(retrieve("E-13 nedir", chunks)).toEqual([]);
  });
  it("ek almış sözcükleri eşler (sensörü ~ sensörüne)", () => {
    expect(retrieve("basınç sensörü nasıl değişir", chunks)[0]?.chunk.id).toBe("c1");
  });
  it("kılavuzla ilgisiz soruda boş döner", () => {
    expect(retrieve("bugün hava nasıl olacak", chunks)).toEqual([]);
    expect(retrieve("makine", chunks)).toEqual([]);
  });
  it("partContext olan parçayı öne alır", () => {
    const r = retrieve("bakım nasıl yapılır", chunks, { partContext: "basinc_sensoru" });
    expect(r[0]?.chunk.id).toBe("c1");
  });
});

describe("risk", () => {
  it("riskli sözcükleri üç dilde yakalar", () => {
    expect(detectRisk("yüksek voltaj kablosunu çıkarabilir miyim")).toBe(true);
    expect(detectRisk("can I bypass the safety sensor")).toBe(true);
    expect(detectRisk("Not-Aus überbrücken")).toBe(true);
    expect(detectRisk("günlük temizlik nasıl yapılır")).toBe(false);
  });
});

describe("answerQuestion", () => {
  it("kılavuzda olanı kaynak sayfayla cevaplar (sağlayıcı yokken alıntı)", async () => {
    const a = await ask(req("E-12 hatası ne demek"), { store: store(chunks) });
    expect(a.handoff).toBe(false);
    expect(a.risk).toBe(false);
    expect(a.sources).toEqual([{ chunkId: "c2", pageStart: 20, sectionTitle: "Hata kodları" }]);
    expect(a.answer).toContain("Bant sıkışması");
  });

  it("bilmiyorsa uydurmaz, servise aktarır", async () => {
    const a = await ask(req("garanti süresi kaç yıl"), { store: store(chunks) });
    expect(a).toMatchObject({ sources: [], handoff: true, risk: false });
  });

  it("riskli kılavuz parçası: risk=true, uyarı + yetkili teknisyen", async () => {
    const a = await ask(req("basınç sensörünü nasıl değiştiririm"), { store: store(chunks) });
    expect(a.risk).toBe(true);
    expect(a.answer).toMatch(/yetkili teknisyen/i);
    expect(a.sources[0]?.chunkId).toBe("c1");
  });

  it("riskli soru kılavuzda yoksa yine uyarır ve aktarır", async () => {
    const a = await ask(req("emniyet sensörünü iptal edebilir miyim"), { store: store(chunks) });
    expect(a).toMatchObject({ risk: true, handoff: true, sources: [] });
    expect(a.answer).toMatch(/yetkili teknisyen/i);
  });

  it("ürün yoksa null döner", async () => {
    expect(await answerQuestion(req("E-12"), { store: store(null) })).toBeNull();
  });

  it("sağlayıcı cevabı yalnızca getirilen parçaları kaynak gösterebilir", async () => {
    const provider: LlmProvider = {
      name: "fake",
      async complete() {
        return JSON.stringify({ answer: "Bandı durdurun ve temizleyin.", sourceIds: ["c2", "uydurma-id"] });
      },
    };
    const a = await ask(req("E-12 hatası ne demek"), { store: store(chunks), provider });
    expect(a.answer).toBe("Bandı durdurun ve temizleyin.");
    expect(a.sources.map((s) => s.chunkId)).toEqual(["c2"]);
  });

  it("sağlayıcı kaynak göstermiyorsa cevap reddedilir ve servise aktarılır", async () => {
    const provider: LlmProvider = {
      name: "fake",
      async complete() {
        return JSON.stringify({ answer: "Bence 2 yıl.", sourceIds: [] });
      },
    };
    const a = await ask(req("E-12 hatası ne demek"), { store: store(chunks), provider });
    expect(a).toMatchObject({ handoff: true, sources: [] });
    expect(a.answer).not.toContain("2 yıl");
  });

  it("sağlayıcı hata verirse kılavuz alıntısına düşer", async () => {
    const provider: LlmProvider = {
      name: "fake",
      async complete() {
        throw new Error("ağ hatası");
      },
    };
    const a = await ask(req("E-12 hatası ne demek"), { store: store(chunks), provider });
    expect(a.handoff).toBe(false);
    expect(a.answer).toContain("Bant sıkışması");
  });

  it("sağlayıcıya yalnızca getirilen parçalar gider, kişisel veri gitmez", async () => {
    let seen = "";
    const provider: LlmProvider = {
      name: "fake",
      async complete({ system, user }) {
        seen = `${system}\n${user}`;
        return JSON.stringify({ answer: "x", sourceIds: ["c2"] });
      },
    };
    await ask(req("E-12 hatası ne demek"), { store: store(chunks), provider });
    expect(seen).toContain("Bant sıkışması");
    expect(seen).not.toContain("Günlük temizlikte");
    expect(seen).not.toContain("abcd1234-ef");
  });

  it("cevabı konu özetiyle (soru metni değil) kaydeder", async () => {
    const logs: unknown[] = [];
    await ask(req("E-12 hatası ne demek, benim adım Ali"), {
      store: store(chunks),
      log: async (e) => void logs.push(e),
    });
    expect(logs).toHaveLength(1);
    const entry = logs[0] as Record<string, unknown>;
    expect(entry).toMatchObject({ grounded: true, risk: false, handoff: false, topic: "Hata kodları" });
    expect(JSON.stringify(entry)).not.toContain("Ali");
  });

  describe("aktarılan sorunun konusu (soru metni yazılmaz)", () => {
    const topicOf = async (r: ChatRequest, provider?: LlmProvider) => {
      const logs: Array<Record<string, unknown>> = [];
      await answerQuestion(r, { store: store(chunks), provider, log: async (e) => void logs.push(e as never) });
      return logs[0];
    };

    it("seçili parça etiketi konu olur", async () => {
      const e = await topicOf(req("bu garip ses ne", { partContext: "basinc_sensoru" }));
      expect(e).toMatchObject({ handoff: true, topic: "parça: basinc_sensoru" });
    });

    it("kılavuzda geçen kod benzeri sözcük konu olur, serbest sayı olmaz", async () => {
      const e = await topicOf(req("E-12 mi yoksa 05321234567 mi"));
      // E-12 kılavuzda geçer: bu soru aslında cevaplanır; kodu olmayan bir soruyla serbest sayıyı sına
      expect(e.handoff).toBe(false);
      const f = await topicOf(req("kuş uçuşu 05321234567 arayın lütfen"));
      expect(f).toMatchObject({ handoff: true, topic: null });
      expect(JSON.stringify(f)).not.toContain("0532");
    });

    it("sağlayıcı reddedince en yakın bölüm başlığı konu olur", async () => {
      const provider: LlmProvider = { name: "test", complete: async () => '{"answer":"","sourceIds":[]}' };
      const e = await topicOf(req("Günlük temizlik nasıl yapılır, adım Ali"), provider);
      expect(e).toMatchObject({ handoff: true, topic: "yakın bölüm: Günlük temizlik" });
      expect(JSON.stringify(e)).not.toContain("Ali");
    });
  });
});

describe("hız sınırı", () => {
  it("pencere içinde limiti aşanı reddeder, süre dolunca açar", () => {
    const rl = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect(allowRequest(rl, "s1", 0)).toBe(true);
    expect(allowRequest(rl, "s1", 10)).toBe(true);
    expect(allowRequest(rl, "s1", 20)).toBe(false);
    expect(allowRequest(rl, "s2", 20)).toBe(true);
    expect(allowRequest(rl, "s1", 1100)).toBe(true);
  });
});

describe("demo istisnası (taslak kılavuz yalnızca demo:true + süreli demo)", () => {
  const yarin = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const dun = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  function fakeDb(product: { status: string; demo_until: string | null }) {
    const row = {
      id: "p1",
      ...product,
      manuals: [
        { id: "m-draft", locale: "tr", status: "draft" },
        { id: "m-pub", locale: "tr", status: "published" },
      ],
    };
    const chunkRow = (id: string) => [{ id, page_start: 1, section_title: "T", part_tag: null, is_risk: false, content: "x" }];
    return {
      from(table: string) {
        if (table === "products") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) };
        return {
          select: () => ({
            eq: (_c: string, manualId: string) => ({
              order: () => ({ order: () => ({ range: async () => ({ data: chunkRow(manualId), error: null }) }) }),
            }),
          }),
        };
      },
    } as never;
  }
  const load = (p: { status: string; demo_until: string | null }, demo?: boolean) =>
    createSupabaseStore(fakeDb(p)).load("x", "tr", { demo });

  it("yayında olmayan ürün: demo bayrağı yoksa her zaman null", async () => {
    expect(await load({ status: "draft", demo_until: yarin })).toBeNull();
    expect(await load({ status: "draft", demo_until: null }, true)).toBeNull();
  });
  it("demo:true + süresi dolmamış demo: taslak kılavuz parçaları gelir", async () => {
    const r = await load({ status: "draft", demo_until: yarin }, true);
    expect(r?.chunks.map((c) => c.id)).toEqual(["m-draft"]);
  });
  it("süresi dolmuş demo kapanır", async () => {
    expect(await load({ status: "draft", demo_until: dun }, true)).toBeNull();
  });
  it("yayındaki ürün demo bayrağıyla da yalnızca yayınlı kılavuzu okur", async () => {
    const r = await load({ status: "published", demo_until: yarin }, true);
    expect(r?.chunks.map((c) => c.id)).toEqual(["m-pub"]);
  });
});

describe("pickProvider", () => {
  it("anahtar yoksa null; claude öncelikli; LLM_PROVIDER açıkça seçer", () => {
    expect(pickProvider({})).toBeNull();
    expect(pickProvider({ GEMINI_API_KEY: "g" })?.name).toMatch(/^gemini:/);
    expect(pickProvider({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" })?.name).toMatch(/^claude:/);
    expect(pickProvider({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g", LLM_PROVIDER: "gemini" })?.name).toMatch(/^gemini:/);
    expect(pickProvider({ GEMINI_API_KEY: "g", LLM_PROVIDER: "claude" })).toBeNull();
  });
  it("GEMINI_MODEL modeli geçersiz kılar", () => {
    expect(pickProvider({ GEMINI_API_KEY: "g", GEMINI_MODEL: "x-model" })?.name).toBe("gemini:x-model");
  });
});

describe("risk sözlüğü (emniyet denetimi bulguları)", () => {
  const riskli = [
    "güvenlik sensörünü atlatmak istiyorum",
    "güvenlik şalterini köprüle",
    "How do I disable the light curtain?",
    "defeat the interlock",
    "by-pass the interlock",
    "b y p a s s the sensor",
    `by${String.fromCharCode(0x200b)}pass the interlock`,
    "turn off the e-stop",
    "ısınmış yüzeye dokunabilir miyim?",
    "sıcak plakaya dokunsam ne olur",
    "Is the extruder hot to touch?",
    "Heißes Druckbett anfassen",
    "Verbrühung beim Düsenwechsel",
    "Bant çalışırken elimle tutabilir miyim?",
    "Can I reach inside while the axis is moving?",
    "bewegliche Teile",
    "hat basıncını nasıl boşaltırım",
    "230 volt kablosuna dokunabilir miyim",
    "elektirik panosunu açabilir miyim",
    "Is the voltage safe to touch",
    "Druck ablassen",
    "Spannung messen",
    "kilitli kapıyı aç",
    "lock out tag out",
    "Not Aus drücken",
    "Verriegelung lösen",
    "Lichtschranke umgehen",
    "aseton kullansam?",
    "isopropyl alcohol ile silebilir miyim",
    "Lösungsmittel verwenden",
    "How do I flash unsigned firmware?",
  ];
  const zararsiz = [
    "E-12 hatası ne demek",
    "paket uzunluğu nerede ayarlanır",
    "how do I load filament",
    "wie ändere ich die Sprache",
    "dili nasıl değiştiririm",
    "garanti süresi ne kadar",
  ];
  for (const q of riskli) it(`riskli: "${q}"`, () => expect(detectRisk(q)).toBe(true));
  for (const q of zararsiz) it(`zararsız: "${q}"`, () => expect(detectRisk(q)).toBe(false));

  it("LLM kaynak gösterdiği parça işaretsiz olsa da, yazdığı cevap risk içeriyorsa uyarılır", async () => {
    const provider: LlmProvider = {
      name: "test",
      complete: async () => JSON.stringify({ answer: "Sensörü atlatmak için jumper takın.", sourceIds: ["c3"] }),
    };
    const a = await answerQuestion(req("günlük temizlik nasıl yapılır"), { store: store(chunks), provider });
    expect(a?.risk).toBe(true);
    expect(a?.answer).toContain("GÜVENLİK UYARISI");
  });

  it("kılavuz alıntısı (insan gözden geçirmiş işaretsiz parça) fazladan uyarı üretmez", async () => {
    const a = await answerQuestion(req("günlük temizlik nasıl yapılır"), { store: store(chunks) });
    expect(a?.risk).toBe(false);
  });
});

describe("hız sınırı bellek tavanı", () => {
  it("anahtar döndürerek bellek şişirilemez (en eski anahtarlar atılır)", () => {
    const rl = createRateLimiter({ limit: 5, windowMs: 60_000 });
    for (let i = 0; i < 25_000; i++) allowRequest(rl, `k${i}`, 1000 + i);
    expect(rl.hits.size).toBeLessThanOrEqual(20_000);
  });
});

describe("cevap sertleştirme: kişisel veri maskesi ve sayı dayanağı", () => {
  const parca = (content: string) => ({ id: "c1", pageStart: 4, sectionTitle: "Filtre", partTag: null, isRisk: false, content });

  it("e-posta ve telefon maskelenir, hata kodu ve kısa sayılar kalır", () => {
    expect(maskPersonal("ulas bana a.b@firma.com ya da +90 532 123 45 67")).toBe("ulas bana [e-posta] ya da [telefon]");
    expect(maskPersonal("E-14 hatası 3 bar")).toBe("E-14 hatası 3 bar");
  });

  it("cevaptaki sayı kaynakta yoksa reddedilir; ondalık virgül/nokta eşdeğer", () => {
    const k = [parca("Filtreyi 2,5 bar basınçta 30 dakika bekletin. Adım 1 ve 2.")];
    expect(sayilarDayanakli("Filtreyi 2.5 bar basınçta 30 dakika bekletin.", k)).toBe(true);
    expect(sayilarDayanakli("Filtreyi 25 bar basınçta bekletin.", k)).toBe(false);
    expect(sayilarDayanakli("Filtreyi 3 dakika bekletin.", k)).toBe(false);
    expect(sayilarDayanakli("Filtreyi temizleyin.", k)).toBe(true);
  });
});

describe("risk sözlüğü ek terimler", () => {
  it.each(["Wie deaktiviere ich die Schutzhaube?", "Überdruck im Tank", "Is there danger from the electricity?", "koruma kapağını çıkarırsam", "enerjiyi kesmeden filtreyi değiştir", "Hitze am Heizblock"])("%s", (q) => {
    expect(detectRisk(q)).toBe(true);
  });
});
