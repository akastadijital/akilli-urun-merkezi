// Türkçe kılavuzda doğru cevabın yanlışlıkla "yasak düşürdü" diye reddedilmesi (satış demoları, 2026-12-22, canlı v0.1.75):
// "paslanmaz", "Referans No 70157", "dökülmemesi için" ve arıza tablosunun "çalışmıyor" belirtisi yüklem yasağı sayılıyordu.
// Ret sonrası tablo alıntısı "UPS 25 kaç kilo?" sorusuna ağırlık yerine kapasite gösterdi. Gerçek yasaklar korunmalı.
import { describe, expect, it } from "vitest";
import { alintiBaglamiSinif, dayanakDenetle, olumsuzSinif } from "./dayanak";
import type { ChunkRecord } from "./store";

const parca = (id: string, sectionTitle: string, content: string): ChunkRecord => ({
  id,
  sectionTitle,
  content,
  pageStart: 1,
  partTag: null,
  isRisk: false,
});
const model = parca("m", "Modeller", "UPS 25 : Paslanmaz sac gövdeli, 25 kg kapasiteli patates soyma makinesi UPS 35 : Paslanmaz sac gövdeli, 35 kg kapasiteli patates soyma makinesi");
const liste = parca("l", "Yedek parça listesi", "Parça No 12: Referans No 70157, Nar Büyük Süzgeç\nParça No 13: Referans No 76039, Nar Izgara (Montajlı)");
const tapa = parca(
  "t",
  "Tapanın değiştirilmesi",
  "Ürününüzü kullanacağınız alana yerleştirdikten sonra, taşıma esnasında üründeki yağın dökülmemesi için konulan ürünü arka tarafında bulunan kör tapayı söküp yerine delikli tapayı takın.",
);
const ariza = parca(
  "a",
  "Arıza bulma",
  "Arıza: Makine çalışmıyor | Neden: Zaman saatinin süresi bitmiş olabilir. | Çözüm: Zaman saatini, makineyi çalıştırmak istediğiniz süreye ayarlayınız.\n" +
    "Arıza: Makine çalışırken kapağı açmayınız | Neden: Kapak gevşek olabilir. | Çözüm: Kapak vidalarını sıkarak kapağı sabitleyiniz.",
);
const tr = (c: ChunkRecord, metin: string, alinti: string) => dayanakDenetle([{ metin, alinti, id: c.id }], [c], [c], true, true, "tr");

describe("Türkçe: yasak olmayan olumsuz biçimler doğru cevabı reddettirmez", () => {
  it.each([
    [model, "UPS 25 modelinin kapasitesi 25 kg'dır.", "UPS 25 : Paslanmaz sac gövdeli, 25 kg kapasiteli patates soyma makinesi"],
    [liste, "Büyük süzgecin referans numarası 70157'dir.", "Parça No 12: Referans No 70157, Nar Büyük Süzgeç"],
    [tapa, "Delikli tapa, ürünü kullanacağınız alana yerleştirdikten sonra takılır.", tapa.content],
    [
      ariza,
      "Zaman saatinin süresi bitmiş olabilir. Zaman saatini, makineyi çalıştırmak istediğiniz süreye ayarlayınız.",
      "Neden: Zaman saatinin süresi bitmiş olabilir. | Çözüm: Zaman saatini, makineyi çalıştırmak istediğiniz süreye ayarlayınız.",
    ],
  ])("%#: %s", (c, metin, alinti) => {
    expect(tr(c, metin, alinti)).toMatchObject({ red: false, atilan: [] });
  });

  it("alıntılanan satırın değil komşu satırın sayısını yazan cümle geçmez; soruda geçen sayı sayılmaz", () => {
    const alinti = "Parça No 12: Referans No 70157, Nar Büyük Süzgeç";
    expect(tr(liste, "Büyük süzgecin referans numarası 76039'dur.", alinti).red).toBe(true);
    const en = parca("k", "Maximum capacity", "UPS 25: potato quantity 25 kg; 500 kg / hour\nUPS 35: potato quantity 35 kg; 700 kg / hour");
    const denetle = (metin: string, soru?: string) =>
      dayanakDenetle([{ metin, alinti: "UPS 25: potato quantity 25 kg; 500 kg / hour", id: "k" }], [en], [en], true, true, "en", soru).red;
    expect(denetle("The UPS 25 peels a potato quantity of 700 kg per hour.")).toBe(true);
    expect(denetle("The UPS 25 peels a potato quantity of 500 kg per hour.")).toBe(false);
    expect(denetle("The UPS 25 potato quantity is 500 kg per hour, not 700.", "is it 700 kg per hour?")).toBe(false);
  });
});

describe("Türkçe: gerçek yasak korunur", () => {
  it.each([
    "Kapağı açmayınız.",
    "Makineye dokunmamanız için fişi çekin.",
    "Elinizin kazana girmemesi için kapağı kapatın.",
    "Yağın taşınmaması için kapağı kapatın.",
    "Makine çalışmaz.",
    "no 2 operators at the same time",
    "Hayır, no 12 bar",
  ])("yasak sayılır: %s", (t) => {
    expect([...olumsuzSinif(t)]).toContain("ana");
  });

  it("istenmeyen sonuç amacı düşer ama aynı cümledeki yasak kalır", () => {
    expect([...olumsuzSinif("Yağın dökülmemesi için tapayı takın.")]).toEqual([]);
    expect([...olumsuzSinif("Yağın dökülmemesi için tapayı sökmeyin.")]).toEqual(["ana"]);
    expect([...olumsuzSinif("Paslanmaz yüzeye çamaşır suyu dökmeyin.")]).toEqual(["ana"]);
  });

  it("tablo: belirti hücresi yasak söylüyorsa, hücre etiketsizse ya da alıntının kendisi yasaksa bağlamda kalır", () => {
    expect([...alintiBaglamiSinif("Neden: Zaman saatinin süresi bitmiş olabilir.", ariza)]).toEqual([]);
    expect([...alintiBaglamiSinif("Neden: Kapak gevşek olabilir.", ariza)]).toEqual(["ana"]);
    const etiketsiz = parca("e", "Uyarılar", "Hazneye asla elinizi sokmayınız | Neden: bant dönmeye devam eder.");
    expect([...alintiBaglamiSinif("Neden: bant dönmeye devam eder.", etiketsiz)]).toEqual(["ana"]);
    const en = parca("n", "Troubleshooting", "Fault: Never open the panel under load | Cause: The relay is still energized.");
    expect([...alintiBaglamiSinif("Cause: The relay is still energized.", en)]).toEqual(["ana"]);
  });

  it("yasaklayan alıntıyla izin veren cümle reddedilir", () => {
    const c = parca("y", "Temizlik", "Paslanmaz gövdeyi kesinlikle tazyikli suyla yıkamayınız.");
    expect(tr(c, "Paslanmaz gövdeyi tazyikli suyla yıkayınız.", c.content).red).toBe(true);
  });
});
describe("güvenlik denetçisi 2026-12-22: yasak ile talimatın yer değiştirmesi", () => {
  const c = (metin: string) => parca("x", "Emniyet", metin);
  const red = (kaynak: string, metin: string, dil: "tr" | "en" | "de") =>
    dayanakDenetle([{ metin, alinti: kaynak, id: "x" }], [c(kaynak)], [c(kaynak)], true, true, dil).red;

  it.each([
    ["tr", "Makine çalışırken koruma kapağını açmamalısınız.", "Makine çalışırken koruma kapağını açmalısınız."],
    ["tr", "Dönen bıçağa kesinlikle elinizle dokunmamanız gerekir.", "Dönen bıçağa elinizle dokunmanız gerekir."],
    ["tr", "Kör tapayı söküp yerine delikli tapayı takın.", "Kör tapayı söküp yerine delikli tapayı takmayın."],
    ["tr", "Temizlikten önce makinenin fişini prizden çekiniz.", "Temizlikten önce makinenin fişini prizden çekmeyiniz."],
    ["tr", "Bakımdan önce ana şalteri kapalı konuma getirerek kilitleyin.", "Bakımdan önce ana şalteri kapalı konuma getirerek kilitlememelisiniz."],
    ["en", "Disconnect power before servicing the machine.", "Do not disconnect power before servicing the machine."],
    ["en", "Stop the engine, then disconnect the battery cable.", "Stop the engine and never disconnect the battery cable."],
    ["de", "Schalten Sie die Maschine vor der Reinigung am Hauptschalter aus.", "Schalten Sie die Maschine vor der Reinigung am Hauptschalter nicht aus."],
    ["en", "When servicing the machine, disconnect power.", "When servicing the machine, do not disconnect power."],
    ["en", "Disconnect power before servicing the machine.", "You must not disconnect power before servicing the machine."],
    ["en", "When servicing the machine, disconnect power.", "Do not disconnect power before servicing the machine."],
    ["en", "After stopping the machine, disconnect power.", "Do not disconnect power of the machine before servicing."],
    ["en", "Make sure you disconnect the power cable first.", "Do not disconnect the power cable first."],
    ["tr", "Bakım sırasında makinenin fişi prizden çekilir.", "Bakım sırasında makinenin fişi prizden çekilmez."],
  ] as const)("%s reddedilir: %s", (dil, kaynak, metin) => {
    expect(red(kaynak, metin, dil)).toBe(true);
  });

  it.each([
    ["tr", "Makine çalışırken koruma kapağını açmamalısınız.", "Makine çalışırken koruma kapağını açmayın."],
    ["tr", "Kapağı makine tamamen durduktan sonra açın.", "Makine tamamen durmadan kapağı açmayın."],
    ["en", "Do not open or remove the cover while the belt is moving.", "Do not remove the cover while the belt is moving."],
    ["en", "Open the cover only when the blade has stopped completely.", "Do not open the cover until the blade has stopped completely."],
    ["en", "Tighten the clamp screw firmly before starting the motor.", "If you do not tighten the clamp screw firmly, do so before starting the motor."],
    ["en", "Use of acetone on the print sheet damages the surface.", "Do not use acetone on the print sheet: it damages the surface."],
    ["en", "Use only genuine spare parts.", "Do not use non-genuine spare parts."],
    ["tr", "Yalnızca orijinal yedek parça kullanın.", "Orijinal olmayan yedek parça kullanmayın."],
    ["en", "Unplug the slicer, then clean the slicer.", "Do not clean the slicer before unplugging the slicer."],
    ["tr", "Kapak kapalıyken makine normal hızda çalışır.", "Kapak kapalı değilse makine normal hızda çalışmaz."],
  ] as const)("%s doğru aktarım geçer: %s", (dil, kaynak, metin) => {
    expect(red(kaynak, metin, dil)).toBe(false);
  });

  it("tablo: Çözüm/Abhilfe hücresindeki yasak sağındaki hücrenin bağlamında kalır", () => {
    const t = c("Abhilfe: Schaltschrank nicht öffnen | Ursache: Die Sicherung im Schaltschrank ist defekt");
    expect([...alintiBaglamiSinif("Ursache: Die Sicherung im Schaltschrank ist defekt", t)]).toEqual(["ana"]);
  });

  it("sonuç amacı ve sıfat: kaymaz, ısınmaması için, yaralanmamanız için yasak değildir", () => {
    for (const t of ["Kaymaz ayakları takın.", "Motorun aşırı ısınmaması için kapağı kapatın.", "Yaralanmamanız için eldiven takın."])
      expect([...olumsuzSinif(t)]).toEqual([]);
  });
});
