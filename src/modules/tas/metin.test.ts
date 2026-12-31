import { describe, expect, it } from "vitest";
import { yol } from "./adres";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { arapcaKontrol, BELGE } from "./arapca-belge";
import { dilSec, METIN } from "./metin";

describe("dil", () => {
  it("elle seçim, sonra telefonun tercih sırası, yoksa İngilizce", () => {
    expect(dilSec("ar", "tr")).toEqual({ dil: "ar", elle: true });
    expect(dilSec(undefined, "de-DE,de;q=0.9,ar;q=0.8,tr;q=0.5").dil).toBe("ar");
    expect(dilSec(undefined, "tr;q=0.4,en-GB").dil).toBe("en");
    expect(dilSec(undefined, "tr;q=0,fr").dil).toBe("en");
    expect(dilSec(["ar", "tr"], null)).toEqual({ dil: "en", elle: false });
    expect(dilSec("xx", "ar-AE").dil).toBe("ar");
  });
  it("dil yalnızca elle seçildiyse bağlantıya yazılır", () => {
    expect(yol("/a", null, "x=1")).toBe("/a?x=1");
    expect(yol("/a", "ar", "x=1&dil=tr")).toBe("/a?x=1&dil=ar");
    expect(yol("/a", null)).toBe("/a");
  });
});

// Boş ya da çevrilmeden kalan metin gözden kaçmasın.
const duz = (o: unknown, yer = ""): [string, string][] =>
  typeof o === "string" ? [[yer, o]] : o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => duz(v, `${yer}.${k}`)) : [];
describe("metinler", () => {
  it("Arapça metnin hepsi Arapça, Türkçe ve İngilizce metinde Arapça harf yok", () => {
    for (const [y, m] of duz(METIN.ar)) expect(m, y).toMatch(/[\u0600-\u06ff]/);
    for (const d of ["tr", "en"] as const) for (const [y, m] of duz(METIN[d])) expect(m, y).toMatch(/^[^\u0600-\u06ff]+$/);
  });
  it("hazır mesaj her dilde lot, metraj, tutar, kod ve adresi taşır", () => {
    const alan = { firma: "F1", plaka: "P1", lot: "L-1", dizilim: "D1", net: "N1", adet: 7, alinan: "A1", tutar: "T1", kod: "K1", adres: "https://x.test/t" };
    for (const m of Object.values(METIN)) for (const v of Object.values(alan)) expect(m.mesaj(alan)).toContain(String(v));
    // Fiyat verilmemişse tutar satırı hiç yazılmaz.
    for (const m of Object.values(METIN)) {
      expect(m.mesaj({ ...alan, tutar: null })).not.toMatch(/null|T1/);
      expect(m.mesaj({ ...alan, tutar: null }).split("\n")).toHaveLength(m.mesaj(alan).split("\n").length - 1);
    }
  });
  it("tarih ihracatçının bildirimi diye yazılır, bağımsız doğrulama gibi okunmaz", () => {
    expect(METIN.tr.dogrulandi("30.12.2026")).toBe("İhracatçı 30.12.2026 tarihinde bildirdi");
    expect(METIN.en.dogrulandi("30.12.2026")).toBe("Reported by the exporter on 30.12.2026");
    expect(METIN.ar.dogrulandi("30.12.2026")).toContain("المصدّر");
  });
  it("plaka sayısının yukarı yuvarlandığı doğru Türkçeyle yazar", () => {
    expect(METIN.tr.katNotu(2)).toBe("Kelebek dizilim için plaka sayısı 2'nin en yakın üst katına yuvarlandı.");
    expect(METIN.tr.katNotu(4)).toContain("4'ün en yakın üst katına");
  });
  it("docs/tas-arapca-kontrol.md metin.ts ile aynı (yenilemek için: BELGE_YAZ=1 npx vitest run src/modules/tas/metin.test.ts)", () => {
    const uretilen = arapcaKontrol(existsSync(BELGE) ? readFileSync(BELGE, "utf8") : "");
    if (process.env.BELGE_YAZ) writeFileSync(BELGE, uretilen);
    expect(readFileSync(BELGE, "utf8")).toBe(uretilen);
    expect(uretilen).toContain("Ana dil konuşuru henüz okumadı");
    for (const k of Object.keys(METIN.tr)) expect(uretilen, k).toMatch(new RegExp(`\\| ${k}[.\\d\\w]* \\|`));
  });
});
