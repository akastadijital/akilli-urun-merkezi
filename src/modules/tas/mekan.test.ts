import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { perspektif } from "./cizim";
import { MEKAN_ADLARI, MEKANLAR } from "./mekan";

// Görsel yeniden çizilip köşeler (ya da tersi) unutulursa taş yanlış yere, lekeli serilir.
describe("mekân görselleri ile taş köşeleri aynı sahneden", () => {
  it.each(MEKAN_ADLARI)("%s: taş görünen her nokta bir yüzeyin içinde, dört görsel aynı boyda", async (ad) => {
    const dosya = (k: string) => path.join(process.cwd(), "public/tas/mekan", `${ad}-${k}.webp`);
    const { data, info } = await sharp(dosya("sahne")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const k of ["isik", "parlak", "honlu"]) {
      const m = await sharp(dosya(k)).metadata();
      expect([m.width, m.height], k).toEqual([info.width, info.height]);
    }
    const ters = MEKANLAR[ad].map((s) => perspektif(s.kose));
    const kullanilan = new Set<number>();
    let n = 0, disarida = 0;
    for (let y = 1; y < info.height; y += 3)
      for (let x = 1; x < info.width; x += 3) {
        if (data[(y * info.width + x) * 4 + 3] > 5) continue;
        n++;
        // Kenar pahı için 1 cm pay
        let icinde = false;
        ters.forEach((f, i) => {
          const [u, v] = f((x + 0.5) / info.width, (y + 0.5) / info.height);
          const k = MEKANLAR[ad][i], pu = 1 / k.enCm, pv = 1 / k.boyCm;
          if (u > -pu && u < 1 + pu && v > -pv && v < 1 + pv) icinde = true;
          if (u > 0 && u < 1 && v > 0 && v < 1) kullanilan.add(i);
        });
        if (!icinde) disarida++;
      }
    expect(n).toBeGreaterThan(10_000);
    expect(disarida / n).toBeLessThan(0.002);
    expect(kullanilan.size).toBe(MEKANLAR[ad].length);
  });
});
