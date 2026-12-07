import { describe, expect, it } from "vitest";
import { tumunuOku } from "./oku";

/** 2500 satırlık sahte tablo: her çağrı [bas, son] aralığını (PostgREST gibi en çok 1000) döner. */
function sahteSayfa(toplam: number, hataSayfasi?: number) {
  const satirlar = Array.from({ length: toplam }, (_, i) => ({ n: i }));
  const araliklar: [number, number][] = [];
  const sayfa = async (bas: number, son: number) => {
    araliklar.push([bas, son]);
    if (hataSayfasi !== undefined && araliklar.length === hataSayfasi) return { data: null, error: { message: "boom" } };
    return { data: satirlar.slice(bas, Math.min(son + 1, bas + 1000)), error: null };
  };
  return { sayfa, araliklar };
}

describe("tumunuOku", () => {
  it("1000'den fazla satırı sayfa sayfa okur, kısa sayfada durur", async () => {
    const s = sahteSayfa(2500);
    const r = await tumunuOku(s.sayfa);
    expect(r).toHaveLength(2500);
    expect(r[2499]).toEqual({ n: 2499 });
    expect(s.araliklar).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });
  it("tam 1000'in katıysa boş sayfayla biter", async () => {
    const s = sahteSayfa(1000);
    expect(await tumunuOku(s.sayfa)).toHaveLength(1000);
    expect(s.araliklar).toHaveLength(2);
  });
  it("hata fırlatır (yarım liste dönmez)", async () => {
    await expect(tumunuOku(sahteSayfa(2500, 2).sayfa)).rejects.toBeTruthy();
  });
});
