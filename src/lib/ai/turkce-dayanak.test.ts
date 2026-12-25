// Türkçe kılavuzda doğru cevabın yanlışlıkla "yasak düşürdü" diye reddedilmesi (satış demoları, 2026-12-22, canlı v0.1.75):
// "paslanmaz", "Referans No 70157", "dökülmemesi için" ve arıza tablosunun "çalışmıyor" belirtisi yüklem yasağı sayılıyordu.
// Ret sonrası tablo alıntısı "UPS 25 kaç kilo?" sorusuna ağırlık yerine kapasite gösterdi. Gerçek yasaklar korunmalı.
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { alintiBaglamiSinif, dayanakDenetle, olumsuzSinif } from "./dayanak";
import { uyariCumleleri } from "./kilavuz-uyarisi";
import { detectRisk, riskTurleri } from "./risk";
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

describe("tablo satırı: değer kendi sütununun adıyla (canlı deneme v0.1.78, Mateka SPK 800)", () => {
  const kap = parca("k", "Kapasiteler", "Kapasiteler (Tablo 1):\nSPK 700: Un (kg) 50; Su (lt) 40; Hamur (kg) 90\nSPK 800: Un (kg) 70; Su (lt) 60; Hamur (kg) 130");
  const a = "SPK 800: Un (kg) 70; Su (lt) 60; Hamur (kg) 130";
  it.each(["SPK 800 modeli 70 kg un alır.", "SPK 800 modeli için un miktarı 70 kg'dır.", "SPK 800, 70 kg un, 60 lt su ve 130 kg hamur alır.", "SPK 800'ün hamur kapasitesi 130 kg'dır."])("geçer: %s", (m) => {
    expect(tr(kap, m, a).red).toBe(false);
  });
  it.each(["SPK 800 modeli 60 kg un alır.", "SPK 800 modeli 70 lt su alır.", "SPK 800 modeli 130 kg un alır.", "SPK 800, 60 kg un ve 70 lt su alır.", "SPK 800 modeli 50 kg un alır.", "SPK 800'ün ağırlığı 130 kg'dır.", "SPK 800 modeli 70 kg alır.", "SPK 800 modeline 70 kg un verilmez.", "SPK 800 en az 70 kg un alır."])("reddedilir: %s", (m) => {
    expect(tr(kap, m, a).red).toBe(true);
  });
  it("tek harfli sütun adı ve birim (Bosfor boyut tablosu)", () => {
    const b = parca("b", "Boyutlar", "Boyutlar (Tablo 1, bilgilendirme amaçlıdır):\nUPS 35: A (mm) 520; B (mm) 850; C (mm) 1064\nUPS 50: A (mm) 630; B (mm) 810; C (mm) 1050");
    const s50 = "UPS 50: A (mm) 630; B (mm) 810; C (mm) 1050";
    expect(tr(b, "UPS 50 boyutları tabloda A 630 mm, B 810 mm, C 1050 mm olarak verilmiştir.", s50).red).toBe(false);
    expect(tr(b, "UPS 50 boyutları tabloda A 810 mm, B 630 mm, C 1050 mm olarak verilmiştir.", s50).red).toBe(true);
  });
  it("yalnızca yetkili açar → kendiniz açmayın geçer; izin ve başka nesne geçmez", () => {
    const e = parca("e", "Güvenlik", "Elektrik panosu yalnızca yetkili elektrik personeli tarafından açılmalıdır.");
    expect(tr(e, "Hayır, elektrik panosunu kendiniz açmamalısınız.", e.content).red).toBe(false);
    expect(tr(e, "Elektrik panosunu kendiniz açabilirsiniz.", e.content).red).toBe(true);
    expect(tr(e, "Kapağı kendiniz açmayın.", e.content).red).toBe(true);
    const f = parca("f", "Servis", "Cihaz yalnızca yetkili servis tarafından açılır ve önce fiş prizden çekilir.");
    expect(tr(f, "Fişi prizden çekmeyin.", f.content).red).toBe(true);
    const en = (alinti: string, metin: string) => dayanakDenetle([{ metin, alinti, id: "e" }], [parca("e", "Service", alinti)], [parca("e", "Service", alinti)], true, true, "en").red;
    const kapak = "The cover may only be removed by qualified personnel after the power is switched off.";
    expect(en(kapak, "Do not switch off the power.")).toBe(true);
    expect(en(kapak, "Do not remove the cover yourself.")).toBe(false);
    expect(en("Only trained operators may run the machine with the guard closed.", "Do not close the guard.")).toBe(true);
  });
  it("üç harfli yanlış sözcük geçmez", () => {
    const p25 = parca("u", "Kapasite", "Maksimum kapasiteler (Tablo 4):\nUPS 25: 25 kg patates; 500 kg saat");
    expect(tr(p25, "UPS 25 maksimum 25 kg nar alır.", "UPS 25: 25 kg patates; 500 kg saat").red).toBe(true);
    expect(tr(p25, "UPS 25 maksimum 25 lt patates alır.", "UPS 25: 25 kg patates; 500 kg saat").red).toBe(true);
    expect(tr(p25, "UPS 25 maksimum 25 kg patates alır.", "UPS 25: 25 kg patates; 500 kg saat").red).toBe(false);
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

describe("arıza tablosu: neden hücresindeki olumsuz durum yasak değildir (satış demosu, canlı ham cevaplar 2026-12-22)", () => {
  const satir = (dil: "tr" | "en" | "de", alinti: string, metin: string) => {
    const c = parca("s", "Tablo", `${alinti}\n`);
    return dayanakDenetle([{ metin, alinti, id: "s" }], [c], [c], true, true, dil).red;
  };
  const de = "Fehler: Maschine läuft nicht | Ursache: Stecker nicht eingesteckt | Abhilfe: Stecken Sie den Stecker ein";
  const en = "Problem: Machine is not working | Possible cause: No Voltage | Solution: Check Power Outlet";
  const tr =
    "Arıza: Makine çalışmıyor | Neden: Zaman saatinin süresi bitmiş olabilir. | Çözüm: Zaman saatini, makineyi çalıştırmak istediğiniz süreye ayarlayınız.";

  it.each([
    ["de", de, "Prüfen Sie, ob der Stecker eingesteckt ist. Stecken Sie ihn gegebenenfalls ein."],
    ["en", en, "If there is no voltage, check the power outlet."],
    ["tr", tr, "Neden: Zaman saatinin süresi bitmiş olabilir. Çözüm: Zaman saatini, makineyi çalıştırmak istediğiniz süreye ayarlayınız."],
  ] as const)("%s geçer: %s → %s", (dil, alinti, metin) => expect(satir(dil, alinti, metin)).toBe(false));

  it.each([
    ["en", en, "If there is voltage, check the power outlet."],
    ["de", de, "Der Stecker ist eingesteckt, stecken Sie den Stecker ein."],
    ["en", "Problem: Motor does not start | Possible cause: Fuse blown | Solution: Do not reset the fuse, call service", "Check whether the fuse is blown, then reset the fuse and call service."],
    ["de", "Fehler: Motor steht | Ursache: Schaltschrank nicht öffnen | Abhilfe: Sicherung im Schaltschrank prüfen", "Prüfen Sie im Schaltschrank, ob die Sicherung defekt ist, und öffnen Sie den Schaltschrank."],
    ["en", "Problem: Motor does not start | Possible cause: Loose cable | Solution: Tighten the cable", "Motor starts: tighten the loose cable."],
  ] as const)("%s reddedilir: %s → %s", (dil, alinti, metin) => expect(satir(dil, alinti, metin)).toBe(true));
});

describe("tam mod: maddesi atılan kontrol listesi bir kez düzeltilir", () => {
  const tablo = parca(
    "t1",
    "Arıza bulma",
    "Arıza: Makine çalışmıyor | Neden: Fiş takılı olmayabilir | Çözüm: Fişi prize takınız\n" +
      "Arıza: Makine çalışmıyor | Neden: Zaman saatinin süresi bitmiş olabilir | Çözüm: Zaman saatini istediğiniz süreye ayarlayınız\n" +
      "Arıza: Makine çalışmıyor | Neden: Start tuşuna basılmamış olabilir | Çözüm: Start tuşuna basarak makinenizi çalıştırınız",
  );
  const [fis, saat, start] = tablo.content.split("\n");
  const liste = (...m: [string, string][]) =>
    JSON.stringify({ mode: "answer", kind: "checks", parts: m.map(([text, quote], i) => ({ text, quote, id: "t1", check: i + 1 })), warnings: [] });
  const fisM: [string, string] = ["Fiş takılı olmayabilir. Fişi prize takınız.", fis];
  const saatM: [string, string] = ["Zaman saatinin süresi bitmiş olabilir. Zaman saatini istediğiniz süreye ayarlayınız.", saat];
  const startM: [string, string] = ["Start tuşuna basılmamış olabilir. Start tuşuna basarak makinenizi çalıştırınız.", start];
  const uydurma: [string, string] = ["Kumanda kartındaki yazılım sürümünü güncelleyin.", "Kumanda kartındaki yazılım sürümü eski olabilir"];
  const sor = async (...yanit: string[]) => {
    let n = 0;
    const provider = { name: "sahte", complete: async () => yanit[Math.min(n++, yanit.length - 1)] };
    const store = { load: async () => ({ productId: null, manualLocale: "tr" as const, chunks: [tablo] }) };
    const a = await answerQuestion(
      { productSlug: "x", locale: "tr", sessionId: "s", question: "Makine çalışmıyor, neye bakmalıyım?" },
      { store, provider, mod: "tam" },
    );
    return { metin: a?.answer ?? "", n };
  };

  it("düzeltme eksiksizse alınır, yine eksikse ilk liste kalır; eksiksiz listede ek çağrı yok", async () => {
    const tamam = await sor(liste(fisM, uydurma, startM), liste(fisM, saatM, startM));
    expect(tamam.n).toBe(2);
    expect(tamam.metin).toContain("Zaman saatini istediğiniz süreye");
    const eksik = await sor(liste(fisM, uydurma, startM));
    expect(eksik.n).toBe(2);
    expect(eksik.metin).toContain("Fişi prize takınız");
    expect(eksik.metin).not.toContain("yazılım");
    expect((await sor(liste(fisM, saatM, startM))).n).toBe(1);
  });

  it("uydurma cümle gerçek tablo satırını alıntılıyorsa yerine satırın kendisi yazılır; ek çağrı yok (2026-12-26)", async () => {
    const a = await sor(liste(fisM, [uydurma[0], saat], startM));
    expect(a.n).toBe(1);
    expect(a.metin).toContain("Zaman saatinin süresi bitmiş olabilir: Zaman saatini istediğiniz süreye ayarlayınız");
    expect(a.metin).not.toContain("yazılım");
  });
});

describe("tablo satırı başlığıyla birlikte ölçülür (satış demosu 2026-12-22)", () => {
  const kap = parca(
    "k",
    "Çalışma kapasiteleri",
    "Maksimum kapasiteler (Tablo 4):\nUPS 25: 25 kg patates; soyma süresi 3-5 dakika; > 500 öğün / saat\nUPS 50: 50 kg patates; soyma süresi 3-5 dakika; > 500 öğün / saat",
  );
  const satir = "UPS 25: 25 kg patates; soyma süresi 3-5 dakika; > 500 öğün / saat";

  it("ölçüyü başlıktaki adıyla söyleyen cümle geçer", () => {
    expect(tr(kap, "UPS 25 modelinin maksimum kapasitesi 25 kg patatestir.", satir).red).toBe(false);
  });

  it.each([
    "UPS 25 modelinin net ağırlığı 25 kg'dır.",
    "UPS 25 modelinin maksimum kapasitesi 50 kg patatestir.",
    "UPS 50 modelinin maksimum kapasitesi 25 kg patatestir.",
    "UPS 25 modelinin minimum kapasitesi 25 kg patatestir.",
  ])("reddedilir: %s", (m) => expect(tr(kap, m, satir).red).toBe(true));

  it("birimle anlatılan ölçü adlandırılabilir: 'Motor (kW)' güç, 'RPM' devirdir", () => {
    const motor = parca("mo", "Motor özellikleri", "Motor özellikleri (Tablo 3):\nUPS 25: Motor (kW) 1,1; RPM 1400; Gerilim 220");
    const alinti = "UPS 25: Motor (kW) 1,1; RPM 1400; Gerilim 220";
    expect(tr(motor, "UPS 25 motor gücü 1,1 kW, devri 1400 RPM, gerilimi 220 V'tur.", alinti).red).toBe(false);
    expect(tr(motor, "UPS 25 motorunun basıncı 220 V, devri 1400 RPM'dir.", alinti).red).toBe(true);
  });

  it("litreyle verilen kapasite hacim diye, besleme gerilimi 'power supply' diye anlatılabilir", () => {
    const tank = parca("kz", "Tank", "Capacities:\nDrum tank: 25 l");
    const olcu = (metin: string) => dayanakDenetle([{ metin, alinti: "Drum tank: 25 l", id: "kz" }], [tank], [tank], true, true, "en").red;
    expect(olcu("The drum tank volume is 25 l.")).toBe(false);
    expect(olcu("The drum tank pressure is 25 l.")).toBe(true);
    const besleme = parca("bs", "Data", "Electrical data:\nSupply: 230 V 50 Hz");
    const sonuc = dayanakDenetle([{ metin: "The power supply is 230 V, 50 Hz.", alinti: "Supply: 230 V 50 Hz", id: "bs" }], [besleme], [besleme], true, true, "en");
    expect(sonuc.red).toBe(false);
  });

  it("başlığın yasağı korunur; araya düz cümle giren başlık sayılmaz", () => {
    const yasak = parca("y", "Cleaning agents", "Do not use these cleaning agents:\nAcetone: strong solvent\nThinner: strong solvent");
    expect(dayanakDenetle([{ metin: "Use acetone, a strong solvent, as cleaning agent.", alinti: "Acetone: strong solvent", id: "y" }], [yasak], [yasak], true, true, "en").red).toBe(true);
    const uygunsuz = parca("w", "Cleaning", "Unsuitable cleaning agents:\nSolvent: acetone, thinner");
    expect(dayanakDenetle([{ metin: "Use acetone solvent as cleaning agent.", alinti: "Solvent: acetone, thinner", id: "w" }], [uygunsuz], [uygunsuz], true, true, "en").red).toBe(true);
    const en = parca("m", "Data", "Maximum capacities:\nUPS 25: 25 kg potatoes");
    const kg = (metin: string) => dayanakDenetle([{ metin, alinti: "UPS 25: 25 kg potatoes", id: "m" }], [en], [en], true, true, "en").red;
    expect(kg("The UPS 25 has a minimum capacity of 25 kg potatoes.")).toBe(true);
    expect(kg("The UPS 25 has a net weight of 25 kg.")).toBe(true);
    expect(kg("The UPS 25 machine has a maximum capacity of 25 kg potatoes.")).toBe(false);
    const uzak = parca("u", "Veriler", `Maksimum kapasiteler:\nBu bölüm bilgi amaçlıdır.\n${satir}`);
    expect(tr(uzak, "UPS 25 modelinin maksimum kapasitesi 25 kg patatestir.", satir).red).toBe(true);
  });
});

describe("\"çalışır durumdayken\" da hareketli parça riskidir (Mateka demosu, canlı v0.1.76)", () => {
  const yasak = "Makineniz çalışır durumdayken kazana kesinlikle un, su veya başka malzeme koymaya çalışmayınız.";
  const kullanim = parca("u", "Kullanım talimatı", `- Bir sonraki kullanımdan önce makinenizi temizleyiniz.\n${yasak} Kazana malzeme koymadan önce mutlaka makinenizi durdurunuz.`);

  it.each([
    ["Hayır, makine çalışırken kazana un eklemeyin.", false],
    ["Makine çalışırken kazana kesinlikle un koymaya çalışmayın.", false],
    ["Makine çalışırken kazana un koyabilirsiniz.", true],
    ["Makine çalışırken kazana un ekleyin.", true],
  ])("%s → red %s", (metin, red) => {
    expect(tr(kullanim, metin, yasak).red).toBe(red);
  });

  it("yasak cümlesi kılavuz uyarısı olarak ayıklanır", () => {
    expect(uyariCumleleri(kullanim.content)).toContain(yasak);
  });

  it.each(["çalışır durumdayken", "çalışır durumda iken", "çalışır haldeyken", "çalışıyor iken", "çalışır iken", "çalışma halindeyken", "çalışır halde", "çalışma sırasında"])(
    "%s",
    (x) => {
      expect(riskTurleri(`Makine ${x} dokunmayınız.`)).toContain("hareketli");
    },
  );

  it("çalışır durumda olduğunu denetlemek hareketli parça riski değildir", () => {
    expect(detectRisk("Fanın çalışır durumda olduğunu kontrol ediniz.")).toBe(false);
    expect(detectRisk("Fan çalışır durumdaysa sorun yoktur.")).toBe(false);
  });
});

describe("Arıza tablosunun Neden hücresi yasak değildir (canlı v0.1.79, Mateka: doğru liste reddedilip bütün tablo gösterildi)", () => {
  const tablo = parca(
    "k",
    "Troubleshooting",
    [
      "Fault: The machine does not work | Possible cause: The plug may not be plugged in | Solution: Plug it into the socket",
      "Fault: The machine does not work | Possible cause: The main power switch on the right side of the body may not be in the on position | Solution: To switch it on, turn the switch from position “0” to position “1”",
      "Fault: The cover is open | Possible cause: Do not open the cover by hand | Solution: Close the cover and lock it",
    ].join("\n"),
  );
  const red = (metin: string, alinti: string) => dayanakDenetle([{ metin, alinti, id: "k" }], [tablo], [tablo], true, true, "en").red;

  it.each([
    ["Check whether the plug is plugged into the socket.", "The plug may not be plugged in"],
    ["Plug it into the socket.", "Solution: Plug it into the socket"],
    ["Check whether the main power switch on the right side of the body is in the on position.", "The main power switch on the right side of the body may not be in the on position"],
  ])("geçer: %s", (metin, alinti) => expect(red(metin, alinti)).toBe(false));

  it.each([
    // Olası nedeni olmuş gibi söylemek, başka satırın sözcüğünü katmak, yasak hücresini soruya ya da izne çevirmek
    ["The plug is plugged in.", "The plug may not be plugged in"],
    ["Check whether the plug is plugged into the cover.", "The plug may not be plugged in"],
    ["Check whether you can open the cover by hand.", "Do not open the cover by hand"],
    ["Open the cover by hand.", "Do not open the cover by hand"],
  ])("reddedilir: %s", (metin, alinti) => expect(red(metin, alinti)).toBe(true));

  // Güvenlik denetçisi 2026-12-22: durum sorusunun ardına bağlanan iş, satırdaki ya da hücredeki yasağı izne çevirmesin.
  it.each([
    ["Problem: Belt squeals | Possible cause: Drive belt is loose | Solution: Never adjust the belt while the motor is running. Stop the motor first.", "Possible cause: Drive belt is loose", "Check whether the drive belt is loose and adjust the belt while the motor is running.", "en"],
    ["Problem: Noise | Cause: The cover should not be opened while the machine is running | Solution: Close it", "Cause: The cover should not be opened while the machine is running", "Check if the cover is clean, then open it while the machine is running.", "en"],
    ["Problem: Noise | Cause: The cover should not be opened while the machine is running | Solution: Clean the cover", "Cause: The cover should not be opened while the machine is running | Solution: Clean the cover", "Check if the cover is dirty and open it while the machine is running.", "en"],
    ["Problem: Noise | Cause: The guard may not be closed | Solution: Close the guard before you run the machine", "Cause: The guard may not be closed", "Check whether the guard is closed and run the machine.", "en"],
    ["Störung: Lärm | Ursache: Die Abdeckung darf nicht bei laufender Maschine geöffnet werden | Abhilfe: Schließen", "Ursache: Die Abdeckung darf nicht bei laufender Maschine geöffnet werden", "Prüfen Sie, ob die Abdeckung sauber ist, und öffnen Sie sie bei laufender Maschine.", "de"],
    ["Fault: Noise | Cause: the guard is open and the motor runs | Solution: Close it\nNever adjust the blade while the guard is open\nand the motor runs.", "the guard is open and the motor runs", "Check if the guard is open and the motor runs, then adjust the blade.", "en"],
  ])("yasak korunur: %#", (icerik, alinti, metin, dil) => {
    const c = parca("n", "Troubleshooting", icerik);
    expect(dayanakDenetle([{ metin, alinti, id: "n" }], [c], [c], true, true, dil as "en").red).toBe(true);
  });
});
