import { describe, expect, it, vi } from "vitest";
import { ButceAsildi, gunlukLimitOku, onbelleksizCalistir, VARSAYILAN_GUNLUK_LIMIT, withBudget } from "./butce";
import { pickProvider, type LlmProvider } from "./provider";

function sahte(): LlmProvider & { cagri: ReturnType<typeof vi.fn> } {
  const cagri = vi.fn(async ({ user }: { system: string; user: string }) => `cevap:${user}`);
  return { name: "sahte", complete: cagri, cagri };
}

describe("withBudget", () => {
  it("ölçüm kipinde (onbelleksizCalistir) önbellek okunmaz; dışında okunur", async () => {
    const s = sahte();
    const p = withBudget(s, { gunlukLimit: 10 });
    await p.complete({ system: "s", user: "1" });
    await p.complete({ system: "s", user: "1" });
    expect(s.cagri).toHaveBeenCalledTimes(1);
    await onbelleksizCalistir(() => p.complete({ system: "s", user: "1" }));
    await onbelleksizCalistir(() => p.complete({ system: "s", user: "1" }));
    expect(s.cagri).toHaveBeenCalledTimes(3);
  });

  it("limit dolunca gerçek sağlayıcıyı çağırmadan ButceAsildi fırlatır", async () => {
    const s = sahte();
    const p = withBudget(s, { gunlukLimit: 2, onbellek: false });
    await p.complete({ system: "s", user: "1" });
    await p.complete({ system: "s", user: "2" });
    await expect(p.complete({ system: "s", user: "3" })).rejects.toBeInstanceOf(ButceAsildi);
    expect(s.cagri).toHaveBeenCalledTimes(2);
  });

  it("eşzamanlı çağrılarda tavan aşılmaz", async () => {
    const s = sahte();
    const p = withBudget(s, { gunlukLimit: 3, onbellek: false });
    const sonuc = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => p.complete({ system: "s", user: String(i) })));
    expect(sonuc.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(s.cagri).toHaveBeenCalledTimes(3);
  });

  it("gün değişince sayaç sıfırlanır", async () => {
    const s = sahte();
    let t = Date.parse("2026-12-09T10:00:00Z");
    const p = withBudget(s, { gunlukLimit: 1, onbellek: false, now: () => t });
    await p.complete({ system: "s", user: "a" });
    await expect(p.complete({ system: "s", user: "b" })).rejects.toBeInstanceOf(ButceAsildi);
    t = Date.parse("2026-12-10T00:00:01Z");
    await expect(p.complete({ system: "s", user: "b" })).resolves.toBe("cevap:b");
  });

  it("aynı girdi önbellekten döner ve limiti harcamaz; süre dolunca yeniden sorar", async () => {
    const s = sahte();
    let t = 1_000_000;
    const p = withBudget(s, { gunlukLimit: 1, now: () => t });
    await p.complete({ system: "s", user: "q" });
    await p.complete({ system: "s", user: "q" });
    expect(s.cagri).toHaveBeenCalledTimes(1);
    expect(p.durum().sayac).toBe(1);
    t += 7 * 60 * 60_000;
    await expect(p.complete({ system: "s", user: "q" })).rejects.toBeInstanceOf(ButceAsildi);
  });

  it("sağlayıcı hata verirse cevap önbelleğe girmez", async () => {
    const hata = vi.fn().mockRejectedValueOnce(new Error("503")).mockResolvedValueOnce("tamam");
    const p = withBudget({ name: "x", complete: hata }, { gunlukLimit: 5 });
    await expect(p.complete({ system: "s", user: "q" })).rejects.toThrow("503");
    await expect(p.complete({ system: "s", user: "q" })).resolves.toBe("tamam");
  });
});

describe("gunlukLimitOku", () => {
  it("geçerli değeri okur, bozuk/0/boşta varsayılan", () => {
    expect(gunlukLimitOku({ LLM_GUNLUK_LIMIT: "50" })).toBe(50);
    expect(gunlukLimitOku({ LLM_GUNLUK_LIMIT: "0" })).toBe(VARSAYILAN_GUNLUK_LIMIT);
    expect(gunlukLimitOku({ LLM_GUNLUK_LIMIT: "abc" })).toBe(VARSAYILAN_GUNLUK_LIMIT);
    expect(gunlukLimitOku({})).toBe(VARSAYILAN_GUNLUK_LIMIT);
  });
});

describe("pickProvider", () => {
  it("anahtar yoksa null (harcama yok)", () => {
    expect(pickProvider({})).toBeNull();
  });
  it("istekler arasında aynı korumalı örneği döndürür (sayaç kalıcı)", () => {
    const env = { ANTHROPIC_API_KEY: "k", LLM_GUNLUK_LIMIT: "7" };
    expect(pickProvider(env)).toBe(pickProvider(env));
  });
});
