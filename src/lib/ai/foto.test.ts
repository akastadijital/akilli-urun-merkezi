import { describe, expect, it, vi } from "vitest";
import { fotoOku } from "./foto";
import type { LlmProvider } from "./provider";

const gorsel = { tur: "image/jpeg" as const, veri: "/9j/" + "A".repeat(200) };
const oku = (o: object | string) =>
  fotoOku(gorsel, "pl", { name: "s", complete: async () => (typeof o === "string" ? o : JSON.stringify(o)) } as LlmProvider);
const tam = { codes: [{ text: "E-12", certain: true }], display_text: "BANT", display_text_certain: true, seen: "Świeci czerwona lampka", problem: "none" };

describe("fotoğraftan okuma: yalnızca kesin okunan", () => {
  it("kesin okunan kod, yazı ve gözlem döner", async () => {
    expect(await oku(tam)).toEqual({ yeterli: true, kodlar: ["E-12"], ekran: "BANT", gorulen: "Świeci czerwona lampka" });
  });

  it("tek bir kod bile şüpheliyse hiçbir içerik dönmez", async () => {
    const r = await oku({ ...tam, codes: [{ text: "E-12", certain: true }, { text: "E-1B", certain: false }] });
    expect(r).toEqual({ yeterli: false, sorun: "blurry", kodlar: [], ekran: "", gorulen: "" });
  });

  it("biçime uymayan şüpheli okuma da şüphedir; gözlemdeki sayı/kod gösterilmez (güvenlik denetçisi, O4)", async () => {
    expect(await oku({ ...tam, codes: [{ text: "E-12", certain: true }, { text: "E-1?", certain: false }] })).toMatchObject({ yeterli: false, kodlar: [] });
    expect(await oku({ ...tam, seen: "Na ekranie E-13" })).toMatchObject({ yeterli: true, gorulen: "" });
  });

  it.each(["blurry", "dark", "glare", "far", "cut", "unrelated"])("sorun %s: kod kesin denmişse bile gösterilmez", async (problem) => {
    expect(await oku({ ...tam, problem })).toEqual({ yeterli: false, sorun: problem, kodlar: [], ekran: "", gorulen: "" });
  });

  it("kesin olmayan ekran yazısı atılır, kod kalır; hiçbir şey görünmüyorsa yetersiz", async () => {
    expect(await oku({ ...tam, display_text_certain: false })).toMatchObject({ yeterli: true, ekran: "" });
    expect(await oku({ codes: [], display_text: "", display_text_certain: true, seen: "", problem: "none" })).toMatchObject({ yeterli: false, sorun: "unrelated" });
  });

  it("bozuk çıktı, hata ya da sağlayıcı yokluğu: null", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await oku("okunamadı")).toBeNull();
    expect(await fotoOku(gorsel, "tr", null)).toBeNull();
    expect(await fotoOku(gorsel, "tr", { name: "s", complete: async () => Promise.reject(new Error("ağ")) } as LlmProvider)).toBeNull();
  });

  it("fotoğraf sağlayıcıya görsel olarak gider, önbellek dışıdır (istem metni sabit)", async () => {
    const complete = vi.fn<LlmProvider["complete"]>(async () => JSON.stringify(tam));
    await fotoOku(gorsel, "pl", { name: "s", complete } as LlmProvider);
    expect(complete.mock.calls[0][0]).toMatchObject({ gorsel });
  });
});
