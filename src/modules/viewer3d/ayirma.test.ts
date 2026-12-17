import { describe, expect, it } from "vitest";
import { AYIRMA_ITME, AYIRMA_KAT, ayirmaOfsetleri } from "./gorunurluk";

describe("patlatılmış görünüm ofsetleri", () => {
  const merkezler = new Map([
    ["govde", { x: 0, y: 0.5, z: 0 }],
    ["konveyor", { x: 0, y: 1, z: 0 }],
    ["basinc_sensoru", { x: 0.3, y: 0.5, z: -0.4 }],
    ["ic_parca", { x: 0.08, y: 0.5, z: 0 }],
  ]);
  const M = { x: 0, y: 0.5, z: 0 };
  const R = 1;

  it("0'da hiçbir parça kaymaz; merkezdeki gövde (kabuk) her oranda yerinde kalır", () => {
    for (const v of ayirmaOfsetleri(merkezler, M, 0, R).values()) expect(v).toEqual({ x: 0, y: 0, z: 0 });
    expect(ayirmaOfsetleri(merkezler, M, 1, R).get("govde")).toEqual({ x: 0, y: 0, z: 0 });
  });

  it("parça merkezden kendi yönüne kayar: uzaklıkla orantılı + yarıçapla orantılı itme", () => {
    const o = ayirmaOfsetleri(merkezler, M, 1, R);
    expect(o.get("konveyor")!.y).toBeCloseTo(0.5 * AYIRMA_KAT + AYIRMA_ITME * R);
    const s = o.get("basinc_sensoru")!;
    // Uzaklık 0.5; yön (0.6, 0, -0.8).
    expect(s.x).toBeCloseTo(0.3 * AYIRMA_KAT + 0.6 * AYIRMA_ITME);
    expect(s.z).toBeCloseTo(-0.4 * AYIRMA_KAT - 0.8 * AYIRMA_ITME);
    expect(s.y).toBe(0);
    // Yarım oran yarım kayma.
    expect(ayirmaOfsetleri(merkezler, M, 0.5, R).get("konveyor")!.y).toBeCloseTo((0.5 * AYIRMA_KAT + AYIRMA_ITME) / 2);
  });

  it("merkeze yakın içteki parça da kabuğun dışına çıkacak kadar itilir", () => {
    const x = ayirmaOfsetleri(merkezler, M, 1, R).get("ic_parca")!.x;
    expect(0.08 + x).toBeGreaterThan(0.5 * R);
  });

  it("oran 0..1 dışına taşmaz; yarıçap 0 ise yalnız orantılı kayma", () => {
    expect(ayirmaOfsetleri(merkezler, M, 5, R).get("konveyor")).toEqual(ayirmaOfsetleri(merkezler, M, 1, R).get("konveyor"));
    expect(ayirmaOfsetleri(merkezler, M, -1, R).get("konveyor")).toEqual({ x: 0, y: 0, z: 0 });
    expect(ayirmaOfsetleri(merkezler, M, 1, 0).get("konveyor")!.y).toBeCloseTo(0.5 * AYIRMA_KAT);
  });
});
