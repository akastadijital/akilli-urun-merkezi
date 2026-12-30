import { describe, expect, it } from "vitest";
import { EN_COK_SERI, eksikListesi, kilavuzSirala, makineler, seriListesi, teslimCsv, type TeslimKaydi, type TeslimKilavuzu } from "./seri";

const KIL: TeslimKilavuzu[] = [
  { id: "de1", dil: "de", revizyon: "r1", yayinda: false, yayinTarihi: "2025-01-01" },
  { id: "de2", dil: "de", revizyon: "r2", yayinda: true, yayinTarihi: "2026-01-01" },
  { id: "en1", dil: "en", revizyon: "r1", yayinda: true, yayinTarihi: "2025-01-01" },
];
const kayit = (kilavuz: string, seri: string, tarih: string, musteri: string | null = null): TeslimKaydi => ({ id: `${kilavuz}-${seri}`, kilavuz, seri, tarih, musteri });

describe("seriListesi", () => {
  it("Excel'den yapıştırılan iki sütun, boş satır, başlık ve tekrar", () => {
    expect(seriListesi("Seri No\tMüşteri\r\nPK-1\tAlfa GmbH\r\n\r\n  PK-2  \r\npk-1\tBeta", "Genel A.Ş.")).toEqual({
      satirlar: [
        { seri: "PK-1", musteri: "Alfa GmbH" },
        { seri: "PK-2", musteri: "Genel A.Ş." },
      ],
      tekrar: 1,
      hatalar: [],
    });
  });

  it.each(["Seri No", "SERİ NO", "Seri numarası", "Serial number", "Seriennummer", "Serial No.", "S/N yok"])("başlık yalnızca ilk satırda ve tam eşleşirse atlanır: %s", (b) => {
    const l = seriListesi(`${b}\n12/345`);
    expect(l.satirlar.at(-1)).toEqual({ seri: "12/345", musteri: null });
    expect(l.satirlar).toHaveLength(b === "S/N yok" ? 2 : 1);
  });

  it("sayıdan ibaret, eğik çizgili ve boşluklu seri korunur", () => {
    expect(seriListesi("0012\n24/118 A\nNo 7").satirlar.map((s) => s.seri)).toEqual(["0012", "24/118 A", "No 7"]);
  });

  it("bir satır bozuksa hiçbiri kabul edilmez ve satır numarası söylenir", () => {
    const l = seriListesi(`A-1\n\tYalnız Müşteri\n${"x".repeat(61)}`);
    expect(l.satirlar).toEqual([]);
    expect(l.hatalar).toEqual(["Satır 2: seri numarası boş.", "Satır 3: seri numarası en çok 60 karakter."]);
    expect(seriListesi(Array.from({ length: EN_COK_SERI + 1 }, (_, i) => `S${i}`).join("\n")).hatalar).toHaveLength(1);
  });
});

describe("kilavuzSirala", () => {
  const k = (id: string, revizyon: string, yayinda: boolean, yayinTarihi: string | null): TeslimKilavuzu => ({ id, dil: "en", revizyon, yayinda, yayinTarihi });
  it("aynı gün yayınlananlarda da yayındaki revizyon ilk sırada; eskiler yeniden eskiye, tarihsiz sonda", () => {
    const g = "2026-12-29";
    const liste = [k("a", "TEST r7", false, g), k("b", "TEST r2", false, null), k("c", "TEST r10", false, g), k("d", "TEST r11", true, g), k("e", "TEST r1", false, "2026-12-10")];
    expect(kilavuzSirala(liste).map((x) => x.id)).toEqual(["d", "c", "a", "e", "b"]);
    expect(kilavuzSirala([k("yeni", "r2", false, g), k("yayinda", "r1", true, null)])[0].id).toBe("yayinda");
  });
});

describe("makineler", () => {
  const liste = makineler(
    [kayit("de2", "PK-10", "2026-02-01"), kayit("de1", "PK-2", "2025-02-01", "Alfa GmbH"), kayit("en1", "PK-2", "2025-02-01"), kayit("de1", "pk-3", "2025-03-01", "Beta"), kayit("de2", "PK-3", "2026-03-01"), kayit("yok", "PK-9", "2026-01-01")],
    KIL,
  );

  it("güncel revizyonu almayan önce; harf farkı aynı makine; eski müşteri korunur; dil ayrı izlenir", () => {
    expect(liste.map((m) => [m.seri, m.musteri, m.eksikDiller, m.belgeler.length])).toEqual([
      ["PK-2", "Alfa GmbH", ["de"], 2],
      ["pk-3", "Beta", [], 2],
      ["PK-10", null, [], 1],
    ]);
  });

  it("o dilde yayında kılavuz kalmadıysa iletilecek revizyon yoktur", () => {
    expect(makineler([kayit("de1", "A", "2025-01-01")], [KIL[0]])[0].eksikDiller).toEqual([]);
  });

  it("iletildi listesi yapıştırma biçimindedir ve yeniden okunur", () => {
    expect(seriListesi(eksikListesi(liste, "de")).satirlar).toEqual([{ seri: "PK-2", musteri: "Alfa GmbH" }]);
    expect(eksikListesi(liste, "en")).toBe("");
  });

  it("CSV: Türkçe Excel biçimi, tırnak kaçışı, formül etkisiz", () => {
    const csv = teslimCsv(makineler([kayit("de1", "=1+1", "2025-01-01", 'A "B"; C')], KIL));
    expect(csv.startsWith('\uFEFF"Seri no";')).toBe(true);
    expect(csv).toContain(`"'=1+1";"A ""B""; C";"DE";"r1";"2025-01-01";"güncel revizyon iletilmedi"\r\n`);
  });
});
