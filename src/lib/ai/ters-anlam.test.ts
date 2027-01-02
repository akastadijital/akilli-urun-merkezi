import { describe, expect, it } from "vitest";
import { ceviriKusuru } from "./cok-dilli";

describe("çeviride ters dönen anlam reddedilir", () => {
  it.each([
    ["Kapağı açmadan önce şalteri kapatınız.", "Open the cover, then switch off the breaker.", "tr", "en"],
    ["Fişi çekmeden kapağı açmayınız.", "Open the cover without unplugging.", "tr", "en"],
    ["Makina çalışırken kapağı açmak yasaktır.", "Open the cover while the machine is running.", "tr", "en"],
    ["Yağ miktarı 1,5 lt.", "Oil quantity 15 l.", "tr", "en"],
    ["Devir 1.400 d/dk", "Speed 1.4 rpm", "tr", "en"],
    ["Vidayı saat yönünün tersine çeviriniz.", "Turn the screw clockwise.", "tr", "en"],
    ["Vanayı açınız.", "Close the valve.", "tr", "en"],
    ["Turn the knob to the left.", "Düğmeyi sağa çevirin.", "en", "tr"],
    ["Loosen the bolt.", "Cıvatayı sıkın.", "en", "tr"],
    ["Turn the power ON.", "Gücü kapatın.", "en", "tr"],
    ["Raise the head.", "Kafayı indirin.", "en", "tr"],
    ["Only a qualified electrician may open the panel.", "Panoyu açabilirsiniz.", "en", "tr"],
    ["Wait 5 minutes before opening.", "Açtıktan sonra 5 dakika bekleyin.", "en", "tr"],
    ["Close the valve.", "Öffnen Sie das Ventil.", "en", "de"],
    ["Turn the screw clockwise.", "Tournez la vis dans le sens antihoraire.", "en", "fr"],
    ["Cıvatayı gevşetin.", "Serrare il bullone.", "tr", "it"],
  ] as const)("%s -> %s", (k, h, kd, d) => expect(ceviriKusuru(k, h, kd, d)).not.toBeNull());
});
describe("doğru çeviri geçer", () => {
  it.each([
    ["Kapağı açmadan önce şalteri kapatınız.", "First switch off the breaker, then open the cover.", "tr", "en"],
    ["Fişi çekmeden kapağı açmayınız.", "Do not open the cover without unplugging.", "tr", "en"],
    ["Do not open the cover.", "Kapağı kapalı tutun, açmayın.", "en", "tr"],
    ["Yağ miktarı 1,5 lt.", "Oil quantity 1.5 l.", "tr", "en"],
    ["Devir 1.400 d/dk", "Speed 1,400 rpm", "tr", "en"],
    ["Acil durdurma butonuna basın.", "Press the emergency stop button.", "tr", "en"],
    ["Remove the cover.", "Kapağı açın.", "en", "tr"],
    ["Schließen Sie das Kabel an.", "Kabloyu bağlayın.", "de", "tr"],
    ["Turn the screw counterclockwise.", "Drehen Sie die Schraube gegen den Uhrzeigersinn.", "en", "de"],
    ["Contact a qualified technician.", "Contactez un technicien qualifié.", "en", "fr"],
  ] as const)("%s -> %s", (k, h, kd, d) => expect(ceviriKusuru(k, h, kd, d)).toBeNull());
});
