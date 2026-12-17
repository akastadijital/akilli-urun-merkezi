import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { alintiMetni, alintiPenceresi, MAX_ALINTI } from "./alinti-pencere";

const paket = (yol: string) => JSON.parse(readFileSync(yol, "utf8")) as { parcalar: { baslik: string; sayfaBaslangic: number; metin: string }[] };
const NOT = "[TABLO]";

describe("alıntı penceresi", () => {
  it("kısa metin olduğu gibi; uzun metinde soruyla ilgisiz pencere baştan başlar", () => {
    expect(alintiMetni("Kısa metin.", "x", false, NOT)).toBe("Kısa metin.");
    const uzun = `Giriş cümlesi. ${"dolgu sözcük ".repeat(100)}`;
    const m = alintiMetni(uzun, "ilgisiz soru", false, NOT);
    expect(m.startsWith("Giriş cümlesi.")).toBe(true);
    expect(m.endsWith("…")).toBe(true);
    expect(m.length).toBeLessThanOrEqual(MAX_ALINTI + 2);
  });

  it("JUKI DE teknik veriler: 8700L sorusunda 8700L satırı görünür (önce baştan kesiliyordu, 7 mm yoktu)", () => {
    const c = paket("musteriler/juki/juki-ddl8700/islenmis/paket.de.json").parcalar.find((x) => x.sayfaBaslangic === 3 && /TECHNISCHE/.test(x.baslik))!;
    const m = alintiMetni(c.metin, "Wie lang kann ich den Stich bei der 8700L maximal stellen?", false, NOT);
    expect(m).toContain("DDL-8700L: Anwendung Für schwere Stoffe");
    expect(m).toContain("Stichlänge Max. 7 mm");
    expect(m.startsWith("…")).toBe(true);
  });

  it("Avantco parça listesi: MG22 plaka numaraları görünür", () => {
    const c = paket("musteriler/avantco/avantco-177mg/islenmis/paket.en.json").parcalar.find((x) => x.sayfaBaslangic === 7)!;
    const m = alintiMetni(c.metin, "got the 22 model, part numbers for the grinding plates?", false, NOT);
    expect(m).toContain("177MG2246 (MG22)");
    expect(m).toContain("177MG2247 (MG22)");
  });

  it("pencere sayının ortasından kesmez", () => {
    const metin = `${"a ".repeat(340)}[38.25] [39.75] sonrası ${"b ".repeat(200)}`;
    const { bas, son } = alintiPenceresi(metin, "x");
    const parca = metin.slice(bas, son);
    expect(parca).not.toMatch(/38\.2$|\[38$/);
  });

  it("karışık sayı tablosu ham gösterilmez, yerine not; tablo dışındaki cümleler kalır (tam alıntıda da)", () => {
    // EMAX s.8 boru tablosunun eski (karışık okunmuş) metni; paket sonra satır satır düzeltildi (2026-12-17).
    const c = {
      metin:
        `Never use plastic (PVC) pipe for compressed air. ${"Install the piping as shown. ".repeat(12)}Minimum Pipe Size For Compressed Air Lines ` +
        "250 ft. 1 100 ft. 3/4 1 50 ft. 3/4 1 25 ft. 3/4 3/4 3/4 1 SCFM 20 1 40 1 1 1 60 1 1 1-1/4 1-1/2 2 100 1-1/2 2 1-1/4 2 125 1-1/4 " +
        "1-1/2 2 150 2 2 2 200 3. Install appropriate ASME code safety valves.",
    };
    for (const tam of [false, true]) {
      const m = alintiMetni(c.metin, "air line run is about 250 ft and the compressor makes 100 scfm, smallest pipe size", tam, NOT);
      expect(m).toContain(NOT);
      expect(m).not.toContain("250 ft. 1 100 ft.");
      expect(m).not.toContain("1-1/2 2 1-1/4 2 125");
    }
  });
});

describe("alıntı penceresi: cümle başı (güvenlik incelemesi Ö1)", () => {
  it("çapa uzun bir yasak cümlesinin sonundaysa pencere cümle başından başlar, 'Do not' kesilmez", () => {
    const yasak = `Do not remove the belt guard ${"or open any covers of the drive unit ".repeat(14)}while the compressor motor is running.`;
    const metin = `${"Check the oil level daily. ".repeat(20)}${yasak} ${"Clean the cooler fins monthly. ".repeat(10)}`;
    const m = alintiMetni(metin, "can i open the guard while running", false, NOT);
    if (m.includes("while the compressor motor is running")) expect(m).toContain("Do not remove the belt guard");
    expect(m).not.toMatch(/^…(?!Do not)\S*\s*(or open|remove the belt)/);
  });

  it("noktasız uzun listede sözcük sınırında başlar (olumsuzluk yoksa)", () => {
    const liste = Array.from({ length: 80 }, (_, i) => `${i + 1} Part${i} 177X${i}`).join(" ");
    const m = alintiMetni(`${liste} Not Shown Grinder Plates 177MG2246 (MG22)`, "grinder plates MG22", false, NOT);
    expect(m).toContain("177MG2246 (MG22)");
  });
});
