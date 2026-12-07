import { describe, expect, it } from "vitest";
import { guncellemeKarari } from "./guncelleme";

describe("guncellemeKarari", () => {
  it("daha yeni sürüm varsa guncelle", () => {
    expect(guncellemeKarari({ mevcut: "0.1.5", enYeni: "0.1.6", hata: false })).toBe("guncelle");
  });
  it("eşitse baslat", () => {
    expect(guncellemeKarari({ mevcut: "0.1.6", enYeni: "0.1.6", hata: false })).toBe("baslat");
  });
  it("denetim hatası ve sürüm yoksa uyariylaBaslat", () => {
    expect(guncellemeKarari({ mevcut: "0.1.6", enYeni: null, hata: true })).toBe("uyariylaBaslat");
  });
  it("mevcut daha yeniyse (yerel derleme) baslat", () => {
    expect(guncellemeKarari({ mevcut: "0.2.0", enYeni: "0.1.9", hata: false })).toBe("baslat");
  });
  it("karşılaştırma sayısal: 0.1.10 > 0.1.9", () => {
    expect(guncellemeKarari({ mevcut: "0.1.9", enYeni: "0.1.10", hata: false })).toBe("guncelle");
    expect(guncellemeKarari({ mevcut: "0.1.10", enYeni: "0.1.9", hata: false })).toBe("baslat");
  });
  it("v öneki ve büyük sürüm farkı", () => {
    expect(guncellemeKarari({ mevcut: "0.9.9", enYeni: "v1.0.0", hata: false })).toBe("guncelle");
  });
  it("hata yok ama sürüm bilinmiyorsa baslat", () => {
    expect(guncellemeKarari({ mevcut: "0.1.0", enYeni: null, hata: false })).toBe("baslat");
  });
});
