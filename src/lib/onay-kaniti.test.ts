import { describe, expect, it } from "vitest";
import { kanitDenetle, kanitMetni, onayKaniti } from "./onay-kaniti";

const g = { kanitYolu: "E-posta", kanitTarihi: "2026-12-30", kanit: "Ali Veli'nin 14.20 e-postası, firma klasöründe" };
const BUGUN = "2026-12-31";

describe("panelden kaydedilen onayın kanıtı", () => {
  it("tam kanıt geçer ve onay kaydından geri okunur", () => {
    expect(kanitDenetle(g, BUGUN)).toEqual({});
    const not = kanitMetni({ ...g, kanit: " Ali Veli'nin\n14.20 e-postası " });
    expect(not).toBe("Kanıt: E-posta, 2026-12-30. Ali Veli'nin 14.20 e-postası");
    expect(onayKaniti("Ali Veli, Müdür", not)).toBe(not);
  });
  it.each([
    ["kanitYolu", { kanitYolu: "" }],
    ["kanitYolu", { kanitYolu: "Söylendi" }],
    ["kanitTarihi", { kanitTarihi: "" }],
    ["kanitTarihi", { kanitTarihi: "2026-02-31" }],
    ["kanitTarihi", { kanitTarihi: "2027-01-01" }],
    ["kanit", { kanit: "         .  " }],
    ["kanit", { kanit: "x".repeat(501) }],
  ])("%s eksik ya da geçersizse reddeder", (alan, fark) => {
    expect(Object.keys(kanitDenetle({ ...g, ...fark }, BUGUN))).toEqual([alan]);
  });
  it("onay bağlantısı kendi kanıtıdır; başka not kanıt sayılmaz", () => {
    expect(onayKaniti("Ali Veli, Müdür (onay bağlantısıyla)", null)).toBe("Kanıt: üretici onay bağlantısı");
    expect(onayKaniti("Ali Veli, Müdür", "Revizyon 2 kontrol edildi")).toBeNull();
    expect(onayKaniti(null, null)).toBeNull();
  });
});
