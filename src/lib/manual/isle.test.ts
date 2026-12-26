import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { denetle } from "./paket";
import { baslikMi, paketUret, rakamBagliOnar, sutunGecisiOnar, type IsleGirdisi } from "./isle";
import { pdfSayfalari } from "./pdf-oku";

const META: Omit<IsleGirdisi, "sayfalar"> = {
  firma: { slug: "ornek", ad: "Örnek A.Ş." },
  urun: { slug: "pk-200", ad: "Paketleme", model: "PK-200" },
  kilavuz: {
    dil: "en",
    revizyon: "Rev. 1",
    yayinTarihi: "2026-12-08",
    pdfUrl: "https://x.test/k.pdf",
  },
};
const uret = (sayfalar: string[], dil: "tr" | "en" | "de" = "en") =>
  paketUret({ ...META, kilavuz: { ...META.kilavuz, dil }, sayfalar });

const GOVDE = "The machine must be cleaned every week with a soft cloth and mild detergent to keep it running well.";

describe("baslikMi", () => {
  it("Türkçe harfle süren başlık ölçü ya da cümle sanılmaz", () => {
    for (const t of ["2 GÜVENLİK", "1 AÇIKLAMA", "3 GÖVDE", "5 MÜŞTERİ HİZMETLERİ", "4 VİDALAR", "6 AĞIRLIK", "7 Güvenlik", "8 Şalter ve bağa"]) {
      expect(baslikMi(t), t).not.toBeNull();
    }
    for (const t of ["2 g yağ", "12 mm vida", "230 V", "6 bar basınç", "5 m"]) expect(baslikMi(t), t).toBeNull();
  });

  it("GÜVENLİK bölümü önceki bölüme karışmaz", () => {
    const r = uret(
      [
        "1 GENEL BİLGİ\nBu makine kuru iç mekânda, düz bir zeminde kullanılmak için tasarlanmıştır.",
        "2 GÜVENLİK\nUYARI: Bakımdan önce ana şalteri kapatın ve fişi çekin.",
        "3 BAKIM\nHava filtresini her 500 saatte bir değiştirin ve kutusunu temizleyin.",
      ],
      "tr",
    );
    expect(r.paket?.parcalar.map((p) => [p.baslik, p.sayfaBaslangic, p.risk])).toEqual([
      ["1 GENEL BİLGİ", 1, false],
      ["2 GÜVENLİK", 2, true],
      ["3 BAKIM", 3, false],
    ]);
  });

  it("numaralı, bölüm adlı ve BÜYÜK HARF başlıkları tanır", () => {
    expect(baslikMi("3.2. Mesh Bed Leveling")).toEqual({
      seviye: 2,
      metin: "3.2. Mesh Bed Leveling",
    });
    expect(baslikMi("4. Handling")).toEqual({
      seviye: 1,
      metin: "4. Handling",
    });
    expect(baslikMi("SAFETY INSTRUCTIONS")?.seviye).toBe(2);
    expect(baslikMi("Chapter 3")?.seviye).toBe(1);
  });
  it("cümleleri, ölçüleri ve kısa hücreleri başlık saymaz", () => {
    expect(baslikMi("Clean the machine weekly.")).toBeNull();
    expect(baslikMi("4x4 grid across the sheet")).toBeNull();
    expect(baslikMi("3 mm hex key")).toBeNull();
    expect(baslikMi("PETG")).toBeNull();
  });
  it("'X IS Y' / 'X ARE Y' biçimli BÜYÜK HARF cümleyi başlık saymaz", () => {
    expect(baslikMi("BELTS ARE MOVING")).toBeNull();
    expect(baslikMi("THIS IS IMPORTANT")).toBeNull();
    expect(baslikMi("WHAT IS NEW")).toBeNull();
    expect(baslikMi("MAINTENANCE")?.seviye).toBe(2);
  });
});

describe("paketUret", () => {
  const sayfalar = [
    `Acme PK-200 Manual\n1\nContents\n1. Introduction ........ 3\n2. Cleaning ........ 4\n3. Errors ........ 5\n4. Safety ........ 6\n5. Index ........ 7\n6. Notes ........ 8`,
    `Acme PK-200 Manual\n3\n1. Introduction\n${GOVDE}\nSecond paragraph about use.\n\n2. Cleaning\n${GOVDE} exam-\nple of hyphen.`,
    `Acme PK-200 Manual\n4\n3. Errors\nError E-12 Pressure sensor fault\nError E-30 Door open\n\n4. Safety\nHigh voltage inside the cabinet. Lock out before service.`,
  ];

  it("üst bilgi, sayfa numarası ve içindekileri atar; başlık başına parça üretir", () => {
    const s = uret(sayfalar);
    expect(s.paket).not.toBeNull();
    const p = s.paket!.parcalar;
    expect(p.map((c) => c.baslik)).toEqual(["1. Introduction", "2. Cleaning", "3. Errors", "4. Safety"]);
    expect(p.map((c) => c.sayfaBaslangic)).toEqual([2, 2, 3, 3]);
    expect(p.every((c) => !c.metin.includes("Acme PK-200 Manual") && !c.metin.includes("Contents"))).toBe(true);
    expect(p[1].metin).toContain("example of hyphen");
  });

  it("riskli bölümü işaretler ve paket denetimden geçer", () => {
    const s = uret(sayfalar);
    // "3. Errors" bölümünde "Pressure sensor" geçtiği için o da riskli (basınç sözlüğü).
    expect(s.paket!.parcalar.map((c) => c.risk)).toEqual([false, false, true, true]);
    expect(denetle(s.paket).hatalar).toEqual([]);
    expect(s.ozet.riskli).toBe(2);
  });

  it("hata kodlarını sayfasıyla çıkarır ve uyarır", () => {
    const s = uret(sayfalar);
    expect(s.paket!.hataKodlari.map((h) => [h.kod, h.sayfa])).toEqual([
      ["Error E-12", 3],
      ["Error E-30", 3],
    ]);
    expect(s.paket!.hataKodlari[0].anlam).toBe("Pressure sensor fault");
    expect(s.uyarilar.some((u) => u.includes("2 hata kodu"))).toBe(true);
  });

  it("uzun bölümü parçalara böler; riskli bölümün tüm parçaları riskli olur", () => {
    const uzun = Array.from({ length: 30 }, (_, i) => `Step ${i}: ${GOVDE}`).join("\n\n");
    const s = uret([`1. Service\nDisconnect power and use lockout tagout first.\n\n${uzun}`], "tr");
    const p = s.paket!.parcalar;
    expect(p.length).toBeGreaterThan(1);
    expect(p[1].baslik).toBe("1. Service (bölüm 2)");
    expect(p.every((c) => c.risk)).toBe(true);
    expect(denetle(s.paket).hatalar).toEqual([]);
  });

  it("madde listesi numaralarını bölüm başlığı saymaz", () => {
    const s = uret([
      `1. Setup\n${GOVDE}\n\n2. Operation\n${GOVDE}\n7. Scan the code with your phone\n\n3. Maintenance\n${GOVDE}\n\n4. Troubleshooting\n${GOVDE}`,
    ]);
    expect(s.paket!.parcalar.map((c) => c.baslik)).toEqual([
      "1. Setup",
      "2. Operation",
      "3. Maintenance",
      "4. Troubleshooting",
    ]);
  });

  it("taranmış PDF'i (metin yok) reddeder", () => {
    const s = uret(["", "  ", "3", ""]);
    expect(s.paket).toBeNull();
    expect(s.hata).toMatch(/taranmış/);
  });

  it("metinsiz sayfayı uyarıda sayar", () => {
    const s = uret([...sayfalar, "", ""]);
    expect(s.ozet.metinsizSayfa).toBe(2);
    expect(s.uyarilar.some((u) => u.includes("2 sayfada seçilebilir metin yok"))).toBe(true);
  });

  it("kılavuzda olmayan hiçbir şey eklemez: her parça metni kaynak sayfadan gelir", () => {
    const s = uret(sayfalar);
    const kaynak = sayfalar.join(" ").replace(/-\n/g, "").replace(/\s+/g, " ");
    for (const c of s.paket!.parcalar) for (const kelime of c.metin.split(/\s+/)) expect(kaynak).toContain(kelime);
  });
});

const PRUSA = "testverisi/prusa-mini/prusa3d_manual_mini_en.pdf";
describe.skipIf(!existsSync(PRUSA))("gerçek kılavuz (Prusa MINI+, 55 sayfa)", () => {
  it("makul bölümlerle işlenir, paket geçerli, riskler işaretli", async () => {
    const r = await pdfSayfalari(new Uint8Array(readFileSync(PRUSA)));
    expect(r.tamam).toBe(true);
    if (!r.tamam) return;
    const s = paketUret({ ...META, sayfalar: r.sayfalar });
    expect(s.paket).not.toBeNull();
    const p = s.paket!.parcalar;
    expect(p.length).toBeGreaterThan(60);
    expect(p.length).toBeLessThan(160);
    expect(p.some((c) => /^9\.13\./.test(c.baslik))).toBe(true);
    expect(p.find((c) => /^4\.4\./.test(c.baslik))?.sayfaBaslangic).toBe(14);
    expect(p.every((c) => c.sayfaBaslangic >= 1 && c.sayfaBitis <= 55 && c.sayfaBitis >= c.sayfaBaslangic)).toBe(true);
    expect(s.ozet.riskli).toBeGreaterThan(30);
    expect(denetle(s.paket).hatalar).toEqual([]);
  }, 120_000);
});

describe("pdfSayfalari", () => {
  it("PDF olmayan dosyayı reddeder", async () => {
    const r = await pdfSayfalari(new TextEncoder().encode("MZ not a pdf"));
    expect(r).toEqual({ tamam: false, neden: "Dosya geçerli bir PDF değil." });
  });
  it("bozuk PDF'te anlaşılır hata verir", async () => {
    const r = await pdfSayfalari(new TextEncoder().encode("%PDF-1.4\ngarbage"));
    expect(r.tamam).toBe(false);
  });
});

describe("paketUret: emniyet korumaları", () => {
  const sayfa = (n: number, govde: string) => `ACME PK-200 Kullanım Kılavuzu\nUYARI: Yüksek voltaj\n${govde}\n${n}`;
  const girdi = (sayfalar: string[]) => ({
    sayfalar,
    firma: { slug: "f", ad: "F" },
    urun: { slug: "u", ad: "U", model: "M" },
    kilavuz: {
      dil: "tr" as const,
      revizyon: "r1",
      yayinTarihi: "2026-01-01",
      pdfUrl: "https://x/y.pdf",
    },
  });

  it("her sayfada tekrar eden uyarı satırı üst bilgi sayılıp silinmez", () => {
    const s = paketUret(
      girdi(
        [1, 2, 3, 4, 5, 6].map((n) =>
          sayfa(n, `1.${n} Bölüm ${n}\nBu bölüm ${n} için ayrıntılı çalışma adımları ve notlar burada yazılıdır.`),
        ),
      ),
    );
    expect(s.paket).not.toBeNull();
    expect(s.paket!.parcalar.some((p) => /Yüksek voltaj/.test(p.metin))).toBe(true);
  });

  it("NUL ve eşleşmeyen vekil karakterler temizlenir", () => {
    const s = paketUret(
      girdi([
        sayfa(1, "1 Giriş\nBu metinde \u0000 gizli NUL ve \uD800 yalnız vekil karakter bulunuyor, uzunca bir cümle."),
      ]),
    );
    expect(s.paket).not.toBeNull();
    const m = s.paket!.parcalar.map((p) => p.metin).join(" ");
    expect(m).not.toMatch(/[\u0000\uD800]/);
  });
});

describe("sinyal sözcükleri başlık değildir (gerçek sektör kılavuzları)", () => {
  it.each([
    "WARNING",
    "CAUTION",
    "NOTICE",
    "DANGER",
    "NOTE",
    "IMPORTANT",
    "WARNUNG",
    "VORSICHT",
    "ACHTUNG",
    "HINWEIS",
    "GEFAHR",
    "UYARI",
    "DİKKAT",
    "TEHLİKE",
    "ÖNEMLİ",
    "WARNING!",
    "! CAUTION",
  ])("%s", (s) => expect(baslikMi(s)).toBeNull());
  it("sinyal sözcüğüyle başlayan gerçek başlık yine başlıktır", () => {
    expect(baslikMi("SAFETY WARNINGS FOR TABLE SAWS")).not.toBeNull();
  });
  it("aynı başlık farklı yerlerde tekrar etse de riskler doğrulayıcıyla uyumlu, kısa parça kalmaz", () => {
    const sayfalar = [
      `MAKING CUTS\n${GOVDE}\nKeep hands away from the rotating blade to avoid injury.`,
      `ADJUSTMENTS\n${GOVDE}`,
      `MAKING CUTS\n${GOVDE}`,
      `PARTS\nok.\nSERVICE\n${GOVDE}`,
    ];
    const s = paketUret({ ...META, sayfalar });
    expect(s.hata, s.hatalar.join(" | ")).toBeUndefined();
    expect(denetle(s.paket).hatalar).toEqual([]);
    expect(s.paket!.parcalar.filter((c) => c.baslik === "MAKING CUTS").every((c) => c.risk)).toBe(true);
  });
});

const SEKTOR = [
  "testverisi/ambalaj-3m-800r3/kilavuz.pdf",
  "testverisi/gida-avantco-177mg/kilavuz.pdf",
  "testverisi/agac-ridgid-r4540/kilavuz.pdf",
  "testverisi/kompresor-emax/kilavuz.pdf",
  "testverisi/tarim-abi-capa/kilavuz.pdf",
  "testverisi/tekstil-juki-ddl8700/kilavuz.pdf",
];
describe("gerçek sektör kılavuzları otomatik işlenir ve doğrulayıcıdan geçer", () => {
  it.each(SEKTOR.filter((f) => existsSync(f)))(
    "%s",
    async (f) => {
      const r = await pdfSayfalari(new Uint8Array(readFileSync(f)));
      expect(r.tamam).toBe(true);
      if (!r.tamam) return;
      const s = paketUret({ ...META, sayfalar: r.sayfalar });
      expect(s.hata, s.hatalar.slice(0, 3).join(" | ")).toBeUndefined();
      expect(denetle(s.paket).hatalar).toEqual([]);
      expect(s.paket!.parcalar.some((c) => /^(WARNING|CAUTION|NOTICE|DANGER|NOTE)$/i.test(c.baslik))).toBe(false);
    },
    120_000,
  );
});

describe("cümle parçası başlık değildir (EMAX, ABI kılavuzları)", () => {
  it.each([
    "NOTICE 4",
    "CAUTIONNOTICE",
    "MUST BE STOPPED!",
    "YOUR SAFETY IS INVOLVED!",
    "TAKE NOTE! THIS SAFETY ALERT SYMBOL IS",
    "HAZARDS. MAKE SURE ALL THE COMPONENTS ARE PROPERLY",
    "IMPROPERLY GROUNDED ELECTRICAL COMPONENTS ARE SHOCK",
    "AUTHORIZED PERSONNEL SHOULD INSTALL AND MAINTAIN THIS",
    "ALWAYS CHECK OIL IN GEARBOXES WITH",
    "PROLONGED EXPOSURE TO LOUD NOISE MAY",
    "ATTEMPT TO ADJUST THE ROTARY TILLER WHILE",
    "8. Remove the",
    "10. Check pressure settings in PLC; make",
    "1. ON Button: Press to start compressor",
    "11. Using the 5/8” x",
  ])("%s", (s) => expect(baslikMi(s)).toBeNull());
  it.each([
    "SAFETY RULES",
    "3.2. Mesh Bed Leveling",
    "1. Introduction",
    "CALIFORNIA PROPOSITION 65",
    "KICKBACKS",
    "7. Failed compressor pump",
    "TROUBLESHOOTING",
  ])("gerçek başlık kalır: %s", (s) => expect(baslikMi(s)).not.toBeNull());
});

describe("parça tablosu ve madde satırı başlık değil (Avantco, sihirbaz elle denemesi 2026-12-11)", () => {
  it("bir sayfada 10+ noktasız numaralı satır (parça listesi) bölüm açmaz; BÜYÜK HARF başlıklar kalır", () => {
    const tablo = Array.from({ length: 14 }, (_, i) => `${i + 1} ${["Hex Wrench", "Gear Box", "Bearing", "Seal Screw"][i % 4]}`).join("\n");
    const s = uret([`CLEANING INSTRUCTIONS\n${GOVDE}\n${GOVDE}`, `AFTER USE\n${GOVDE}\n${GOVDE}`, `Parts Key\n${tablo}\n${GOVDE}`]);
    expect(s.hata, s.hatalar.join(" | ")).toBeUndefined();
    const basliklar = s.paket!.parcalar.map((c) => c.baslik.replace(/ \(part \d+\)$/, ""));
    expect(basliklar).toContain("CLEANING INSTRUCTIONS");
    expect(basliklar).toContain("AFTER USE");
    expect(basliklar.some((b) => /^\d+ /.test(b))).toBe(false);
    expect(s.paket!.parcalar.map((c) => c.metin).join(" ")).toContain("14 Gear Box");
  });
  it("web adresi, okunamayan glifle biten ve numarası glifle ayrılmış satır başlık değil", () => {
    expect(baslikMi("4 www.AvantcoEquipment.com")).toBeNull();
    expect(baslikMi("LUBRICATE THE BLADE AND PLATE\uFFFD")).toBeNull();
    expect(baslikMi("11\uFFFD SAVE THESE INSTRUCTIONS")).toBeNull();
    expect(baslikMi("SAVE THESE INSTRUCTIONS")).not.toBeNull();
  });
  it("sayfa başındaki 'Parts Key' / 'Limited Warranty' bölüm açar; sayfa ortasındaki 'Warranty' açmaz", () => {
    const s = uret([`AFTER USE\n${GOVDE}\n${GOVDE}`, `Parts Key\n${GOVDE}`, `Equipment Limited Warranty\n${GOVDE}`]);
    const basliklar = s.paket!.parcalar.map((c) => `${c.sayfaBaslangic}|${c.baslik}`);
    expect(basliklar).toEqual(expect.arrayContaining(["2|Parts Key", "3|Equipment Limited Warranty"]));
    const orta = uret([`AFTER USE\n${GOVDE}\n${GOVDE}`, `${GOVDE}\n${GOVDE}\n${GOVDE}\nWarranty\n${GOVDE}`]);
    expect(orta.paket!.parcalar.some((c) => c.baslik === "Warranty")).toBe(false);
  });
});

describe("parçanın sayfası metninin sayfasıdır (Avantco: 3. sayfadaki uyarılar 1. sayfaya yazılıyordu)", () => {
  it("birden çok sayfaya yayılan başlıksız metin sayfa sınırından parçalanır, her parça kendi sayfasını taşır", () => {
    const sayfa = (n: number) => `Page ${n} text. ${GOVDE} ${GOVDE} ${GOVDE} ${GOVDE}`;
    const s = uret([sayfa(1), sayfa(2), sayfa(3)]);
    expect(s.hata, s.hatalar.join(" | ")).toBeUndefined();
    for (const c of s.paket!.parcalar) {
      const n = /Page (\d) text/.exec(c.metin)?.[1];
      expect(c.sayfaBaslangic, c.metin.slice(0, 40)).toBe(Number(n));
    }
    expect(s.paket!.parcalar.map((c) => c.sayfaBaslangic)).toEqual([1, 2, 3]);
  });
  it("sayfaya taşan kısa cümle ucu ayrı parça olmaz, önceki parçada kalır", () => {
    const s = uret([`Page 1 text. ${GOVDE} ${GOVDE} The plate must`, `be dry. ${GOVDE} ${GOVDE}`]);
    const metin = s.paket!.parcalar.map((c) => c.metin);
    expect(metin.some((m) => m.includes("The plate must be dry."))).toBe(true);
  });
});

describe("bozuk glif eşlemesi (JUKI: her 'i' U+0018 olarak gelir)", () => {
  it("sık geçen sözcük içi denetim karakteri doğru harfle onarılır", () => {
    const b = (t: string) => t.replace(/i/g, "\u0018");
    const govde = b(
      "Wind the bobbin thread until it is full. If the machine will not start, check the power switch. This is important for winding in the right direction.",
    );
    const s = uret([`1. Bobbin winding\n${govde}\n${govde}`, `2. Thread tension\n${govde}\n${govde}`]);
    expect(s.hata, s.hatalar.join(" | ")).toBeUndefined();
    const metin = s.paket!.parcalar.map((c) => c.metin).join(" ");
    expect(metin).toContain("Wind the bobbin thread until it is full");
    expect(metin).not.toMatch(/\u0018/);
  });
  it("aynı karaktere eşlenen '1' rakamı, rakam bağlamında 1 olur (canlı ölçüm: '3.i5 A', 'i50', 'E8ii')", () => {
    const b = (t: string) => t.replace(/[i1]/g, "\u0018");
    const govde = b(
      "Wind the bobbin thread until it is full. If the machine will not start, check the power switch. This is important for winding in the right direction.",
    );
    const sayili = b("1) Use fuse 3.15 A/250 V. Set 150 to 4000 sti/min. Error E811 and F101 mean overvoltage.");
    const s = uret([`1. Bobbin winding\n${govde}\n${sayili}\n${govde}`, `2. Thread tension\n${govde}\n${govde}`]);
    const metin = s.paket!.parcalar.map((c) => c.metin).join(" ");
    expect(metin).toContain("1) Use fuse 3.15 A/250 V. Set 150 to 4000 sti/min. Error E811 and F101 mean overvoltage.");
    expect(metin).toContain("Wind the bobbin thread until it is full");
  });
  it("rakamBagliOnar: yalnızca sayı alan bağlamlar (iğne sistemi, #, No./Nr., dipnot yıldızı) 1 olur; sözcüklere dokunmaz", () => {
    const x = "\u0018";
    expect(rakamBagliOnar(`Nadel DB x ${x} #9 bis #${x}${x} (134 #65 bis #75) DA x ${x} Oil Nr. ${x} Needle *${x} :`, x)).toBe(
      "Nadel DB x 1 #9 bis #11 (134 #65 bis #75) DA x 1 Oil Nr. 1 Needle *1 :",
    );
    expect(rakamBagliOnar(`400 W (${x}/2 PS) Oil No.${x} and/or`, x)).toBe("400 W (1/2 PS) Oil No.1 and/or");
    expect(rakamBagliOnar(`setting No. ${x}s turn ${x}t a x ${x}n`, x)).toBe(`setting No. ${x}s turn ${x}t a x ${x}n`);
  });
  it("rakamBagliOnar: harfli sözcüğe dokunmaz, rakama bitişiği ve adım numarasını 1 yapar", () => {
    const x = "\u0018";
    expect(rakamBagliOnar(`w${x}nd 3.${x}5 ${x}${x}204 F${x}0${x} ${x}) Check`, x)).toBe(`w${x}nd 3.15 11204 F101 1) Check`);
  });
  it("tek tük denetim karakteri harf sayılmaz", () => {
    const s = uret([`1. Cleaning\n${GOVDE} \u0018 ${GOVDE}`]);
    expect(s.paket!.parcalar.map((c) => c.metin).join(" ")).not.toMatch(/[a-z]\u0018|\u0018[a-z]/i);
  });
});

describe("kısımlara ayrılmış kılavuz (JUKI: her kısımda numara 1'den başlar, işlev tablosu numaralı satırlar içerir)", () => {
  const basliklar = (s: ReturnType<typeof uret>) => [...new Set(s.paket!.parcalar.map((c) => c.baslik.replace(/ \(part \d+\)$/, "")))];
  // Her sayfanın gövdesi farklı: sayfalarda tekrar eden satır üst/alt bilgi sayılıp atılır.
  let no = 0;
  const sayfa = (...satirlar: string[]) =>
    satirlar.map((x) => `${x}\nStep ${++no}: ${GOVDE} Keep record ${no} in the service log of this machine.`).join("\n");
  const TABLO = Array.from({ length: 8 }, (_, i) => `${22 + i * 9} Function row ${i}\n0 to 9`).join("\n");
  const kisimli = [
    sayfa("1. Installation"),
    sayfa("2. Installing the pedal sensor"),
    sayfa("3. attaching the needle"),
    sayfa("1. operating procedure of the sewing machine"),
    sayfa("2. Built-in panel"),
    sayfa("3. Function setting list") + `\n${TABLO}`,
    sayfa("4. Detailed explanation of functions") + "\n2. Select the item with keys 5 and 6\n4. Finish the optional input with key 4",
    sayfa("1. replacing the fuse"),
    sayfa("2. adjusting the machine head"),
    sayfa("3. Error codes"),
  ];
  it("her kısmın bölümleri ayrı; tablo satırları ve işlem adımları başlık olmaz; küçük harfli başlık tanınır", () => {
    const b = basliklar(uret(kisimli));
    for (const x of [
      "3. attaching the needle",
      "1. operating procedure of the sewing machine",
      "3. Function setting list",
      "4. Detailed explanation of functions",
      "1. replacing the fuse",
      "2. adjusting the machine head",
      "3. Error codes",
    ])
      expect(b, x).toContain(x);
    expect(b.some((x) => /^\d+ Function row/.test(x)), b.join(" | ")).toBe(false);
    expect(b).not.toContain("4. Finish the optional input with key 4");
  });
  it("tek kısımlı belgede bölümleme değişmez: aynı sayfadaki 1-2-3 adım listesi ve küçük harfli ölçü satırı başlık olmaz", () => {
    const b = basliklar(
      uret([
        sayfa("1. Safety"),
        sayfa("2. Installation") + "\n1. Remove the packing\n2. Lift the unit\n12 in.",
        sayfa("3. Operation"),
        sayfa("4. Maintenance") + "\n1. Turn off the power\n2. Open the cover",
        sayfa("5. Troubleshooting"),
      ]),
    );
    expect(b).toEqual(["1. Safety", "2. Installation", "3. Operation", "4. Maintenance", "5. Troubleshooting"]);
  });
});

describe("her sayfada tekrar eden uyarının ikinci satırı altlık sayılmaz (JUKI DE, sınav v0.1.94)", () => {
  it("bölünmüş sözcüğün devamı metinde kalır; gerçek altlık yine atılır", () => {
    const sayfalar = Array.from({ length: 6 }, (_, i) =>
      [`${i + 1}. EINSTELLEN DER HÖHE ${"ABCDEF"[i]}`, "WARNUNG:", "Führen Sie die Arbeit erst aus, nachdem Sie den Netzschalter ausgeschaltet und sich vergewis-",
        "sert haben, daß der Motor vollkommen stillsteht.", `Die Schraube ${i + 1} lösen und den Hebel ${"ABCDEF"[i]} in Pfeilrichtung drehen.`, "Musterfirma Handbuch"].join("\n"));
    const metin = uret(sayfalar, "de").paket!.parcalar.map((c) => c.metin).join("\n");
    expect(metin.match(/Motor vollkommen stillsteht/g)).toHaveLength(6);
    expect(metin).not.toContain("Musterfirma Handbuch");
  });
});

describe("sutunGecisiOnar", () => {
  const baslik = "RIVING KNIFE ASSEMBLY";
  const kilavuz = "Use the Anti-Kickback Pawls.";
  it("sütun geçişinde bölünen uyarı koşuluyla birleşir (RIDGID s.8)", () => {
    expect(sutunGecisiOnar(baslik, `${baslik} Kickback Pawls MUST be removed. Use all components. When making non-through cuts, the Anti-`, kilavuz)).toBe(
      `${baslik} Use all components. When making non-through cuts, the Anti-Kickback Pawls MUST be removed.`,
    );
  });
  it("birleşen sözcük kılavuzda yoksa ya da metin tireyle bitmiyorsa dokunulmaz", () => {
    const m = `${baslik} Blades MUST be removed. When making cuts, the Anti-`;
    expect(sutunGecisiOnar(baslik, m, kilavuz)).toBe(m);
    expect(sutunGecisiOnar(baslik, "A. B c.", kilavuz)).toBe("A. B c.");
  });
});
