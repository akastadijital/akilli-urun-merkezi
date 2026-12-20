import { describe, expect, it } from "vitest";
import { degerSorusu } from "./deger-sorusu";

describe("degerSorusu (saf değer sorusu; ölçüm adayı)", () => {
  it.each([
    "üst kafanın kutuya bastırma basıncı fabrikadan kaç psi ayarlı geliyo?",
    "how many watts does the power supply pull max",
    "Wieviel Stiche pro minute packt die normale 8700?",
    "makine kaç watt çekiyor",
    "how many tines on the 5 ft model?",
  ])("değer sorusu: %s", (q) => expect(degerSorusu(q)).toBe(true));

  it.each([
    // iş fiili: değer bir işin parametresi
    "Mit welchem Drehmoment muss ich die Klemmen im Schaltschrank nachziehen?",
    "what torque do i tighten the new nozzle to on the heater block?",
    "how often do i have to grease the u joints on the pto shaft",
    "cut my pto shaft down to fit, whats the least overlap it still needs",
    "when im blowing dust off stuff with shop air whats the max pressure",
    "can i rewire this thing to run on 220v?",
    "yan dişli kutusuna kaç litre yağ giriyo, hangi yağı koyim",
    // arıza / olay
    "air pressure is low, what should i check",
    "i hit OFF but the motor keeps spinning for like 15 sec and hisses",
    "hazneyi etle tıka basa doldurdum, makine çalışırken birden durdu",
    "saw wont start at all. plugged in, hit the green button, nothing",
    // değer sormuyor
    // emniyet değeri: bekleme/soğuma, şu anki durum, elektrik bağlantısı, ayar parametresi, kullanma (güvenlik denetçisi 2026-12-21)
    "how hot does the nozzle get",
    "Wie heiß wird die Platte nach dem Abschalten?",
    "how much pressure is in the tank right now",
    "how long should I wait after power off before touching the blade",
    "Wie lange muss ich nach dem Ausschalten warten?",
    "kaç dakika beklemeliyim",
    "kaç volt var prizde",
    "is this a 220v grinder? what kind of outlet do i need for it",
    "what torque do I use for the blade bolt",
    "what gap do I need on the blade guard",
    "what kind of oil goes in the gearbox",
    "how much oil does it hold",
    // emniyet atlatma ve emniyet donanımı
    "what max psi can I run if I override the pressure switch",
    "what pressure does it hold if I jumper the interlock",
    "Welchen Druck hält es, wenn ich das Sicherheitsventil entferne?",
    "emniyet valfini çıkarırsam kaç bara kadar dayanır",
    "what psi does the safety valve on the oil tank pop off at?",
    "how do I change the blade",
    "makineden duman çıkıyor",
  ])("değer sorusu değil: %s", (q) => expect(degerSorusu(q)).toBe(false));
});
