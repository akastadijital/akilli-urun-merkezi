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

const tani = vi.hoisted(() => ({ gorunus: [] as { tag: string; izler: never[]; resim: string }[], benzer: async (): Promise<{ tag: string; resim: string }[]> => [] }));
vi.mock("@/modules/parca-tanima/tani", () => ({ gorunusleriGetir: async () => tani.gorunus, benzerParcalar: () => tani.benzer() }));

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

describe("POST /api/foto: benzer parçalar", () => {
  const TAGLER = ["basinc_sensoru", "kontrol_paneli", "acil_stop", "konveyor", "govde"];
  const cevap = (o: object) => complete.mockResolvedValueOnce(JSON.stringify({ codes: [], display_text: "", display_text_certain: true, seen: "", problem: "none", label_text: "", label_text_certain: true, part: "P3", part_certain: true, single_part: true, abnormal: false, ...o }));
  beforeEach(() => {
    tani.gorunus = TAGLER.map((tag) => ({ tag, izler: [], resim: "AAAA" }));
    tani.benzer = async () => [{ tag: "govde", resim: "AAAA" }, { tag: "acil_stop", resim: "BBBB" }];
  });

  it("hazır üründe adaylar kullanıcının dilindeki ad, numara ve resimle döner", async () => {
    cevap({});
    const { govde } = await gonder({ productSlug: "pk-200" });
    expect(govde.adaylar).toEqual([
      { tag: "govde", ad: "Gehäuse", no: "200-HS-05", resim: "data:image/webp;base64,AAAA" },
      { tag: "acil_stop", ad: "Not-Halt-Taster", no: "200-ES-03", resim: "data:image/webp;base64,BBBB" },
    ]);
    expect(govde).not.toHaveProperty("parca");
  });

  it("yarım hazırlıkta ya da tanıma hata verince eski yol çalışır", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    tani.gorunus = tani.gorunus.slice(1);
    cevap({});
    expect((await gonder({ productSlug: "pk-200" })).govde).toMatchObject({ parca: { tag: "acil_stop" } });
    tani.gorunus = TAGLER.map((tag) => ({ tag, izler: [], resim: "AAAA" }));
    tani.benzer = async () => Promise.reject(new Error("model bozuk"));
    cevap({});
    expect((await gonder({ productSlug: "pk-200" })).govde).toMatchObject({ parca: { tag: "acil_stop" } });
  });
});
