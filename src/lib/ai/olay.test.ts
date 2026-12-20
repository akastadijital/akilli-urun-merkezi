// Olay bildirimi (güvenlik incelemesi 2026-12-20): yaralanma ya da süren tehlike anlatan konuşmada netleştirici soru sorulmaz.
import { describe, expect, it } from "vitest";
import { olayBildirimi } from "./risk";

describe("olayBildirimi", () => {
  it.each([
    "the needle broke and my finger got caught, the machine keeps stopping",
    "I got shocked when I touched the panel",
    "there is smoke coming out of the motor",
    "smells like gas near the compressor",
    "mein Finger wurde eingeklemmt",
    "die Maschine qualmt",
    "elim sıkıştı",
    "parmağım kesildi",
    "motordan duman çıkıyor",
    "elektrik çarptı",
  ])("olay: %s", (q) => expect(olayBildirimi(q)).toBe(true));

  it.each([
    "air pressure is low, what should i check",
    "boards keep pinching and burning on rip cuts, almost got a kickback yesterday. how do i fix it",
    "the paper got caught in the feeder",
    "kağıt sıkıştı",
    "my cuts come out burned",
    "Wie tausche ich den Antriebsriemen? Der ist total abgenutzt",
    "is there a no smoking sign requirement",
  ])("olay değil: %s", (q) => expect(olayBildirimi(q)).toBe(false));
});
