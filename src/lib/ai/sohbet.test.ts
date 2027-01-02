import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { messages } from "./messages";
import type { LlmProvider } from "./provider";
import { sohbetCumlesi, type SohbetTuru } from "./sohbet";
import type { ChunkRecord, ChunkStore } from "./store";
import type { ChatRequest } from "@/lib/contracts";

describe("sohbetCumlesi: tanınanlar (ihracat dilleri)", () => {
  const ornek: [string, SohbetTuru][] = [
    // tr
    ["merhaba", "selam"], ["Merhabaaa!!", "selam"], ["selam", "selam"], ["slm", "selam"], ["sa", "selam"],
    ["selamün aleyküm", "selam"], ["günaydın", "selam"], ["iyi günler", "selam"], ["kolay gelsin", "selam"],
    ["merhaba nasılsın", "hal"], ["naber", "hal"], ["teşekkürler", "tesekkur"], ["çok teşekkür ederim", "tesekkur"],
    ["sağ ol", "tesekkur"], ["sagol", "tesekkur"], ["eyvallah", "tesekkur"], ["tşk", "tesekkur"],
    ["görüşürüz", "veda"], ["hoşça kal", "veda"], ["iyi çalışmalar", "veda"], ["tamam", "onay"], ["tmm", "onay"],
    ["anladım", "onay"], ["kimsin", "tanit"], ["yardım", "tanit"], ["merhaba asistan", "selam"],
    ["tamam teşekkürler", "tesekkur"], ["süper sağ ol görüşürüz", "veda"],
    // en
    ["hi", "selam"], ["Hello there", "selam"], ["hey!", "selam"], ["good morning", "selam"], ["how are you?", "hal"],
    ["thanks", "tesekkur"], ["Thank you very much!", "tesekkur"], ["thx", "tesekkur"], ["thanks again", "tesekkur"],
    ["bye", "veda"], ["see you later", "veda"], ["ok", "onay"], ["okay", "onay"], ["got it", "onay"],
    ["who are you", "tanit"], ["help", "tanit"], ["are you a bot?", "tanit"], ["ok thanks bye", "veda"],
    // de
    ["Hallo", "selam"], ["guten Tag", "selam"], ["Grüß Gott", "selam"], ["moin", "selam"], ["wie geht's?", "hal"],
    ["danke", "tesekkur"], ["Vielen Dank!", "tesekkur"], ["danke schön", "tesekkur"], ["tschüss", "veda"],
    ["auf Wiedersehen", "veda"], ["alles klar", "onay"], ["Hilfe", "tanit"],
    // fr, es, it, pt, nl
    ["bonjour", "selam"], ["merci beaucoup", "tesekkur"], ["au revoir", "veda"], ["hola", "selam"],
    ["muchas gracias", "tesekkur"], ["adiós", "veda"], ["ciao", "selam"], ["grazie mille", "tesekkur"],
    ["obrigado", "tesekkur"], ["bom dia", "selam"], ["dank je", "tesekkur"], ["goedemorgen", "selam"],
    // pl, cs, hu, ro, sr/hr, sv, fi
    ["dzień dobry", "selam"], ["dziękuję", "tesekkur"], ["děkuji", "tesekkur"], ["köszönöm", "tesekkur"],
    ["mulțumesc", "tesekkur"], ["hvala", "tesekkur"], ["tack så mycket", "tesekkur"], ["kiitos", "tesekkur"],
    // ru, uk, bg, el
    ["Привет", "selam"], ["здравствуйте", "selam"], ["спасибо", "tesekkur"], ["до свидания", "veda"],
    ["дякую", "tesekkur"], ["благодаря", "tesekkur"], ["γεια σας", "selam"], ["ευχαριστώ", "tesekkur"],
    // ar, fa, he, az
    ["مرحبا", "selam"], ["السلام عليكم", "selam"], ["شكرا", "tesekkur"], ["ممنون", "tesekkur"], ["שלום", "selam"],
    ["salam", "selam"], ["təşəkkür edirəm", "tesekkur"],
    // zh, ja, ko, id, vi, hi, th
    ["你好", "selam"], ["谢谢", "tesekkur"], ["你好谢谢", "tesekkur"], ["こんにちは", "selam"],
    ["ありがとうございます", "tesekkur"], ["안녕하세요", "selam"], ["감사합니다", "tesekkur"], ["terima kasih", "tesekkur"],
    ["cảm ơn", "tesekkur"], ["नमस्ते", "selam"], ["ขอบคุณ", "tesekkur"],
    // yalnız simge
    ["👍", "onay"], ["🙏", "onay"],
  ];
  for (const [metin, tur] of ornek) {
    it(`${metin} -> ${tur}`, () => expect(sohbetCumlesi(metin)).toBe(tur));
  }
});

describe("sohbetCumlesi: asistana gidenler (gerçek soru asla kaçmaz)", () => {
  const sorular = [
    "merhaba, makine E-12 veriyor",
    "hi, the belt is loose",
    "Hallo, die Maschine piept",
    "thanks, but it still beeps",
    "teşekkürler ama hâlâ ötüyor",
    "help me replace the fuse",
    "yardım, bant sıkıştı",
    "E-12",
    "ok 3",
    "evet",
    "hayır",
    "yes",
    "no",
    "bot",
    "please",
    "lütfen",
    "",
    "?",
    "how do I clean it",
    "thank you for purchasing the printer, how do I calibrate",
    "hilfe die Nadel ist abgebrochen",
    "bonjour la machine ne démarre pas",
    "привет не включается",
    "merhaba ".repeat(12),
  ];
  for (const q of sorular) it(JSON.stringify(q.slice(0, 40)), () => expect(sohbetCumlesi(q)).toBeNull());
});

const chunks: ChunkRecord[] = [
  { id: "c1", pageStart: 12, sectionTitle: "Basınç sensörü bakımı", partTag: "basinc_sensoru", isRisk: true,
    content: "Basınç sensörüne dokunmadan önce makineyi kilitleyin (LOTO) ve yetkili teknisyen çağırın." },
  { id: "c2", pageStart: 20, sectionTitle: "Hata kodları", partTag: null, isRisk: false,
    content: "E-12: Bant sıkışması. Bandı durdurun, ürün kalıntısını temizleyin ve yeniden başlatın." },
];
const store: ChunkStore = { load: async () => ({ productId: "p1", chunks, manualLocale: "tr" }) };
const req = (question: string, extra: Partial<ChatRequest> = {}): ChatRequest => ({
  productSlug: "pk-200", locale: "tr", sessionId: "abcd1234-ef", question, ...extra,
});

describe("answerQuestion: sohbet cümlesi", () => {
  it("LLM çağrılmaz, aranmaz, servise aktarılmaz, kayıt yazılmaz; sayfa dilinde sabit cevap", async () => {
    let cagri = 0;
    const provider: LlmProvider = { name: "sayac", complete: async () => (cagri++, "{}") };
    const logs: unknown[] = [];
    for (const [q, locale, tur] of [
      ["merhaba", "tr", "selam"], ["thanks!", "en", "tesekkur"], ["tschüss", "de", "veda"], ["спасибо", "tr", "tesekkur"],
    ] as const) {
      const a = (await answerQuestion(req(q, { locale }), { store, provider, log: async (e) => void logs.push(e) }))!;
      expect(a.answer).toBe(messages[locale].sohbet[tur]);
      expect(a).toMatchObject({ sources: [], handoff: false, risk: false });
      expect(a.warning).toBeUndefined();
    }
    expect(cagri).toBe(0);
    expect(logs).toEqual([]);
  });

  it("konuşmada önceden risk geçtiyse uyarı yine başta (risk her turda)", async () => {
    const a = (await answerQuestion(
      req("teşekkürler", { history: [{ role: "user", text: "basınç sensörünü nasıl sökerim" }] }),
      { store },
    ))!;
    expect(a.risk).toBe(true);
    expect(a.warning).toBeTruthy();
    expect(a.answer.startsWith(a.warning!)).toBe(true);
    expect(a.answer.endsWith(messages.tr.sohbet.tesekkur)).toBe(true);
  });

  it("selam + gerçek soru normal yoldan cevaplanır", async () => {
    const a = (await answerQuestion(req("merhaba, E-12 hatası veriyor"), { store }))!;
    expect(a.sources.map((s) => s.pageStart)).toEqual([20]);
  });
});

describe("depodaki gerçek test sorularının hiçbiri sohbet sayılmaz", async () => {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const dosyalar: string[] = [];
  const gez = (d: string) => {
    for (const ad of readdirSync(d)) {
      const y = join(d, ad);
      if (statSync(y).isDirectory()) gez(y);
      else if (/^test-sorulari.*\.json$/.test(ad) && !ad.includes("-kapali.")) dosyalar.push(y);
    }
  };
  gez("musteriler");
  it(`${dosyalar.length} dosya`, () => {
    expect(dosyalar.length).toBeGreaterThan(5);
    const yakalanan: string[] = [];
    for (const f of dosyalar) {
      const veri = JSON.parse(readFileSync(f, "utf8")) as { soru: string; handoff?: boolean }[] | { sorular: { soru: string }[] };
      const liste = Array.isArray(veri) ? veri : veri.sorular;
      for (const q of liste) if (sohbetCumlesi(q.soru)) yakalanan.push(`${f}: ${q.soru}`);
    }
    expect(yakalanan).toEqual([]);
  });
});
