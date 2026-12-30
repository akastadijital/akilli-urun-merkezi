import { describe, expect, it } from "vitest";
import { AYIRMA_BOSLUK, AYIRMA_ITME, AYIRMA_KAT, ayirmaOfsetleri } from "./gorunurluk";

describe("patlatılmış görünüm ofsetleri", () => {
  /** Merkezi (x, y, z), kenarı `b` olan küp. */
  const kutu = (x: number, y: number, z: number, b: number) => ({
    min: { x: x - b / 2, y: y - b / 2, z: z - b / 2 },
    max: { x: x + b / 2, y: y + b / 2, z: z + b / 2 },
  });
  // Büyük gövdenin içindeki parçalar: çıkış yolu uzun olduğu için itme sınırlanmaz.
  const merkezler = new Map([
    ["govde", kutu(0, 0.5, 0, 4)],
    ["konveyor", kutu(0, 1, 0, 0.1)],
    ["basinc_sensoru", kutu(0.3, 0.5, -0.4, 0.1)],
    ["ic_parca", kutu(0.08, 0.5, 0, 0.1)],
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

  it("en büyük parça (gövde) merkezi tam ortada olmasa da yerinde kalır", () => {
    const m = new Map([["govde", kutu(0, 0, -0.2, 1)], ["kapak", kutu(0.5, 0, 0, 0.2)]]);
    const o = ayirmaOfsetleri(m, { x: 0, y: 0, z: 0 }, 1, R);
    expect(o.get("govde")).toEqual({ x: 0, y: 0, z: 0 });
    expect(o.get("kapak")!.x).toBeGreaterThan(0.1);
  });

  it("dıştaki küçük parça yalnızca ayrılacak kadar kayar, uzağa uçmaz; kayan parçalar çakışmaz", () => {
    const m = new Map([
      ["makara_tutucu", kutu(0, 0.55, 0, 0.1)], // gövdeye dışarıdan değiyor
      ["dugme", kutu(0.45, 0, 0, 0.2)], // yarısı gövdenin içinde
      ["kapak", kutu(0.6, 0, 0, 0.1)], // düğmenin önünde
      ["kart", kutu(0, 0, 0.1, 0.1)], // gövdenin içinde, önü açık
      ["govde", kutu(0, 0, 0, 1)],
    ]);
    const o = ayirmaOfsetleri(m, { x: 0, y: 0, z: 0 }, 1, R);
    expect(o.get("makara_tutucu")!.y).toBeCloseTo(AYIRMA_BOSLUK * R);
    expect(o.get("dugme")!.x).toBeCloseTo(0.15 + AYIRMA_BOSLUK * R); // gövdeden çıkış 0.15 + boşluk
    expect(o.get("kart")!.z).toBeCloseTo(0.1 * AYIRMA_KAT + AYIRMA_ITME * R); // içteki parça eskisi kadar
    // Kapak, kaymış düğmenin (0.62–0.82) önünde boşlukla durur; sıra korunur.
    expect(0.55 + o.get("kapak")!.x).toBeCloseTo(0.82 + AYIRMA_BOSLUK * R);
    expect(ayirmaOfsetleri(m, { x: 0, y: 0, z: 0 }, 0.5, R).get("dugme")!.x).toBeCloseTo(o.get("dugme")!.x / 2);
  });

  it("oran 0..1 dışına taşmaz; yarıçap 0 ise yalnız orantılı kayma", () => {
    expect(ayirmaOfsetleri(merkezler, M, 5, R).get("konveyor")).toEqual(ayirmaOfsetleri(merkezler, M, 1, R).get("konveyor"));
    expect(ayirmaOfsetleri(merkezler, M, -1, R).get("konveyor")).toEqual({ x: 0, y: 0, z: 0 });
    expect(ayirmaOfsetleri(merkezler, M, 1, 0).get("konveyor")!.y).toBeCloseTo(0.5 * AYIRMA_KAT);
  });
});
