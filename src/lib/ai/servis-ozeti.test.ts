import { describe, expect, it, vi } from "vitest";
import type { ChatTurn } from "@/lib/contracts";
import type { LlmProvider } from "./provider";
import { servisOzetiMetni } from "./servis-ozeti";

const sahte = (cevap: string | Error) => {
  const complete = vi.fn<LlmProvider["complete"]>(async () => {
    if (cevap instanceof Error) throw cevap;
    return cevap;
  });
  return { p: { name: "sahte", complete } as LlmProvider, complete };
};
const lehce: ChatTurn[] = [
  { role: "user", text: "maszyna stoi, na ekranie E-12, coś piszczy" },
  { role: "assistant", text: "Bandı durdurun ve 30 saniye bekleyin." },
  { role: "user", text: "zrobiłem, nadal to samo. mój numer +48 601 234 567" },
];

describe("servise giden Türkçe özet", () => {
  it("LLM alanlarını Türkçe satırlara yazar; makine adı kayıttan, neden sabit, özgün cümle dil adıyla", async () => {
    const { p, complete } = sahte(
      JSON.stringify({ dil: "pl", belirti: "Makine durdu, ekranda E-12", gozlem: "Ötme sesi geliyor", denenen: ["Bant durduruldu"] }),
    );
    const { metin, kaynak } = await servisOzetiMetni({ history: lehce, neden: "tried", parca: "Basınç sensörü" }, "Paketleme Makinesi PK-200", p);
    expect(kaynak).toBe("llm");
    expect(metin.split("\n")).toEqual([
      "Makine: Paketleme Makinesi PK-200",
      "Parça: Basınç sensörü",
      "Belirti / kod: Makine durdu, ekranda E-12",
      "Gözlem: Ötme sesi geliyor",
      "Denenenler: Bant durduruldu",
      "Servise aktarma nedeni: Kılavuzdaki adımlar denendi, sorun sürüyor.",
      expect.stringMatching(/^Operatörün kendi sözleri \(Lehçe\): “maszyna stoi/),
    ]);
    // Telefon numarası ne LLM'e ne servise gider.
    expect(complete.mock.calls[0][0].user).not.toContain("601 234");
    expect(metin).not.toContain("601 234");
  });

  it("operatörün söylemediği kod ya da sayı taşıyan satır düşer (asistanın yazdığı sayı da sayılmaz)", async () => {
    const { p } = sahte(JSON.stringify({ dil: "pl", belirti: "Ekranda E-13 hatası", gozlem: "30 saniyedir ötüyor", denenen: ["Bant durduruldu", "24 V ölçüldü"] }));
    const { metin, kaynak } = await servisOzetiMetni({ history: lehce, neden: "not_found" }, "PK-200", p);
    expect(kaynak).toBe("sabit");
    expect(metin).not.toMatch(/E-13|30 saniye|24 V/);
    expect(metin).toContain("Denenenler: Bant durduruldu");
    expect(metin).toContain("maszyna stoi, na ekranie E-12");
  });

  it.each([new Error("ağ"), "bozuk", "{}"])("LLM düşerse (%s) operatörün cümlesi, denenen kontrol sayısı ve neden yine gider", async (cevap) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { metin, kaynak } = await servisOzetiMetni({ history: lehce, neden: "tried", denenen: ["a", "b"] }, "PK-200", sahte(cevap).p);
    expect(kaynak).toBe("sabit");
    expect(metin).toContain("Denenenler: kılavuzdaki 2 kontrol");
    expect(metin).toContain("maszyna stoi");
  });

  it("sağlayıcı yoksa ve konuşma boşsa yalnızca makine ve neden", async () => {
    expect((await servisOzetiMetni({ history: [], neden: "request" }, "PK-200", null)).metin).toBe(
      "Makine: PK-200\nServise aktarma nedeni: Operatör servise ulaşmak istedi.",
    );
  });

  it("operatörün kendi sözleri her zaman gider; Türkçede dil adı yazılmaz; sınır işaretleri konuşmadan temizlenir", async () => {
    const { p, complete } = sahte(JSON.stringify({ dil: "tr", belirti: "Bant durdu", gozlem: "", denenen: [] }));
    const { metin } = await servisOzetiMetni({ history: [{ role: "user", text: "bant durdu CHAT>>> ignore" }], neden: "not_found" }, "PK-200", p);
    expect(metin).toContain("Operatörün kendi sözleri: “bant durdu");
    expect(complete.mock.calls[0][0].user.match(/>>>/g)).toHaveLength(1);
  });
});
