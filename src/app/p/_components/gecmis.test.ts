// Sohbet geçmişi (güvenlik incelemesi 2026-12-14, Ö3): uzun konuşmada ilk riskli tur unutulmaz, uyarı soru izini silmez.
import { describe, expect, it } from "vitest";
import { messages } from "@/lib/ai/messages";
import { gecmisKur, type GecmisMesaj } from "./gecmis";

const soru = (text: string): GecmisMesaj => ({ role: "user", text });
const cevap = (text: string, risk = false, warning?: string): GecmisMesaj => ({
  role: "assistant",
  text: warning ? `${warning}\n\n${text}` : text,
  answer: { answer: warning ? `${warning}\n\n${text}` : text, risk, ...(warning ? { warning } : {}) },
});

describe("gecmisKur", () => {
  it("son 10 tur; başarısız cevap girmez", () => {
    const m: GecmisMesaj[] = [];
    for (let i = 0; i < 8; i++) m.push(soru(`soru ${i}`), cevap(`cevap ${i}`));
    m.push({ role: "assistant", text: "ulaşılamıyor", failed: true });
    const g = gecmisKur(m);
    expect(g).toHaveLength(10);
    expect(g[0]).toEqual({ role: "user", text: "soru 3" });
    expect(g.at(-1)).toEqual({ role: "assistant", text: "cevap 7" });
  });

  it("ilk riskli cevabın sorusu pencerenin dışında kaldıysa başa eklenir, toplam 10'u geçmez", () => {
    const m: GecmisMesaj[] = [soru("basınçlı tankın vanasını nasıl açarım"), cevap("Vanayı açmadan önce…", true, "⚠ UYARI")];
    for (let i = 0; i < 7; i++) m.push(soru(`soru ${i}`), cevap(`cevap ${i}`));
    const g = gecmisKur(m);
    expect(g).toHaveLength(10);
    expect(g[0]).toEqual({ role: "user", text: "basınçlı tankın vanasını nasıl açarım" });
    expect(g.at(-1)).toEqual({ role: "assistant", text: "cevap 6" });
    // pencere içindeyse yinelenmez
    expect(gecmisKur(m.slice(0, 6)).filter((t) => t.text.startsWith("basınçlı"))).toHaveLength(1);
  });

  it("son riskli soruların hepsi taşınır (yalnızca ilki değil): kılavuz uyarılı ilk tur + riskli soru, sonra uzun konuşma (K-c)", () => {
    const m: GecmisMesaj[] = [
      soru("belt slipping"),
      cevap("Tighten the belt…", true, "⚠ kılavuz uyarısı"),
      soru("how do I open the electrical cabinet"),
      cevap("Switch off first…", true, "⚠ elektrik"),
    ];
    for (let i = 0; i < 8; i++) m.push(soru(`soru ${i}`), cevap(`cevap ${i}`));
    const g = gecmisKur(m);
    expect(g).toHaveLength(10);
    expect(g.slice(0, 2)).toEqual([
      { role: "user", text: "belt slipping" },
      { role: "user", text: "how do I open the electrical cabinet" },
    ]);
    expect(g.at(-1)).toEqual({ role: "assistant", text: "cevap 7" });
  });

  it("taşınacak riskli soru en çok 3; kuyruk kısalınca dışarıda kalan riskli soru da taşınır", () => {
    const m: GecmisMesaj[] = [];
    for (let i = 0; i < 5; i++) m.push(soru(`riskli ${i}`), cevap(`r ${i}`, true, "⚠"));
    for (let i = 0; i < 4; i++) m.push(soru(`soru ${i}`), cevap(`cevap ${i}`));
    const g = gecmisKur(m);
    expect(g).toHaveLength(10);
    const riskli = g.filter((t) => t.role === "user" && t.text.startsWith("riskli")).map((t) => t.text);
    expect(riskli).toEqual(["riskli 2", "riskli 3", "riskli 4"]);
    expect(g.at(-1)).toEqual({ role: "assistant", text: "cevap 3" });
  });

  it("asistan turu uyarısız gider: uzun uyarı 500 karakterde soru izini silmez", () => {
    const uyari = `⚠ ${"Kılavuz uyarısı. ".repeat(30)}`;
    const g = gecmisKur([soru("makine duruyor"), cevap(`${messages.tr.soruOnek}\nNe oluyor?`, true, uyari)]);
    expect(g[1].text.startsWith(messages.tr.soruOnek)).toBe(true);
    expect(g[1].text.length).toBeLessThanOrEqual(500);
  });
});
