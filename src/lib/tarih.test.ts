import { describe, expect, it } from "vitest";
import { bugunTr, demoBitisDenetle, gunEkle } from "./tarih";

describe("tarih", () => {
  it("bugunTr Türkiye saatiyle: UTC 22:30 ertesi gündür", () => {
    expect(bugunTr(new Date("2026-12-08T22:30:00Z"))).toBe("2026-12-09");
    expect(bugunTr(new Date("2026-12-08T20:00:00Z"))).toBe("2026-12-08");
  });
  it("gunEkle ay ve yıl sınırını geçer", () => {
    expect(gunEkle("2026-12-20", 30)).toBe("2027-01-19");
  });
  it("demoBitisDenetle: biçim, geçmiş, 30 gün sınırı", () => {
    const simdi = new Date("2026-12-08T09:00:00Z");
    expect(demoBitisDenetle("2026-12-08", simdi)).toBeNull();
    expect(demoBitisDenetle("2027-01-07", simdi)).toBeNull();
    expect(demoBitisDenetle("2027-01-08", simdi)).toMatch(/30 gün/);
    expect(demoBitisDenetle("2026-12-07", simdi)).toMatch(/geçmişte/);
    expect(demoBitisDenetle("2026-02-30", simdi)).toMatch(/biçiminde/);
    expect(demoBitisDenetle("8.12.2026", simdi)).toMatch(/biçiminde/);
  });
});
