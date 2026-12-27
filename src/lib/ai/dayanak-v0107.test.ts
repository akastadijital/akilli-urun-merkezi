// Canlı sınav v0.1.107: doğru yordamı reddettiren giriş cümlesi, düşen "havayı kapatın" adımı, şeride sığmayan LED 3 uyarısı.
import { describe, expect, it } from "vitest";
import { birlestir, dayanakDenetle, type CevapParcasi } from "./dayanak";
import { eksikAdimlariEkle } from "./eksik-adim";
import { seritUyarilari } from "./kilavuz-uyarisi";
import type { ChunkRecord } from "./store";

const parca = (content: string): ChunkRecord =>
  ({ id: "c1", sectionTitle: "Drive belts", content, pageStart: 25, pageEnd: 25, partTag: null, isRisk: false, ord: 1 }) as unknown as ChunkRecord;
const denetle = (c: ChunkRecord, p: CevapParcasi[]) => dayanakDenetle(p, [c], [c], true, true, "en", "", true);
const al = (m: string): CevapParcasi => ({ metin: `${m}.`, alinti: m, id: "c1" });

const KAYIS = parca(
  "Drive Belts\n1. Turn air and electrical supply on\n2. Push and hold the upper frame raising switch (A)\n3. Push and hold the latching knob (B)\n4. Release switch (A)\n5. Shut off air supply\n6. Disconnect motor plug (A)\n7. Remove and retain snap rings (B)",
);
const ADIMLAR = ["Turn air and electrical supply on", "Push and hold the upper frame raising switch (A)", "Push and hold the latching knob (B)", "Release switch (A)", "Disconnect motor plug (A)", "Remove and retain snap rings (B)"];

describe("yordam girişi", () => {
  const giris = (metin: string) => denetle(KAYIS, [{ metin, alinti: "", id: "c1" }, ...ADIMLAR.map(al)]);
  it("adımları duyuran cümle doğru cevabı reddettirmez ve yazılmaz", () => {
    const d = giris("Replace the worn drive belt as follows:");
    expect(d.red).toBeFalsy();
    expect(d.metin).not.toContain("as follows");
    expect(d.metin).toContain("Disconnect motor plug (A)");
  });
  it("koşul, yasak, sayı ya da atlatma taşıyan giriş sessizce düşmez", () => {
    for (const m of ["If the pressure is too high, replace the belt as follows:", "Only a technician may replace the belt as follows:", "Bypass the safety door as follows:", "Do not replace the belt as follows:", "Set 90 psi as follows:", "Relieve the air pressure and proceed as follows:", "Lock out the power, then replace the belt as follows:", "Disconnect the plug and then proceed as follows:", "A qualified technician must replace the belt as follows:", "Air pressure is too high: proceed as follows:", "Clean the pump with water as follows:"])
    {
      const d = giris(m);
      // Eski kural sürer: cevap reddedilir, cümle yazılır ya da "atılan" diye bildirilir.
      expect(d.red || d.metin.includes(m) || d.atilan.some((x) => x.includes(m)), m).toBeTruthy();
    }
  });
  it("yalnız girişten oluşan cevap reddedilir", () => {
    expect(denetle(KAYIS, [{ metin: "Replace the belt as follows:", alinti: "", id: "c1" }]).red).toBeTruthy();
  });
});

describe("yordamın ortasındaki kesme adımı", () => {
  const oynat = (m: CevapParcasi[]) => eksikAdimlariEkle(m, denetle(KAYIS, m), birlestir, "how do i swap the belt");
  it("'supply on' cümlesi havayı kapatma adımını karşılamaz", () => {
    const r = oynat(ADIMLAR.map(al));
    expect(r.eklenen).toEqual(["Shut off air supply."]);
    expect(r.d.metin.indexOf("Shut off")).toBeGreaterThan(r.d.metin.indexOf("Release switch"));
    expect(r.d.metin.indexOf("Shut off")).toBeLessThan(r.d.metin.indexOf("Disconnect"));
  });
  it("adım zaten yazılıysa ikinci kez eklenmez", () => {
    expect(oynat([...ADIMLAR.slice(0, 4), "Shut off air supply", ...ADIMLAR.slice(4)].map(al)).eklenen).toEqual([]);
  });
  it("elektriği kesmek ya da havayı işin sonunda kapatmak adımı karşılamaz", () => {
    const c = parca(`Turn off the electrical supply. When finished, shut off the air supply.\n${KAYIS.content}`);
    const dene = (m: CevapParcasi[]) => eksikAdimlariEkle(m, denetle(c, m), birlestir, "how do i swap the belt").eklenen;
    expect(dene([...ADIMLAR.slice(0, 4), "Turn off the electrical supply", ...ADIMLAR.slice(4)].map(al))).toEqual(["Shut off air supply."]);
    expect(dene([...ADIMLAR, "When finished, shut off the air supply"].map(al))).toEqual(["Shut off air supply."]);
  });
});

describe("şerit: cevapta yazan uyarı yer kaplamaz", () => {
  const u = (metin: string) => ({ metin, sayfa: 54, parcaId: "p", turler: ["elektrik" as const] });
  const kapat = u("Press the OFF button of the power switch to turn the power OFF.");
  const bes = u("Remove the cover after turning off the power switch and a lapse of 5 minutes or more.");
  const led = u("This work poses a risk of electric shock. Be sure to remove the fuses after LED 3 has completely gone out.");
  it("LED 3 uyarısı görünür, süreli enerji kesme uyarısı kalır", () => {
    const c = "Check that the machine is at rest, then press the OFF button of the power switch to turn the power off. Remove the fuses.";
    expect(seritUyarilari([kapat, bes, led], 2, c)).toEqual({ secilen: [bes, led], kalan: [kapat] });
  });
  it("yalnız mala zarar notu cevapta yazan uyarının yerini almaz", () => {
    const sicak = u("The nozzle is hot during this whole process.");
    const kablo = u("Be careful around the thermistor leads, you can break them easily!");
    expect(seritUyarilari([bes, sicak, kablo], 2, "The nozzle is hot during this whole process.").secilen).toEqual([bes, sicak]);
  });
  it("sözcükleri başka sırada ya da ters anlamda geçen yasak yazılı sayılmaz", () => {
    const yasak = { ...u("Do not touch the belt or pulley."), turler: ["hareketli" as const] };
    expect(seritUyarilari([yasak, bes, led], 2, "Do not run the machine or touch the belt; pulley must turn.").secilen).toEqual([yasak, bes]);
    const kapak = u("Keep the cover closed while the machine runs.");
    expect(seritUyarilari([kapak, bes, led], 2, "Never keep the cover closed while the machine runs.").secilen).toEqual([kapak, bes]);
  });
  it("cevap uyarıyı söylemiyorsa sıra değişmez", () => {
    const kapak = u("Keep the cover closed while the machine runs.");
    expect(seritUyarilari([kapak, bes, led], 2, "Remove the fuses.").secilen).toEqual([kapak, bes]);
  });
  it("süreli enerji kesme uyarısı varken 'gücü kapatın'dan ibaret uyarı yer kaplamaz; işi adlandıranı kaplar", () => {
    expect(seritUyarilari([kapat, bes, led], 2, "Remove the fuses.").secilen).toEqual([bes, led]);
    const gaz = u("Shut off the gas supply.");
    expect(seritUyarilari([gaz, bes, led], 2, "Remove the fuses.").secilen).toEqual([gaz, bes]);
    const adli = u("Turn off the power before replacing the belt.");
    expect(seritUyarilari([adli, bes, led], 2, "Remove the fuses.").secilen).toEqual([adli, bes]);
  });
});
