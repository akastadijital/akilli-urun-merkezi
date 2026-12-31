import { describe, expect, it } from "vitest";
import { kanitDenetle, kanitMetni, kanitNotuGecerli, onayKaniti, YEDEK_BAGLANTI_KANITI } from "./onay-kaniti";

const g = { kanitYolu: "E-posta", kanitTarihi: "2026-12-30", kanit: "Ali Veli'nin 14.20 e-postası, firma klasöründe" };
const BUGUN = "2026-12-31";

describe("panelden kaydedilen onayın kanıtı", () => {
  it("tam kanıt geçer ve onay kaydından geri okunur", () => {
    expect(kanitDenetle(g, BUGUN)).toEqual({});
    const not = kanitMetni({ ...g, kanit: " Ali Veli'nin\n14.20 e-postası " });
    expect(not).toBe("Kanıt: E-posta, 2026-12-30. Ali Veli'nin 14.20 e-postası");
    expect(onayKaniti({ not, baglanti: false })).toBe(not);
  });
  it("panelin yazdığı not veritabanının beklediği biçimdedir; eksiği geçmez", () => {
    expect(kanitNotuGecerli(kanitMetni(g))).toBe(true);
    for (const n of [null, "tamam", "Kanıt: E-posta", YEDEK_BAGLANTI_KANITI]) expect(kanitNotuGecerli(n)).toBe(false);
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
    expect(onayKaniti({ not: null, baglanti: true })).toBe("Kanıt: üretici onay bağlantısı");
    expect(onayKaniti({ not: "Revizyon 2 kontrol edildi", baglanti: false })).toBeNull();
    expect(onayKaniti({ not: null, baglanti: false })).toBeNull();
  });
});
