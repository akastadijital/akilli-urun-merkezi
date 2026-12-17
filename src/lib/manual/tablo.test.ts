import { describe, expect, it } from "vitest";
import { alintiTablodaMi, karisikTabloBolgeleri } from "./tablo";

// Gerçek paketlerden (EMAX s.8 boru tablosu, RIDGID s.2 teknik özellikler): satır/sütun bağı kopmuş.
const BORU =
  "Never use plastic (PVC) pipe for compressed air. WARNING Minimum Pipe Size For Compressed Air Lines (Pipe size shown in inches) " +
  "250 ft. 1 100 ft. 3/4 1 50 ft. 3/4 1 25 ft. 3/4 3/4 3/4 1 SCFM 20 1 40 1 1 1 60 1 1 1-1/4 1-1/2 2 100 1-1/2 2 1-1/4 2 125 1-1/4 " +
  "1-1/2 2 150 2 2 2 200 3. Install appropriate ASME code safety valves and adequate condensate drains on piping system.";
const OZELLIK =
  "SPECIFICATIONS Blade Diameter Depth of Cut at 90° Depth of Cut at 45° Rip Capacity Right Rip Capacity Left Input Amps " +
  "3 1/2 inch 2 1/2 inch 25 inch 12 inch 15 120 5,000 10 inch";

describe("karışık sayı tablosu tespiti", () => {
  it("satır bağı kopmuş tabloyu bulur, çevresindeki cümleleri bölgeye katmaz", () => {
    const b = karisikTabloBolgeleri(BORU);
    expect(b).toHaveLength(1);
    const bolge = BORU.slice(b[0].bas, b[0].son);
    expect(bolge).toContain("250 ft. 1 100 ft.");
    expect(bolge).toContain("150 2 2 2 200");
    expect(bolge).not.toContain("PVC");
    expect(bolge).not.toContain("ASME");
    expect(karisikTabloBolgeleri(OZELLIK)).toHaveLength(1);
  });

  it("düz talimat metni, sayılı adımlar ve içindekiler nokta dizisi tablo değildir", () => {
    const adimlar =
      "1. Turn the power switch OFF. 2. Remove the 4 screws (M5 x 12) and the cover. 3. Check the belt tension: deflection 10 mm at 50 N. " +
      "4. Tighten the screws to 3.5 N·m. 5. Refit the cover and turn the power ON. Run the machine at 3,000 sti/min for 10 minutes.";
    expect(karisikTabloBolgeleri(adimlar)).toEqual([]);
    const icindekiler =
      "Specifications ........................ 7 - 9 Installation and Set-Up ................ 10 - 12 Operation ............. 13 - 20 " +
      "Maintenance ............ 21 - 25 Troubleshooting .......... 27 - 30 Spare Parts ........... 31 - 40";
    expect(karisikTabloBolgeleri(icindekiler)).toEqual([]);
    expect(karisikTabloBolgeleri("")).toEqual([]);
  });

  it("alıntı tablo bölgesine düşüyorsa işaretler, düz cümle alıntısını işaretlemez", () => {
    expect(alintiTablodaMi(BORU, "100 1-1/2 2 1-1/4 2 125")).toBe(true);
    expect(alintiTablodaMi(BORU, "Lines (Pipe size shown in inches) 250 ft. 1")).toBe(true);
    expect(alintiTablodaMi(BORU, "Never use plastic (PVC) pipe for compressed air.")).toBe(false);
    expect(alintiTablodaMi(BORU, "Install appropriate ASME code safety valves")).toBe(false);
    expect(alintiTablodaMi(BORU, "metinde olmayan alıntı")).toBe(false);
    expect(alintiTablodaMi(OZELLIK, "3 1/2 inch 2 1/2 inch")).toBe(true);
  });
});
