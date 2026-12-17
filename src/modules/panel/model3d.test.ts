import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => null }));
import { GLB_YOLU, urun3d } from "./model3d";

describe("panel 3D model verisi", () => {
  it("geçersiz adres null; anahtarsız ortamda yalnızca örnek ürün açılır", async () => {
    expect(await urun3d("../x", "pk-200")).toBeNull();
    expect(await urun3d("ornek-makine", "PK 200")).toBeNull();
    const r = await urun3d("ornek-makine", "pk-200");
    expect(r?.durum).toBe("tamam");
    if (r?.durum !== "tamam") return;
    expect(r.veri.model?.adres).toBe("/3d/ornek-pk-200.glb");
    expect(r.veri.parcalar.map((p) => p.tag)).toContain("basinc_sensoru");
    expect(await urun3d("baska-firma", "pk-200")).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
  });

  it("kovadan okunan GLB yalnızca panelin yazdığı yol biçiminde olmalı", () => {
    expect(GLB_YOLU.test("ornek-makine/3d/0123456789ab-pk-200-model.glb")).toBe(true);
    for (const y of ["ornek-makine/0123456789ab-doc.pdf", "../x/3d/0123456789ab-a.glb", "ornek-makine/3d/0123456789ab-a.glb/../../b.glb", "ornek-makine/3d/xyz-a.glb"]) {
      expect(GLB_YOLU.test(y), y).toBe(false);
    }
  });
});
