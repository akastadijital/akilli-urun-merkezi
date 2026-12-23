// Parça listesinin fotoğraf okumaya nasıl verildiği; okuma kuralları src/lib/ai/foto.test.ts'te.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LlmIstek } from "@/lib/ai/provider";
import { ornekModel, modelGetir } from "@/modules/viewer3d/katalog";
import { POST } from "./route";

const complete = vi.fn<(istek: LlmIstek) => Promise<string>>(async () =>
  JSON.stringify({ codes: [], display_text: "", display_text_certain: true, seen: "", problem: "none", label_text: "200-PS-01", label_text_certain: true, part: "none", part_certain: false }),
);
vi.mock("@/lib/ai/provider", () => ({ pickProvider: () => ({ name: "s", complete }) }));
vi.mock("@/lib/ai/yardimci-sinir", () => ({ yardimciSinir: () => async () => true }));
vi.mock("@/modules/viewer3d/katalog", async (asil) => {
  const m = await asil<typeof import("@/modules/viewer3d/katalog")>();
  return { ...m, modelGetir: vi.fn(async (...a: Parameters<typeof m.ornekModel>) => m.ornekModel(...a)) };
});

const gonder = async (o: object) => {
  const r = await POST(
    new Request("http://yerel/api/foto", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "oturum-123456789", lang: "de", gorsel: { tur: "image/jpeg", veri: "/9j/" + "A".repeat(200) }, ...o }),
    }),
  );
  return { durum: r.status, govde: await r.json() };
};

describe("POST /api/foto: parça listesi", () => {
  beforeEach(() => complete.mockClear());

  it("ürünün parçaları kullanıcının dilinde aranır; sayfa dili olmayan dilde adlar İngilizce", async () => {
    expect((await gonder({ productSlug: "pk-200" })).govde.parca).toEqual({ tag: "basinc_sensoru", ad: "Drucksensor", no: "200-PS-01" });
    expect((await gonder({ productSlug: "pk-200", lang: "pl" })).govde.parca.ad).toBe("Pressure sensor");
  });

  it("ürün verilmezse ya da parçası yoksa parça sorulmaz", async () => {
    expect((await gonder({})).govde).not.toHaveProperty("parca");
    expect((await gonder({ productSlug: "olmayan-urun" })).govde).not.toHaveProperty("parca");
    for (const [istek] of complete.mock.calls) expect(istek.user).not.toContain("Parts of this machine");
  });

  it("bozuk ürün adresi reddedilir", async () => {
    expect((await gonder({ productSlug: "../etc" })).durum).toBe(400);
    expect((await gonder({ productSlug: 5 })).durum).toBe(400);
  });

  it("parça listesi gecikirse fotoğraf parçasız okunur", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(modelGetir).mockImplementationOnce(() => new Promise(() => {}));
      const cevap = gonder({ productSlug: "olmayan-urun" });
      await vi.advanceTimersByTimeAsync(3000);
      expect((await cevap).durum).toBe(200);
    } finally {
      vi.useRealTimers();
    }
    expect(ornekModel("olmayan-urun", "de")).toBeNull();
  });
});
