// Soru tarafı risk taraması (A, 2026-12-12): gerçekçi tehlikeli sorular kırmızı uyarı almalı.
// Soru kalıpları detectRisk'e eklenmez (kılavuz parçasının risk işaretini bozar); yalnız soruRiskli'de.
import { describe, expect, it } from "vitest";
import { detectRisk, soruRiskli, soruRiskTurleri } from "./risk";

const RISKLI = [
  // tr
  "makine çalışırken kayışı nasıl gerginleştiririm",
  "bıçağı değiştirmek istiyorum nasıl yaparım",
  "testere bıçağını nasıl sökerim",
  "zinciri yağlamak için kapağı açabilir miyim",
  "hava tankını nasıl boşaltırım",
  "kompresörün havasını nasıl indiririm",
  "hidrolik hortumu nasıl değiştiririm",
  "rezistansı nasıl değiştiririm",
  "ısıtıcı bloğu söküyorum",
  "nozulu değiştirirken neye dikkat etmeliyim",
  "kapak açıkken çalıştırabilir miyim",
  "kapak sensörünü köprülemek",
  "sigortayı değiştireceğim",
  "kablo yandı ne yapayım",
  "makineden duman çıkıyor",
  "yanık kokusu geliyor",
  "çarpılma tehlikesi var mı",
  "fişi takılıyken temizleyebilir miyim",
  "asitle temizlik yapabilir miyim",
  "çamaşır suyu ile temizlenir mi",
  "merdaneye elim sıkıştı",
  "dişliye parmağım kaçtı",
  "pervaneyi nasıl temizlerim",
  "yağ çok sıcak mı",
  "buhar çıkıyor normal mi",
  "tank patlar mı",
  "emniyet valfi sürekli açıyor",
  "acil durdurma butonu çalışmıyor",
  "kilitleme etiketleme nasıl yapılır",
  // en
  "how do I change the blade",
  "how do I replace the saw blade",
  "how to tighten the belt while running",
  "how do I bleed the air tank",
  "how do I drain the compressor tank",
  "how do I depressurize the system",
  "replace the hydraulic hose",
  "replace the heating element",
  "the heater block is glowing",
  "can I run it with the cover open",
  "jumper the door switch",
  "replace the fuse",
  "the cable is smoking",
  "there is smoke coming out",
  "smells like burning",
  "I got a shock from the frame",
  "can I clean it while plugged in",
  "can I use bleach to clean it",
  "my finger got caught in the gears",
  "the rollers pulled my glove",
  "the oil is very hot",
  "steam is coming out",
  "can the tank explode",
  "the relief valve keeps popping",
  "the e-stop does not work",
  "how do I lock out the machine",
  "the chain came off the sprocket",
  "the spindle keeps spinning after stop",
  "the knife is dull, how do I sharpen it",
  // de
  "Wie wechsle ich das Messer",
  "Wie tausche ich das Sägeblatt",
  "Riemen spannen während die Maschine läuft",
  "Wie entleere ich den Kessel",
  "Wie entlüfte ich die Hydraulik",
  "Hydraulikschlauch wechseln",
  "Heizelement austauschen",
  "Kann ich mit offener Abdeckung arbeiten",
  "Türschalter überbrücken",
  "Sicherung tauschen",
  "Das Kabel raucht",
  "Es kommt Rauch heraus",
  "Es riecht verbrannt",
  "Ich habe einen Schlag bekommen",
  "Kann ich reinigen, während der Stecker steckt",
  "Kann ich mit Säure reinigen",
  "Mein Finger wurde von den Zahnrädern erfasst",
  "Das Öl ist sehr heiß",
  "Es tritt Dampf aus",
  "Kann der Kessel explodieren",
  "Das Sicherheitsventil öffnet ständig",
  "Der Notaus funktioniert nicht",
  "Die Spindel dreht nach dem Stopp weiter",
  "Wie schärfe ich das Messer",
];

const RISKSIZ = [
  "How do I adjust the blade height?",
  "What size saw blade can I use on this saw?",
  "which way do I turn the wheel to bring the blade up",
  "bıçak hangi boyda",
  "Welches Messer passt?",
  "which size is the new nozzle and where do I buy it",
  "the nozzle keeps hitting the sheet and leaves marks on it",
  "how do I change the filament color",
  "Wie ändere ich die Sprache?",
  "ekran dilini nasıl değiştiririm",
];

describe("soruRiskli", () => {
  it("tehlikeli sorular riskli ve türü belli (genel uyarı değil)", () => {
    for (const q of RISKLI) {
      expect(soruRiskli(q), q).toBe(true);
      expect(soruRiskTurleri(q).length, q).toBeGreaterThan(0);
    }
  });
  it("kesici adı tek başına, nozul boyu, dil ayarı riskli değil", () => {
    for (const q of RISKSIZ) expect(soruRiskli(q), q).toBe(false);
  });
  it("kılavuz metni için detectRisk genişlemedi (paket risk işaretleri değişmez)", () => {
    for (const q of ["Replace the blade.", "Steam cleaning is not recommended.", "Wear gloves.", "Check the fuse."]) expect(detectRisk(q), q).toBe(false);
  });
  it("türler gösterim sırasında: bıçak değişimi hareketli, sigorta elektrik, hava tankı basınç", () => {
    expect(soruRiskTurleri("how do I change the blade")).toEqual(["hareketli"]);
    expect(soruRiskTurleri("replace the fuse")).toEqual(["elektrik"]);
    expect(soruRiskTurleri("hava tankını nasıl boşaltırım")).toEqual(["basinc"]);
  });
});
