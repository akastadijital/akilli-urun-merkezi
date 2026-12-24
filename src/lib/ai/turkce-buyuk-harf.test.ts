// "İ" ile "i", "I" ile "ı" JavaScript'in /i bayrağında aynı harf değildir; \b de yalnızca ASCII harf tanır. BÜYÜK HARF yazılmış
// Türkçe yasak, uyarı etiketi ve yaralanma bildirimi küçük harflisiyle aynı sonucu vermeli.
import { describe, expect, it } from "vitest";
import { kilavuzKusuru, yasakli } from "@/lib/ceviri/cevir";
import { KAYNAK_YASAK, OLUMSUZ, YASAK_KIPI } from "./diller";
import { arizaBelirtisi, uyariCumleleri } from "./kilavuz-uyarisi";
import { olayBildirimi } from "./risk";
import { soruDiliPuani } from "./soru-dili";
import { trHarf } from "./text";

describe("trHarf", () => {
  it("i/ı büyük karşılığını tanır", () => {
    expect(trHarf(/^dikkat$/iu).test("DİKKAT")).toBe(true);
    expect(trHarf(/^sık$/iu).test("SIK")).toBe(true);
    expect(trHarf(/^sık$/iu).test("SİK")).toBe(false);
  });
  it("sınıfı, kaçışı ve bayrağı bozmaz", () => {
    const re = trHarf(/(?<!\p{L})[iu]n\p{Script=Latin}\]?i/giu);
    expect(re.flags).toBe("giu");
    expect("İNxİ".match(re)).toEqual(["İNxİ"]);
  });
});

describe("BÜYÜK HARF Türkçe yasak (çeviri denetimi)", () => {
  it.each(["KAPAĞA SU DÖKMEYİN", "ELLE DEĞMEYİNİZ", "BU ALAN GÜVENLİ DEĞİLDİR", "Kapağa su dökmeyin"])("%s", (s) => {
    expect(KAYNAK_YASAK.tr.test(s)).toBe(true);
    expect(OLUMSUZ.tr.test(s)).toBe(true);
    expect(yasakli(s, "tr")).toBe(true);
  });
  it("yasak kipi", () => expect(YASAK_KIPI.tr.test("DÖKMEYİN")).toBe(true));
  it("yasağı düşüren çeviri reddedilir, koruyan geçer", () => {
    expect(kilavuzKusuru("SİGARA İÇİLMEZ", "SMOKING AREA", "tr", "en")).toMatch(/prohibition/);
    expect(kilavuzKusuru("SİGARA İÇİLMEZ", "NO SMOKING", "tr", "en")).toBeNull();
  });
  it.each(["KAPAĞI KAPATIN", "MAKİNEYİ DURDURUN", "FİŞİ ÇEKİN"])("yasak değil: %s", (s) => expect(yasakli(s, "tr")).toBe(false));
});

describe("BÜYÜK HARF olay bildirimi", () => {
  it.each(["ELİM SIKIŞTI", "PARMAĞIM KESİLDİ", "ELEKTRİK ÇARPTI", "YANGIN ÇIKTI", "elim sıkıştı"])("%s", (s) => expect(olayBildirimi(s)).toBe(true));
  it.each(["BANT SIKIŞTI", "FİLTRE NASIL DEĞİŞİR", "ELEKTRİK PANOSU NEREDE"])("olay değil: %s", (s) => expect(olayBildirimi(s)).toBe(false));
});

describe("BÜYÜK HARF uyarı etiketi ve arıza satırı", () => {
  it("cümle ortasındaki DİKKAT etiketinin önündeki şekil adı atılır", () =>
    expect(uyariCumleleri("Şekil 4 Yağlama Noktaları DİKKAT: Kapağı açmadan önce makineyi durdurun.")).toEqual([
      "DİKKAT: Kapağı açmadan önce makineyi durdurun.",
    ]));
  it.each(["DİKKAT:", "UYARI:", "TEHLİKE:"])("%s altındaki maddeler etiketlidir", (e) =>
    expect(uyariCumleleri(`${e}\n1. Kapak yüzeyi bakımda sıcaktır.`)).toEqual(uyariCumleleri("WARNING:\n1. Kapak yüzeyi bakımda sıcaktır.")));
  it.each(["ARIZA", "BELİRTİ", "Arıza"])("%s: satırının belirtisi", (e) =>
    expect(arizaBelirtisi(`${e}: Metalik ses | NEDEN: Rulman | ÇÖZÜM: Rulmanı değiştirin`)).toBe("Metalik ses"));
});

describe("etiketin önündeki yasak kaybolmaz", () => {
  it.each([
    ["Sıcak yüzeye dokunmayın DİKKAT: Sıcak", "dokunmayın"],
    ["Kapağa su dökmeyin DİKKAT – yüksek gerilim", "dökmeyin"],
    ["Kapağa su dökmeyin DİKKAT – yüksek gerilim", "yüksek gerilim"],
    ["Do not touch the hot surface WARNING: Hot", "Do not touch"],
    ["Avoid damage WARNING – high voltage inside", "high voltage"],
    ["DİKKAT: ELİNİZİ SOKMAYIN", "SOKMAYIN"],
    ["Şekil 4 Yağlama Noktaları DİKKAT: ELİNİZİ SOKMAYIN", "SOKMAYIN"],
    ["Kapağa su dökmeyin DİKKAT: may damage the motor WARNING: Kapağa su dökmeyin", "dökmeyin"],
    ["Kapak açıkken çalıştırılmaz DİKKAT – yüksek gerilim", "çalıştırılmaz"],
    ["Kapak açıkken çalıştırılmaz DİKKAT – yüksek gerilim", "yüksek gerilim"],
    ["ARIZA: Bant sıkıştı | ÇÖZÜM: Önce makineyi durdurun, sonra bandı çıkarın", "durdurun"],
    ["ARIZA: Toz birikiyor | ÇÖZÜM: LOTO uygulayın, bıçağı sökün", "LOTO"],
    ["ARIZA: Motor ısınıyor | ÇÖZÜM: Sıcak yüzeye dokunmayın", "dokunmayın"],
    ["Arıza: Motor ısınıyor | Çözüm: Sıcak yüzeye dokunmayınız", "dokunmayınız"],
    ["10 HP 20 HP 30 HP 40 HP 50 kg 60 kg 70 kg 80 kg 90 kg 100 kg 110 kg DİKKAT MOTOR ÇALIŞIRKEN KAPAĞI AÇMAYIN ÖNEMLİ: bakım çizelgesine bakın", "AÇMAYIN"],
  ])("%s", (metin, kalan) => expect(uyariCumleleri(metin).join(" ")).toContain(kalan));
  it("düz arıza satırı yine uyarı değildir", () => expect(uyariCumleleri("ARIZA: Hava basıncı düşük | ÇÖZÜM: Filtreyi değiştirin")).toEqual([]));
});

it.each(["CİHAZI SİZ KAPATIN", "MEDİKAL CİHAZI KAPATIN"])("olumsuz değil: %s", (s) => expect(OLUMSUZ.tr.test(s)).toBe(false));
it.each(["Elektriksiz bölge", "açmamalısınız", "çalışmaz"])("olumsuz: %s", (s) => expect(OLUMSUZ.tr.test(s)).toBe(true));

it("ı ile biten Türkçe ek dil kanıtı sayılır", () => {
  expect(soruDiliPuani("yagmali").puan).toBeGreaterThan(0);
  expect(soruDiliPuani("kapatmalı").puan).toBeGreaterThan(soruDiliPuani("kapatmal").puan);
});
