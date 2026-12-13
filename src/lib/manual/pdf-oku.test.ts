import { describe, expect, it } from "vitest";
import {
  BASLIK_ISARETI,
  type IsleGirdisi,
  paketUret,
  yaziBasligi,
} from "./isle";
import { katmanlar, sayfaMetni } from "./pdf-oku";

type Oge = { x: number; y: number; w: number; h: number; s: string };
/** Bir satırı tek öğe olarak verir (genişlik yaklaşık: harf başına 0,5 em). */
const o = (x: number, y: number, s: string, h = 10): Oge => ({
  x,
  y,
  w: s.length * h * 0.5,
  h,
  s,
});
/** Alt alta satırlar (satır aralığı 1,2 em). */
const paragraf = (x: number, y: number, satirlar: string[], h = 10) =>
  satirlar.map((s, i) => o(x, y - i * h * 1.2, s, h));
const satirlari = (t: string) => t.split("\n");

describe("sayfaMetni: okuma sırası", () => {
  it("akışta ters gelen bloklar (JUKI: başlık içeriğinden sonra, adımlar 3-2-1) yukarıdan aşağı okunur", () => {
    const ogeler = [
      ...paragraf(50, 500, [
        "3) Third step of the procedure",
        "continues here.",
      ]),
      ...paragraf(50, 600, [
        "2) Second step of the procedure",
        "continues here.",
      ]),
      ...paragraf(50, 700, [
        "1) First step of the procedure",
        "continues here.",
      ]),
      o(50, 760, "1. Operating procedure"),
    ];
    const t = sayfaMetni(ogeler);
    const sira = [
      "1. Operating procedure",
      "1) First",
      "2) Second",
      "3) Third",
    ].map((k) => t.indexOf(k));
    expect(sira.every((v) => v >= 0)).toBe(true);
    expect([...sira].sort((a, b) => a - b)).toEqual(sira);
  });

  it("tablo hücresinin satırları bir arada kalır (dar sütun aralığında satır satır karışmaz)", () => {
    // Akış hücre hücre gelir: 1. sütun hücresi (3 satır), sonra 2. sütun hücresi (2 satır); sütun aralığı ~1 em.
    const ogeler = [
      ...paragraf(
        60,
        700,
        ["When tilting the sewing", "machine, the buzzer", "beeps."],
        9,
      ),
      ...paragraf(200, 700, ["Turn OFF the power", "before tilting."], 9),
    ];
    const t = sayfaMetni(ogeler);
    expect(t).toContain("When tilting the sewing\nmachine, the buzzer\nbeeps.");
    expect(t).toContain("Turn OFF the power\nbefore tilting.");
  });

  it("dar hücrenin altındaki geniş not hücreye bağlanmaz; tablo satırı bütün kalır (RIDGID s.9 uzatma kablosu)", () => {
    // Akış: 25' | 14 AWG | 50' | 12 AWG | tam genişlikte not. Not "12 AWG" hücresine bağlanınca "50'" tablodan kopuyordu.
    const ogeler = [
      o(82, 358, "Cord Length", 9),
      o(213, 358, "Wire Size", 9),
      o(100, 343, "25'", 9),
      o(216, 343, "14 AWG", 9),
      o(100, 328, "50'", 9),
      o(216, 328, "12 AWG", 9),
      o(94, 313, "** Used on 12 gauge - 20 amp circuit", 9),
      o(96, 297, "NOTE: AWG = American Wire Gauge", 9),
    ];
    const t = sayfaMetni(ogeler).replace(/\n/g, " ");
    expect(t).toContain("25' 14 AWG 50' 12 AWG ** Used on 12 gauge");
  });

  it("ilk satırı sağdan başlayan paragrafın sola uzanan devam satırı paragrafta kalır", () => {
    const ogeler = [
      o(150, 600, "Keep switch 4 pressed for three sec-", 9),
      o(60, 589, "onds under the target setting screen to reset it.", 9),
    ];
    expect(sayfaMetni(ogeler)).toContain(
      "Keep switch 4 pressed for three sec-\nonds under the target",
    );
  });

  it("solda şekil etiketleri, sağda metin olan alt alta bölümler (JUKI s.17) bölüm bölüm okunur", () => {
    const bolum = (y: number, no: number, metin: string) => [
      o(40, y, `${no}. Section ${no}`, 12),
      ...["A", "B", "1", "2", "C", "D"].map((l, i) =>
        o(50 + (i % 3) * 40, y - 40 - Math.floor(i / 3) * 40, l, 8),
      ),
      ...paragraf(330, y - 20, [
        `${metin} line one of the text`,
        `${metin} line two of the text`,
        `${metin} line three of it`,
      ]),
    ];
    const ogeler = [...bolum(760, 17, "Tension"), ...bolum(520, 18, "Spring")];
    const t = sayfaMetni(ogeler);
    const i17 = t.indexOf("17. Section 17");
    const iTension = t.indexOf("Tension line one");
    const i18 = t.indexOf("18. Section 18");
    const iSpring = t.indexOf("Spring line one");
    expect(i17).toBeLessThan(iTension);
    expect(iTension).toBeLessThan(i18);
    expect(i18).toBeLessThan(iSpring);
  });

  it("satır sonu tirelemesi bloğu bölmez", () => {
    const t = sayfaMetni([
      o(100, 300, "nachdem Sie sich vergewis"),
      o(225, 300, "-"),
      o(100, 288, "sert haben, dass der Motor steht."),
    ]);
    expect(t).toBe(
      "nachdem Sie sich vergewis-\nsert haben, dass der Motor steht.",
    );
  });

  it("içindekiler satırı (başlık, nokta dizisi, sayfa no akışta ayrı ve farklı boyda) tek satır olur", () => {
    const ogeler: Oge[] = [];
    [
      ["1. Introduction", "10"],
      ["2. Glossary", "11"],
      ["3. Package contents", "12"],
    ].forEach(([b, n], i) => {
      const y = 530 - i * 14;
      const baslik = o(28, y, b, 8);
      ogeler.push(
        baslik,
        { ...o(367, y, n, 7) },
        {
          x: baslik.x + baslik.w + 4,
          y,
          w: 360 - (baslik.x + baslik.w + 4),
          h: 8,
          s: "........................................",
        },
      );
    });
    const t = satirlari(sayfaMetni(ogeler));
    expect(t[0]).toMatch(/^1\. Introduction \.+ 10$/);
    expect(t[1]).toMatch(/^2\. Glossary \.+ 11$/);
    expect(t[2]).toMatch(/^3\. Package contents \.+ 12$/);
  });

  it("solda tek başına duran numara sağındaki bloğun ilk satırına katılır (3M: '3  E-Stop Switch')", () => {
    const ogeler = [
      o(57, 449, "3"),
      ...paragraf(82, 449, [
        "E-Stop Switch",
        "The E-Stop switch kills electrical power and",
        "exhausts air pressure.",
      ]),
    ];
    expect(satirlari(sayfaMetni(ogeler))[0]).toBe("3 E-Stop Switch");
  });
});

describe("sayfaMetni: başlık işareti", () => {
  it("gövdeden belirgin büyük kısa satır işaretlenir; uyarı etiketi (NOTICE) işaretlenmez ve başlığa eklenmez", () => {
    const ogeler = [
      o(36, 700, "Forklift Safety", 15),
      ...paragraf(36, 680, [
        "Be sure the load is secure before moving it",
        "and keep the forks low.",
      ]),
      o(116, 600, "NOTICE", 15),
      ...paragraf(116, 585, [
        "Do not lift the unit by the cabinet panels.",
        "Use the base frame only.",
      ]),
    ];
    const t = satirlari(sayfaMetni(ogeler));
    expect(t).toContain(`${BASLIK_ISARETI}Forklift Safety`);
    expect(
      t.some((l) => l.includes("NOTICE") && l.startsWith(BASLIK_ISARETI)),
    ).toBe(false);
    expect(t.some((l) => /Safety NOTICE/.test(l))).toBe(false);
  });

  it("büyük puntolu tablo sayfasında (bakım çizelgesi) satırlar başlık sayılmaz; yalnızca en büyük boy", () => {
    const ogeler = [o(36, 760, "Maintenance Schedule", 20)];
    for (let i = 0; i < 10; i++)
      ogeler.push(o(36, 720 - i * 20, `Row ${i} check something`, 15));
    for (let i = 0; i < 20; i++)
      ogeler.push(o(300, 720 - i * 12, "small body text line here", 10));
    const t = satirlari(sayfaMetni(ogeler));
    expect(t.filter((l) => l.startsWith(BASLIK_ISARETI))).toEqual([
      `${BASLIK_ISARETI}Maintenance Schedule`,
    ]);
  });
});

describe("katmanlar: üst üste basılmış metin", () => {
  it("aynı yere basılmış ikinci katman ayrı okunur (Avantco s.5: numaralı ve madde işaretli iki sürüm)", () => {
    const adimlar = [
      "Be sure the grinder is unplugged.",
      "Attach grinder head to motor.",
      "Slide the stuffing plate onto auger.",
      "Slide one of the stuffing tubes on.",
      "Firmly screw the grinder ring on.",
      "Recommended for two people.",
    ];
    const a = paragraf(
      60,
      600,
      adimlar.map((x, i) => `${i + 1}. ${x}`),
    );
    const b = paragraf(
      60,
      600,
      adimlar.map((x) => `• ${x}`),
    );
    expect(katmanlar([...a, ...b])).toHaveLength(2);
    const t = sayfaMetni([...a, ...b]);
    expect(t).toContain(
      "1. Be sure the grinder is unplugged.\n2. Attach grinder head to motor.",
    );
    expect(t).toContain(
      "• Be sure the grinder is unplugged.\n• Attach grinder head to motor.",
    );
  });

  it("aynı metin aynı yere iki kez basılmışsa (gölge efekti) bir kez yazılır; sayfa no nokta dizisinin üstüne düşmesi katman değildir", () => {
    const k = katmanlar([
      o(295, 728, "User Manual", 48),
      o(295, 728, "User Manual", 48),
      o(28, 532, "...................."),
      o(90, 532, "10", 7),
    ]);
    expect(k).toHaveLength(1);
    expect(k[0].filter((x) => x.s === "User Manual")).toHaveLength(1);
  });
});

describe("yaziBasligi: büyük yazılı satır başlık mı", () => {
  it.each([
    "Forklift Safety",
    "Maintenance Schedule",
    "Restarting Procedure",
    "PLC (Programmable Logistical Controller)",
  ])("%s başlık", (t) => {
    expect(yaziBasligi(t)).not.toBeNull();
  });
  it.each([
    "NOTICE",
    "WARNING",
    "www.example.com",
    "Be sure the load is secure. Then lift.",
    "ends with a colon:",
    "12",
    "the lowercase start",
  ])("%s başlık değil", (t) => {
    expect(yaziBasligi(t)).toBeNull();
  });
});

describe("paketUret: işaretli büyük yazı", () => {
  const meta: Omit<IsleGirdisi, "sayfalar"> = {
    firma: { slug: "f", ad: "F" },
    urun: { slug: "u", ad: "U", model: "M" },
    kilavuz: {
      dil: "en",
      revizyon: "1",
      yayinTarihi: "2026-01-01",
      pdfUrl: "https://x/y.pdf",
    },
  };
  const govde =
    "The compressor must be installed on a level floor with enough room around it for service and airflow. ".repeat(
      3,
    );
  it("numarasız büyük yazı bölüm açar; aynı sayfada tekrar eden büyük harfli satır (şekil yazısı) açmaz", () => {
    const s = paketUret({
      ...meta,
      sayfalar: [
        `${BASLIK_ISARETI}Installing\n${govde}\nOIL BRAND #7\n${govde}\nOIL BRAND #7`,
        `${BASLIK_ISARETI}Electrical Installation\n${govde}`,
      ],
    });
    const basliklar = s.paket!.parcalar.map((c) => c.baslik);
    expect(basliklar).toContain("Installing");
    expect(basliklar).toContain("Electrical Installation");
    expect(basliklar).not.toContain("OIL BRAND #7");
    expect(s.paket!.parcalar.map((c) => c.metin).join(" ")).not.toContain(
      BASLIK_ISARETI,
    );
  });
});
