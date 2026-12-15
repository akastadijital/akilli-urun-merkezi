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

  it("satır hizalı arıza tablosu (sorun | nedenler | çözümler) satır satır okunur (EMAX s.37)", () => {
    // Akış sütun sütun: önce bütün sorun adları, sonra nedenler, sonra çözümler. Sütun aralığı satır aralığından geniş;
    // eskiden sütun sütun okunuyor, sorun adı nedeninden ve çözümünden kopuyordu.
    const ogeler = [
      o(80, 716, "Problem", 12),
      o(36, 685, "Excessive noise level"),
      o(36, 609, "Black residue on belt guards"),
      ...paragraf(36, 545, ["Low air pressure in storage", "tank while compressor runs"]),
      o(230, 716, "Possible Causes", 12),
      ...paragraf(200, 685, ["1. V-belts slipping", "2. Compressor defective (Bearing", "failure or rotor contact)"]),
      o(200, 637, "3. Enclosure panels not in place"),
      ...paragraf(200, 609, ["1. V-belts loose", "2. Sheave misaligned"]),
      o(200, 573, "3. Excessive belt wear"),
      ...paragraf(200, 545, ["1. Check valve installed between", "compressor & storage tank"]),
      o(440, 716, "Resolutions", 12),
      ...paragraf(390, 685, ["1. Adjust belt tension or replace belts", "2. Replace bearing; Contact EMAX", "Compressor"]),
      o(390, 637, "3. Install enclosure panels"),
      ...paragraf(390, 609, ["1. Adjusted belt tension", "2. Align sheaves"]),
      o(390, 573, "3. Replace belts"),
      o(390, 545, "1. Remove check valve"),
    ];
    const t = sayfaMetni(ogeler);
    const sira = [
      "Excessive noise level",
      "1. V-belts slipping",
      "1. Adjust belt tension or replace belts",
      "3. Install enclosure panels",
      "Black residue on belt guards",
      "1. V-belts loose",
      "3. Replace belts",
      "Low air pressure in storage",
      "1. Check valve installed between",
      "1. Remove check valve",
    ].map((s) => t.indexOf(s));
    expect(sira.every((i) => i >= 0)).toBe(true);
    expect(sira).toEqual([...sira].sort((a, b) => a - b));
  });

  it("eşit genişlikte iki sütunlu düzyazı, paragraf başları hizalı olsa da sütun sütun okunur (3M teknik özellikler)", () => {
    const ogeler = [
      o(54, 708, "1. Power Requirements:"),
      ...paragraf(72, 684, [
        "Electrical – 115 VAC, 60 Hz, 3.8 A (440 watts)",
        "Pneumatic – 6.5 bar gauge pressure [95 PSIG]",
        "110 litre/min at 15 boxes per minute",
      ]),
      o(54, 636, "2. Operating Rate:"),
      ...paragraf(72, 612, ["Up to 15 boxes per minute. Actual production", "rate is dependent on box size."]),
      o(324, 708, "4. Tape:"),
      ...paragraf(342, 684, ["Scotch brand pressure-sensitive film", "box sealing tapes."]),
      o(324, 636, "5. Tape Width:"),
      ...paragraf(342, 612, ["48 mm minimum to", "72 mm maximum"]),
    ];
    const t = sayfaMetni(ogeler);
    expect(t.indexOf("rate is dependent on box size.")).toBeLessThan(t.indexOf("4. Tape:"));
    expect(t).toContain("1. Power Requirements:\nElectrical");
  });

  it("üç sütunlu düzyazıda paragraf başları hizalı değilse tablo sayılmaz, sütun sütun okunur", () => {
    // Satır bantları arasında her sütunu kesen boşluk var ama paragraf başları 6 pt kaymış: tablo satırı değil.
    const sutun = (x: number, ad: string, kayma: number) => [
      ...paragraf(x, 706 - kayma, [1, 2, 3, 4].map((i) => `${ad} first paragraph line ${i}`)),
      ...paragraf(x, 630 - kayma, [1, 2, 3].map((i) => `${ad} second paragraph line ${i}`)),
      ...paragraf(x, 560 - kayma, [1, 2].map((i) => `${ad} third paragraph line ${i}`)),
    ];
    const ogeler = [...sutun(40, "Alpha", 0), ...sutun(240, "Bravo", 6), ...sutun(440, "Charl", 12)];
    const t = sayfaMetni(ogeler);
    expect(t.indexOf("Alpha third paragraph line 2")).toBeLessThan(t.indexOf("Bravo first paragraph line 1"));
    expect(t.indexOf("Bravo third paragraph line 2")).toBeLessThan(t.indexOf("Charl first paragraph line 1"));
  });

  it("tek satır ayırıcı (iki satır) tablo kanıtı sayılmaz; önceki okuma sırası korunur", () => {
    // İki satırlık hizalanma rastlantı olabilir: en az üç satır (iki ayırıcı) gerekir.
    const ogeler = [
      o(36, 700, "Air filter check"),
      o(36, 640, "Oil level check"),
      ...paragraf(200, 700, ["Remove the cover and inspect the element.", "Clean it with low pressure air.", "Refit the cover."]),
      ...paragraf(200, 640, ["Read the level at the sight glass.", "Top up with the specified oil."]),
    ];
    const t = sayfaMetni(ogeler);
    expect(t.indexOf("Oil level check")).toBeLessThan(t.indexOf("Remove the cover"));
  });

  it("sütunlara dökülmüş numaralı parça listesi tablo sayılmaz, sütun sütun okunur (RIDGID PC1…PC13)", () => {
    const sutun = (x: number, ilk: number, adlar: string[]) =>
      adlar.map((ad, i) => o(x, 245 - i * 25, `PC${ilk + i} ${ad}`, 9));
    const ogeler = [
      ...sutun(76, 1, ["Saw Body", "Fence", "10 inch Carbide Tipped Blade", "Miter Gauge", "Blade Guard Assembly"]),
      ...sutun(259, 6, ["Anti-Kickback Pawls", "Throat Plate", "Open End Blade Wrench", "Closed End Blade Wrench", "Push Stick"]),
      ...sutun(398, 11, ["Stand Part 1", "Stand Part 2", "Stand Legs"]),
    ];
    const t = sayfaMetni(ogeler);
    expect(t.indexOf("PC5 Blade Guard Assembly")).toBeLessThan(t.indexOf("PC6 Anti-Kickback Pawls"));
    expect(t.indexOf("PC10 Push Stick")).toBeLessThan(t.indexOf("PC11 Stand Part 1"));
  });

  it("hata kodu tablosunda yalnız koddan oluşan sütun (E070) liste sayılmaz; kod açıklamasıyla aynı satırda okunur (JUKI s.58)", () => {
    // Akış sütun sütun: önce bütün kodlar, sonra açıklamalar, nedenler, denetimler. Kod hücresi tek başına "E070": eskiden
    // numaralı liste sanılıyor, bütün kodlar alt alta okunup açıklamalarından kopuyordu (asistan E070'i bulamıyordu).
    const satir = [
      { y: 283, kod: "E070", ad: ["Slip of belt"], neden: ["• When the machine head is locked.", "• When sewing extra-heavy material."], bak: ["• Check whether the belt is too loose."] },
      { y: 246, kod: "E071", ad: ["Disconnection of motor", "output connector"], neden: ["• When the motor connector is loose."], bak: ["• Check the connector for looseness."] },
      { y: 215, kod: "E072", ad: ["Overload of motor at", "the time of turning ON"], neden: ["• When the pulley does not turn."], bak: ["• Check that the pulley turns by hand."] },
      { y: 185, kod: "E079", ad: ["Overload during sewing"], neden: ["• When the load is too heavy."], bak: ["• Turn OFF the power and check the load."] },
    ];
    const ogeler = [
      o(66, 310, "Code", 8),
      ...satir.map((r) => o(66, r.y, r.kod, 8)),
      o(110, 310, "Description", 8),
      ...satir.flatMap((r) => paragraf(110, r.y, r.ad, 8)),
      o(230, 310, "Cause", 8),
      ...satir.flatMap((r) => paragraf(230, r.y, r.neden, 8)),
      o(420, 310, "Items to be checked", 8),
      ...satir.flatMap((r) => paragraf(420, r.y, r.bak, 8)),
    ];
    const t = sayfaMetni(ogeler);
    const sira = satir.flatMap((r) => [r.kod, r.ad[0], r.neden[0], r.bak[0]]).map((s) => t.indexOf(s));
    expect(sira.every((i) => i >= 0)).toBe(true);
    expect(sira).toEqual([...sira].sort((a, b) => a - b));
    expect(t).toContain("E070\nSlip of belt");
  });

  it("tablo satırında üst çizgideki ondalık kayma hücre sırasını bozmaz (3M arıza tablosu: çözüm sorundan önce okunmaz)", () => {
    const satir = [
      { y: 300, sorun: "Drive belts break", neden: "Worn belt", cozum: "Replace belt" },
      { y: 277, sorun: "Belt slips", neden: "Low tension", cozum: "Adjust tension" },
      { y: 254, sorun: "Motor stops", neden: "Overload", cozum: "Reset breaker" },
    ];
    const ogeler = [
      o(54, 330, "Problem"),
      ...satir.map((r) => o(54, r.y, r.sorun)),
      o(229, 330, "Cause"),
      ...satir.map((r) => o(229, r.y, r.neden)),
      o(404, 330, "Correction"),
      ...satir.map((r) => o(404, r.y + 0.4, r.cozum)),
    ];
    const t = sayfaMetni(ogeler);
    const sira = satir.flatMap((r) => [r.sorun, r.neden, r.cozum]).map((s) => t.indexOf(s));
    expect(sira.every((i) => i >= 0)).toBe(true);
    expect(sira).toEqual([...sira].sort((a, b) => a - b));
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
