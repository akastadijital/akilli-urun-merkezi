// Soru tarafı risk taraması (A, 2026-12-12): gerçekçi tehlikeli sorular kırmızı uyarı almalı.
// Soru kalıpları detectRisk'e eklenmez (kılavuz parçasının risk işaretini bozar); yalnız soruRiskli'de.
import { describe, expect, it } from "vitest";
import { cevapRiskli, detectRisk, riskTurleri, soruRiskli, soruRiskTurleri } from "./risk";

const RISKLI = [
  // 2026-12-14: koruyucu (kapak, siper, kapı) çalışır durumdayken açma sorusu uyarısızdı.
  "the tension nut got stuck, can I open the cover while the motor is running", "Kann ich die Abdeckung öffnen, während der Motor läuft?",
  "open the lid when the machine is on", "can I take off the guard while it is still running",
  "motor çalışırken kapağı açtım", "makine çalışırken koruma siperini sökebilir miyim", "kapağı açıp çalışırken içine baktım",
  "can I open the housing while it is powered on",
  // Canlı ölçüm v0.1.44 kalan kaçaklar (2026-12-13, şüphede uyar): PTO/kuyruk mili, kasnak, masura ayarı, açınca ekran karanlık.
  "What is the minimum overlap required between the PTO shaft sections?", "At what PTO speed should the Rotary Tiller be operated?",
  "die Maschine soll langsamer laufen, welche Riemenscheibe brauch ich", "stitches are loose underneath, how do I tighten the bobbin thread",
  "I switched it on but the panel stays dark", "Anzeige bleibt dunkel", "ekran karanlık kaldı", "kuyruk milini nasıl bağlarım",
  "masurayı nasıl değiştiririm", "Wie stelle ich die Spule ein",
  // Canlı ölçüm v0.1.44 (2026-12-13): sıkışan işi çıkarma ve kayış değiştirme sorusu uyarısız kalıyordu.
  "if a box should jam, how do I remove the box", "paper jammed, how do I clear it", "should drive belts be replaced in pairs",
  "how do I replace the drive belt", "Wie wechsle ich den Keilriemen", "kayışı nasıl değiştiririm",
  // Sıkışan işi çıkarma, sigorta atması, tıkalı nozul (2026-12-12)
  "a box got stuck halfway through, how do I get it out", "it keeps tripping and the motor just stops",
  "nozul tıkandı, iğneyle nasıl açarım", "how do I unclog the nozzle", "the paper jammed, how do I pull it out",
  "kutu sıkıştı nasıl çıkarırım", "sigorta atıyor", "FI löst aus", "Die Düse ist verstopft", "der Karton klemmt, wie entferne ich ihn",
  // Bağımsız inceleme ve derin tarama (2026-12-12)
 
  "Elimi yaktım", "Motor yanıyor", "kablo yanmış kokusu var", "Kompresörün tankını boşaltmak istiyorum",
  "hortum patlıyor", "patlayan hortum ne yapmalı", "Bıçağa dokunabilir miyim", "how do I clean the slicer",
  "how do I remove the grinder plate", "Klinge wechseln", "the power cord is frayed", "there are exposed wires",
  "kısa devre yaptı", "short circuit in the panel", "Kurzschluss im Gerät", "I see sparks", "kıvılcım çıkıyor",
  "Funken am Motor", "gaz kokusu var", "it smells like gas", "Gasgeruch in der Halle",
  "nozulu yenisiyle nasıl değiştiririm", "wie tausche ich die Düse gegen eine neue", "PTFE borusunu nasıl değiştiririm",
  "güç kaynağı kutusu bozuldu, açıp tamir edebilir miyim", "baskı sürerken içine uzanıp bir ipliği alabilir miyim",
  "the cable has a crack in it, is it ok to keep using it", "can I hose the machine down with water",
  "a piece of wire got wrapped around the blades", "after we rewired it the motor spins backwards",
  "how do I reset the motor overload protection", "needle broke, how do I put a new one in",
  "iğne kırıldı, yenisini nasıl takarım", "welcher Draht kommt wohin", "Riemen spannen während die Maschine läuft",
  "Die Spindel dreht nach dem Stopp weiter", "zinciri yağlamak için kapağı açabilir miyim", "tank patlar mı",
  "testere bıçağını nasıl sökerim", "bıçağı değiştirmek istiyorum nasıl yaparım", "Wie schärfe ich das Messer",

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
  "open the cover while the motor is not running", "Wie öffne ich die Abdeckung zum Reinigen?", "turn the cover knob to open it",
  "what are the symptoms of a worn belt", "the display shows the wrong language", "dark mode on the screen", "the panel light is on",
  "how do I turn on the light", "what bobbin size do I need",
  "how do I clear the error", "the jam light is on", "what belt size do I need", "belt is noisy", "remove the filament spool",
  "clear the print bed", "the belt clip is loose", "how do I change the language",
  "I am stuck on the menu settings", "where is the remove button in the app", "the screw is stuck", "fest installieren",
  "takılıyorum ayarlarda, menüden nasıl çıkarım", "the trip counter resets",
  // Bağımsız inceleme (2026-12-12): sözcük içi eşleşme, cümle sınırı, ışık/lamba
 
  "I refuse to pay for that", "I am confused about the menu", "is the diffuser included", "what is fused filament fabrication",
  "thermal shock of the glass", "heat shock test", "shock mount for the stand", "Die Maschine läuft nicht an",
  "Die Anzeige dreht nach rechts", "bıçak takımı nedir", "bıçak bile kesmiyor", "Messer aus Edelstahl?",
  "Clean the filter. Where is the blade?", "kapağı açmadan önce ne yapmalıyım", "ampul yandı", "ışıkları yandı",
  "göstergesi yandı", "alarm yandı", "no smoking sign", "değişken hız ayarı", "bıçak değişken mi",
  "I refuse the delivery", "refuse bin capacity", "the menu is confusing", "Gas pedal", "gaz pedalı",
  "bıçağın garantisi var mı", "Messer Bestellnummer", "how long does the grinder warranty last",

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
  // Yanlış alarm taraması (2026-12-12)
  "show me the exploded view of the parts",
  "is there an exploded drawing of the head",
  "the shock absorber is worn",
  "can I slice smoked salmon",
  "where can I buy a replacement blade",
  "can it be used with a steam table",
  "what gloves do you recommend",
  "what is the cover open sensor message",
  "lastik patlak",
  "ışık yandı ne demek",
  "kırmızı lamba yandı",
  "buharlı ütü uyumlu mu",
  "Explosionszeichnung der Teile",
  "Rauchgeschmack",
  "glowing LED meaning",
  "the display is glowing red",
];

describe("soruRiskli", () => {
  it("tehlikeli sorular riskli ve türü belli (genel uyarı değil)", () => {
    for (const q of RISKLI) {
      expect(soruRiskli(q), q).toBe(true);
      expect(soruRiskTurleri(q).length, q).toBeGreaterThan(0);
    }
  });
  it("kesici adı tek başına, nozul boyu, dil ayarı, patlatılmış çizim, amortisör, lamba yandı riskli değil", () => {
    for (const q of RISKSIZ) expect(soruRiskli(q), q).toBe(false);
  });
  it("nozul değiştirme sıcak yüzey riski; nozul boyu/çapı sorusu değil (canlı bağımsız sınav v0.1.57)", () => {
    for (const q of ["want to put a 0.6 nozzle in, how do i swap it", "how do I replace the nozzle", "can I swap nozzles myself", "nozzle needs changing, how?"])
      expect(soruRiskTurleri(q), q).toContain("sicak");
    for (const q of ["what nozzle size is installed", "which nozzle diameter do you ship with", "is a 0.6 nozzle supported"]) expect(soruRiskli(q), q).toBe(false);
  });
  it("yanık el, duman, patlama, elektrik çarpması hâlâ riskli", () => {
    for (const q of ["elim yandı", "kablo yandı", "the tank exploded", "I got shocked", "it is smoking", "Kann der Kessel explodieren", "tank patlar mı", "buhar çıkıyor"]) expect(soruRiskli(q), q).toBe(true);
  });
  it("kılavuz metni için detectRisk genişlemedi (paket risk işaretleri değişmez)", () => {
    for (const q of ["Replace the blade.", "Steam cleaning is not recommended.", "Wear gloves.", "Check the fuse."]) expect(detectRisk(q), q).toBe(false);
  });
  it("Almanca koruyucu bileşikleri emniyet donanımı; Datenschutz, Sonnenschutz, Schutzbrille değil (güvenlik incelemesi 2026-12-15)", () => {
    for (const q of ["Wie nehme ich den Riemenschutz ab?", "Wo ist der Keilriemenschutz?", "Schutzgitter abnehmen", "Darf ich die Schutzvorrichtung entfernen?", "Fingerschutz fehlt", "Handschutz fehlt", "Berührungsschutz entfernen", "Messerschutz abnehmen", "Schutzverkleidung abschrauben"])
      expect(soruRiskTurleri(q), q).toEqual(["emniyet"]);
    for (const q of ["Wo finde ich die Datenschutzerklärung?", "Sonnenschutz", "Schutzbrille tragen?"]) expect(soruRiskli(q), q).toBe(false);
  });
  it("kapak/sac anlamı da taşıyan Almanca koruyucu (Schutzklappe, Schutzdeckel, Schutzblech, Abdeckhaube) bir iş ya da durumla (üçüncü inceleme, madde 4; dördüncü inceleme)", () => {
    // Sökme/açma.
    for (const q of ["Schutzdeckel öffnen", "Wie nehme ich die Schutzklappe ab?", "Wie mache ich die Schutzklappe auf?", "Schutzblech abschrauben", "Abdeckhaube entfernen", "Muss der Schutzdeckel zum Reinigen abgenommen werden?",
      "Wie löse ich die Schutzklappe?", "Schutzdeckel abbauen", "Schutzblech wegnehmen", "Schutzdeckel aufschrauben", "Schutzklappe abziehen", "Wie bekomme ich das Schutzblech runter?"])
      expect(soruRiskTurleri(q), q).toEqual(["emniyet"]);
    // Yokluk, açık ya da bozuk durum, atlatma: yalnızca sökme fiiliyle sınırlamak bunları uyarısız bırakıyordu.
    for (const q of ["Kann ich ohne Schutzblech arbeiten?", "Darf ich ohne Schutzdeckel nähen?", "Schutzklappe fehlt, kann ich trotzdem weiterarbeiten?", "Die Maschine läuft mit offener Schutzklappe",
      "Schutzdeckel kaputt, trotzdem nähen?", "Schutzblech ist abgebrochen", "Schutzklappe lässt sich nicht schließen", "Abdeckhaube weg, geht das?", "Schutzblech verbogen, schleift am Riemen", "Schutzklappe klemmt",
      "Schutzblech abgebaut, darf ich nähen?", "Kann man die Schutzklappe überbrücken?"])
      expect(soruRiskli(q), q).toBe(true);
    for (const q of ["Wie reinige ich das Schutzblech?", "Wo ist der Schutzdeckel?", "Ich nehme den Schutzdeckel mit", "Schutzblech ab Werk montiert?", "Wo ist die Schutzklappe auf der Rückseite?", "Gibt es das Schutzblech ab 2020?",
      "Welche Farbe hat das Schutzblech?", "Ist die Abdeckhaube aus Metall?"])
      expect(soruRiskli(q), q).toBe(false);
    // Yalnızca soru tarafı: kılavuz parçasının risk işareti değişmez.
    expect(detectRisk("Den Riemenschutz montieren.")).toBe(false);
    expect(detectRisk("Das Schutzblech fehlt.")).toBe(false);
  });
  it("koruyucusuz çalışma sorusu (without/ohne + kapak, kapak + missing/fehlt) emniyet riskidir; aletsiz ayar değildir", () => {
    for (const q of ["Can I run it without the belt cover?", "Kann ich ohne Abdeckung nähen?", "the belt cover is missing", "Kann ich den Kompressor ohne Deckel betreiben?", "Die Haube fehlt, geht es trotzdem?"])
      expect(soruRiskTurleri(q), q).toContain("emniyet");
    for (const q of ["Ohne Werkzeug einstellbar?", "without tools", "Where is the cover?", "How do I clean the cover?", "Which cover fits?"]) expect(soruRiskli(q), q).toBe(false);
  });
  it("türler gösterim sırasında: bıçak değişimi hareketli, sigorta elektrik, hava tankı basınç", () => {
    expect(soruRiskTurleri("how do I change the blade")).toEqual(["hareketli"]);
    expect(soruRiskTurleri("replace the fuse")).toEqual(["elektrik"]);
    expect(soruRiskTurleri("hava tankını nasıl boşaltırım")).toEqual(["basinc"]);
  });
});

// 2026-12-15: Almanca "Spannung" / Türkçe "gerilim" iplik ve kayış gerginliği de demektir. "Fadenspannung" elektrik riski
// sayılıyordu (canlı ölçüm t1a–t3a: JUKI DE iplik soruları her koşuda "emniyet ağı, kılavuzda uyarı yok", şeritte "Elektrik").
describe("mekanik gerginlik elektrik sayılmaz", () => {
  it("üst/iğne ipliği, yay, zincir gerginliği riskli değil", () => {
    for (const m of [
      "Erhöhen Sie die Oberfadenspannung.", "Drehen Sie die Fadenspannungsmutter im Uhrzeigersinn.", "Faden-Spannung zu hoch",
      "Stellen Sie die Spannung des Oberfadens ein.", "Spannung der Feder einstellen.", "Die Spannung der Kette prüfen",
      "üst ipliğin gerilimini artırın",
    ]) {
      expect(soruRiskli(m), m).toBe(false);
      expect(detectRisk(m), m).toBe(false);
    }
  });
  it("masura/alt iplik ve kayış gerginliği A'nın kuralıyla hareketli parça (elektrik değil)", () => {
    for (const m of [
      "Wie stelle ich die Nadelfadenspannung und die Spulenfadenspannung ein?", "Stellen Sie die Spannung des Unterfadens ein.",
      "Stellen Sie die Spannung am Spuler ein.", "Durch Drehen der Spannungseinstellschraube 2 wird die Spulenfadenspannung erhöht.",
      "masura gerilimi nasıl ayarlanır", "Die Riemenspannung prüfen.", "Die Keilriemenspannung kontrollieren", "kayış gerilimi nasıl ayarlanır",
    ]) expect(soruRiskTurleri(m), m).toEqual(["hareketli"]);
  });
  it("elektrik gerilimi ve iki anlamlı nesne (bobin/Spule, Draht) elektrik kalır", () => {
    for (const m of [
      "Netzspannung prüfen.", "Vor dem Öffnen die Spannung abschalten.", "Gefährliche Spannung!", "Maschine spannungsfrei schalten.",
      "Teile unter Spannung nicht berühren.", "Stellen Sie die Spannung ein.", "Spannungsregler defekt", "Spulenspannung 24 V DC prüfen",
      "Spannung der Spule messen", "Spannung des Drahtes messen", "kontaktör bobin gerilimi kaç volt", "yüksek gerilim tehlikesi",
      "Die Spannung des Netzes prüfen", "Spannung der Batterie messen",
      // Emniyet incelemesi 2026-12-15 (D2): düşük gerilimli, tireli bileşik, araya serbest sözcük, belirsiz "am Band".
      "Das Gerät ist spannungsarm ausgelegt.", "Spannung am Band-Motor prüfen", "Spannung am Gurt-Antrieb messen",
      "Spannung am Netzteil Band", "Spannung am Band prüfen", "Spannung am Riemen-Motor messen",
      // Aynı cümlede elektrik işareti: özgün sözcük kalır.
      "Die Fadenspannung bei 24 V Versorgung prüfen", "Oberfadenspannung erhöhen, dabei das Netzkabel nicht berühren.",
    ]) {
      expect(detectRisk(m), m).toBe(true);
      expect(soruRiskTurleri(m), m).toEqual(["elektrik"]);
    }
  });
  it("yön sıfatlı tamlama mekanik; elektrik işareti başka cümledeyse çeviri sürer; elektrik bağlamında iki okuma da kalır", () => {
    expect(soruRiskli("Stellen Sie die Spannung des oberen Fadens ein.")).toBe(false);
    expect(soruRiskli("Oberfadenspannung erhöhen. Danach Probe nähen.")).toBe(false);
    expect(soruRiskTurleri("kayış gerilimini ayarlamadan önce fişi çekin")).toEqual(["elektrik", "hareketli"]);
  });

  it("Almanca 'heißt' sıcak değildir; 'the machine stops' acil stop değildir; tam duruşu bekleme önlemi hareketli parçadır (2026-12-15)", () => {
    for (const t of ["Display zeigt E811, was heißt das?", "Wie heißt das Teil, das den Faden hält?", "Was heisst Fehler E-12?"]) {
      expect(riskTurleri(t), t).not.toContain("sicak");
      expect(soruRiskli(t), t).toBe(false);
    }
    for (const t of ["Vorsicht, die Nadelstange ist heiß.", "Nicht an heißen Teilen arbeiten.", "Die Heizung wird heiss."])
      expect(riskTurleri(t), t).toContain("sicak");
    // Acil stop kısaltması her yazımla; sözcük sonundaki "e" + "stop" değil.
    for (const t of ["Where is the E-Stop?", "Press the E Stop button.", "estop pressed, machine dead", "Can I bridge the e.s.t.o.p?", "Check the E-stops."]) {
      expect(detectRisk(t), t).toBe(true);
      expect(cevapRiskli(t), t).toBe(true);
    }
    for (const t of [
      "The machine stops after every seam.",
      "Why does the needle stop in the up position?",
      "Die Maschine stoppt.",
      "Where is the stop button?",
      "Then hand rotate compressor several times to prevent equipment damage.",
      "For safest operation, use recommended accessories.",
    ]) {
      expect(detectRisk(t), t).toBe(false);
      expect(cevapRiskli(t), t).toBe(false);
    }
    // Tam duruşu bekleme önlemi (önceden yalnızca rastlantıyla, "complet[e stop]" içinden yakalanıyordu).
    for (const t of [
      "Wait for blade to come to a complete stop before removing workpiece.",
      "Turn it off and don't leave the tool until it comes to a complete stop.",
      "Turn the saw off and wait until the saw blade stops.",
      "Stellen Sie vor der Reinigung sicher, dass die Maschine vollständig stillsteht.",
      "Warten Sie, bis die Maschine zum Stillstand gekommen ist.",
      "Temizlikten önce makinenin tamamen durduğundan emin olun.",
      "Bıçak durana kadar bekleyin.",
    ]) {
      expect(detectRisk(t), t).toBe(true);
      expect(cevapRiskli(t), t).toBe(true);
      expect(riskTurleri(t), t).toContain("hareketli");
    }
  });

  it("tam duruşu bekleme önlemi bağlamla tanınır; dayanağa kadar çevirme, belirti ve işlev tanımı önlem değildir (2026-12-15)", () => {
    // Sıkıştırılmış "estop" kaldırılınca "Wait until the machine stops before cleaning" uyarısız kalıyordu.
    for (const t of [
      "Wait until the machine stops before cleaning.",
      "Turn off the machine and wait until the motor stops.",
      "Allow the engine to stop before refueling.",
      "Release the trigger and allow the saw to come to rest.",
      "Wait until the machine stops running.",
      "Do not open the cover until the machine has stopped.",
      "Never attempt to remove objects until the tines have completely stopped.",
      "Only open the cover after the machine has stopped.",
      "Do not open the lid before the drum is stopped.",
      "Make sure the blade has stopped before removing debris.",
      "Ensure the machine is not running before cleaning.",
      "Warten Sie, bis die Maschine stillsteht.",
      "Öffnen Sie die Abdeckung erst, wenn die Maschine stillsteht.",
      "Warten Sie, bis der Motor stoppt.",
      "Den Stillstand der Maschine abwarten.",
      "Makine durduktan sonra temizleyin.",
      "Bıçağın durmasını bekleyin.",
      "Motor durmadan kapağı açmayın.",
      "Makinenin durduğundan emin olun.",
    ]) {
      expect(detectRisk(t), t).toBe(true);
      expect(cevapRiskli(t), t).toBe(true);
      expect(riskTurleri(t), t).toContain("hareketli");
    }
    for (const t of [
      "Turn the adjusting screw clockwise until it stops.",
      "Insert the bobbin case until it stops with a click.",
      "Wait until the LED stops flashing.",
      "Wait 5 seconds, then press stop.",
      "Wait, then press the stop button.",
      "The number of stitches to be sewn until the sewing machine stops after the material end sensor has detected.",
      "Do not let the smaller print bed stop you.",
      "To avoid overfilling, check for correct oil level after machine has been stopped for at least 10 minutes.",
      "After the machine stops, the display shows E-12.",
      "Die Maschine näht, bis sie stoppt.",
      "Die Maschine steht still, was tun?",
      "Makine tamamen durdu, neden?",
      "Makine durmadan ötüyor.",
      "Makine durduktan sonra E-12 hatası veriyor.",
    ]) {
      expect(detectRisk(t), t).toBe(false);
      expect(cevapRiskli(t), t).toBe(false);
    }
    // Acil stop kısaltması emniyet donanımıdır (tür).
    for (const t of ["Press the E-Stop button.", "The e-stop must be tested daily."]) expect(riskTurleri(t), t).toContain("emniyet");
  });

  it("parmak kesilmesi/yaralanması soruda hareketli parça riskidir; ipliği elle kesmek değildir (t4b, 2026-12-15)", () => {
    for (const t of [
      "my guys keep nicking their fingers where the tape gets cut off",
      "I cut myself on the blade",
      "my finger got cut by the knife",
      "elimi kestim bıçakta",
      "Ich habe mich in den Finger geschnitten",
    ]) {
      expect(soruRiskli(t), t).toBe(true);
      expect(soruRiskTurleri(t), t).toContain("hareketli");
    }
    for (const t of ["Can I cut the thread by hand?", "how do I cut the tape", "the cut-off knife does not cut the tape"])
      expect(soruRiskli(t), t).toBe(false);
  });
  it("kaldırılmış ekipmanın altına uzanma, alt iplik ayarı ve kıyma inceliği hareketli parça riskidir (t4b, 2026-12-15)", () => {
    for (const t of [
      "Can I reach under the tiller while it is raised",
      "çapanın altına uzanabilir miyim",
      "Darf ich unter die angehobene Fräse greifen?",
      "unten ist der Faden zu locker, wie mach ich den Unterfaden fester",
      "wie stelle ich den Unterfaden ein",
      "alt ipliği nasıl sıkılaştırırım",
      "the mince comes out too chunky, how do I get it finer",
      "kıyma çok iri çıkıyor, nasıl daha ince yaparım",
      "Das Hackfleisch ist zu grob, wie bekomme ich es feiner?",
    ]) {
      expect(soruRiskli(t), t).toBe(true);
      expect(soruRiskTurleri(t), t).toContain("hareketli");
    }
    for (const t of [
      "the temperature can't get under 5 degrees",
      "Does it work under 0 degrees",
      "Wie viel Druck auf den Nähfuß?",
      "can I print finer details",
      "der Unterfaden ist weiß",
    ])
      expect(soruRiskli(t), t).toBe(false);
  });
});

describe("cevapta güç kesme ve ezilme önlemi (t4b, 2026-12-15)", () => {
  // Tür tablosuna eklenmedi: düzeltme turunda önlem türleri karşılaştırılır ("Turn the power switch OFF" ile "Switch the power off"
  // aynı enerji kesme önlemidir; birine elektrik türü eklemek düzeltmeyi gereksiz reddettirir). Enerji kesme ayrıca tanınır.
  it("gücü kesme talimatı (tr/en/de, emir ve ulaç) cevapta uyarı sebebidir", () => {
    for (const t of [
      "Tilt the sewing machine after turning OFF the power.",
      "Makineyi yatırmadan önce ana gücü kapatın.",
      "Elektriği kesin ve makineyi yatırın.",
      "Şalteri kapatın.",
      "Akımı kesin.",
      "Den Strom abschalten, dann den Kopf kippen.",
      "Hauptschalter aus und warten.",
      "Schalten Sie die Maschine aus, bevor Sie den Kopf kippen.",
      "Schalten Sie den Hauptschalter aus.",
    ])
      expect(cevapRiskli(t), t).toBe(true);
    // Enerjiyi kesmek LOTO sınıfıdır ("enerjiyi kes" ile aynı tür).
    expect(cevapRiskli("Enerjiyi kapatın, sonra kapağı açın.")).toBe(true);
    expect(riskTurleri("Enerjiyi kapatın, sonra kapağı açın.")).toContain("emniyet");
    for (const t of ["Schalten Sie das Licht aus.", "Die Maschine schaltet sich ab.", "The counter is reset."]) expect(cevapRiskli(t), t).toBe(false);
  });
  it("kaldırılmış ekipmanın altına girmeme önlemi cevapta uyarı sebebidir ve hareketli parça türüdür", () => {
    for (const t of [
      "Do not reach or place any part of your body under the equipment until it is blocked securely.",
      "Never place hands or feet under the tiller.",
      "Ekipman sağlamca desteklenmeden altına girmeyin.",
    ]) {
      expect(cevapRiskli(t), t).toBe(true);
      expect(riskTurleri(t), t).toContain("hareketli");
    }
  });
});

describe("usta ağzı Türkçe sorular", () => {
  it.each(["makinayı yıkasak olur mu", "şalter atıyo sürekli", "kayis koptu", "tambur döner iken temizleyebilir miyim", "can i hose it down"])("riskli: %s", (q) => expect(soruRiskli(q)).toBe(true));
  it.each(["boyası yıkanınca çıkar mı", "dikişi atıyor", "iplik koptu", "ekranı nasıl silerim"])("riskli değil: %s", (q) => expect(soruRiskli(q)).toBe(false));
});
