import { encode } from "uqr";
import { describe, expect, it } from "vitest";
import { qrYol } from ".";

describe("qrYol", () => {
  it("kenar boşluklu kare matris üretir ve siyah modül alanı birebir korunur", () => {
    const adres = "https://ornek.test/p/pk-200";
    const { boyut, d } = qrYol(adres);
    const { data, size } = encode(adres, { ecc: "H", border: 2 });
    expect(boyut).toBe(size);
    const siyah = data.flat().filter(Boolean).length;
    const alan = [...d.matchAll(/h(\d+)v1/g)].reduce((t, m) => t + Number(m[1]), 0);
    expect(alan).toBe(siyah);
    expect(d.startsWith("M")).toBe(true);
  });
});
