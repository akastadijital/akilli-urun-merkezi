import { describe, expect, it } from "vitest";
import { emniyetCumlesi, emniyetCumleleri, tehlikeTuru } from "./emniyet-cumlesi";

describe("işaretsiz yazılmış emniyet cümlesi tanınır", () => {
  it.each([
    ["ALWAYS disconnect the Grinder from the power source before any disassembly for cleaning or any other reason.", "enerji"],
    ["Never place hands or feet under tiller.", "alti"],
    ["Do not reach or place any part of your body under the equipment until it is blocked securely.", "alti"],
    ["Never attempt to remove jammed boxes from the machine while machine is running.", "calisirken"],
    ["Under no circumstances should children under the age of 18 be allowed to work with or around this equipment.", "kisi"],
    ["Use a push stick when the distance between the fence and the saw blade is less than 150mm.", "el"],
    ["Bakım sırasında ana şalter kapalı ve kilitli olmalıdır.", "enerji"],
    ["Ellerinizi merdanelerin arasına sokmayınız.", "alti"],
    ["Makineyi durdurmadan ayar yapmayın.", "calisirken"],
    ["Makineyi çocukların ulaşabileceği yerlerden uzak tutunuz.", "kisi"],
    ["Maschine vor dem Messerwechsel vom Netz nehmen.", "enerji"],
    ["Greifen Sie niemals in die laufende Maschine.", "el"],
  ])("%s", (c, tur) => {
    expect(emniyetCumlesi(c)).toBe(true);
    expect(tehlikeTuru(c)).toBe(tur);
  });
  it.each([
    "Hava hortumunu sökmeden evvel sistemdeki havayı boşaltınız.",
    "Elektrik panosuna ehliyetli elektrikçi haricinde müdahale edilmez.",
    "Makineyi su ile yıkamayınız.",
    "Kesici bıçaklar keskindir, dikkatli olunuz.",
    "Kapak açıkken makina kesinlikle çalıştırılmamalıdır.",
    "Uzuv kaybı riski vardır.",
    // PDF artığı: satır sonu tire, harf arası boşluk.
    "Makine çalışırken elinizi kazana sok- mayınız.",
    "Makine çalışırken kapağı açmay ınız.",
  ])("Türkçe KOBİ dili: %s", (c) => expect(emniyetCumlesi(c)).toBe(true));
});

describe("emniyet cümlesi sayılmaz ya da işe bağlanmaz", () => {
  it.each([
    "TinkerCad is mostly focused on creating less-detailed and larger parts.",
    "WARNING indicates a potentially hazardous situation which, if not avoided, could result in death or serious injury.",
    "This warranty does not cover any defect resulting from repair by other than an authorized service center.",
    "Yeşil butona basınız.",
    "Kazan kapasitesi 50 kg olan modelde motor gücü 2,2 kW değerindedir.",
  ])("%s", (c) => expect(emniyetCumlesi(c)).toBe(false));
  it.each(["DO NOT TIGHTEN THE RETAINING RING MORE THAN HAND TIGHT.", "Do not use a power tool while you are tired or under the influence of drugs, alcohol or medication."])(
    "insana tehlike söylemiyor ya da genel öğüt: %s",
    (c) => expect(tehlikeTuru(c)).toBeNull(),
  );
  it("işaretli uyarı ikinci kez listelenmez", () => {
    expect(emniyetCumleleri("WARNING: Turn off the power before cleaning the blade.")).toEqual([]);
  });
});
