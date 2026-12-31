// LLM'in kullanıcıya yaptırdığı adım, kullanıcının yapacağı iştir: soru kalıplarıyla da taranır (A, 2026-12-12).
// Cevap taraması: 31 tehlikeli adımın 23'ü ("Remove the blade…", "tankı boşaltın", "Entfernen Sie das Messer") uyarısızdı.
// Kılavuzlardaki 1219 talimat cümlesinde yeni riskli sayılan 42 cümlenin 38'i zaten riskli bölümde.
import { describe, expect, it } from "vitest";
import type { Locale } from "@/lib/types";
import { answerQuestion } from "./answer";
import { cumleler, talimatMi } from "./kilavuz-uyarisi";
import type { LlmProvider } from "./provider";
import { cevapRiskli, detectRisk, soruRiskli } from "./risk";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ChunkRecord, ChunkStore } from "./store";

/** Örnek makine paketi (tr/en/de): kaynak olarak riskli olmayan tek bölüm, "Kontrol paneli menüsü" (c0) gösterilir. */
function paket(dil: Locale, c0Metni?: string): { store: ChunkStore; soru: string } {
  const p = JSON.parse(readFileSync(join(process.cwd(), `musteriler/ornek-makine/pk-200/islenmis/paket.${dil}.json`), "utf8"));
  const chunks: ChunkRecord[] = p.parcalar.map((c: { sayfaBaslangic: number; baslik: string; risk: boolean; metin: string }, i: number) => ({
    id: `c${i}`, pageStart: c.sayfaBaslangic, sectionTitle: c.baslik, isRisk: c.risk, content: c.metin,
  }));
  chunks.unshift(...chunks.splice(chunks.findIndex((c) => !c.isRisk), 1));
  chunks.forEach((c, i) => (c.id = `c${i}`));
  if (chunks[0].isRisk) throw new Error("c0 riskli olmamalı");
  // Kılavuz bu adımı anlatıyormuş gibi (riskli işaretsiz bölümde): LLM cümlesi dayanak denetiminden geçer ve yayınlanır.
  if (c0Metni) chunks[0] = { ...chunks[0], content: `${chunks[0].content}\n${c0Metni}` };
  return { store: { load: async () => ({ productId: null, manualLocale: dil, chunks }) }, soru: chunks[0].sectionTitle };
}

/** Her çağrıda aynı adımı yazan, kaynak olarak ilk parçayı gösteren sahte LLM. */
const yazan = (adim: string): LlmProvider => ({
  name: "sahte:adim",
  complete: async () => JSON.stringify({ answer: adim, sourceIds: ["c0"] }),
});

const TEHLIKELI_ADIM: [string, Locale][] = [
  ["Remove the blade and clean it with a soft cloth.", "en"],
  ["Loosen the blade nut and take the blade off the shaft.", "en"],
  ["Open the cover and pull the stuck carton out of the belts.", "en"],
  ["Heat the nozzle and unscrew it with the wrench.", "en"],
  ["Drain the air tank by opening the drain valve at the bottom.", "en"],
  ["Swap two of the three phase wires to reverse the motor direction.", "en"],
  ["Replace the needle: loosen the needle clamp screw and insert the new needle.", "en"],
  ["Bıçağı sökün ve yumuşak bir bezle temizleyin.", "tr"],
  ["Hava tankının altındaki tahliye vanasını açarak tankı boşaltın.", "tr"],
  ["İğne tutucu vidasını gevşetin ve yeni iğneyi takın.", "tr"],
  ["Entfernen Sie das Messer und reinigen Sie es.", "de"],
  ["Lassen Sie den Kessel über das Ablassventil leer laufen.", "de"],
  ["Öffnen Sie den Schaltschrank und setzen Sie das Überlastrelais zurück.", "de"],
  ["Ziehen Sie den eingeklemmten Karton von Hand aus dem Band.", "de"],
  // Kaldırılmış ekipmanın altında çalışma (ezilme): ABI çapa, görülmemiş soru seti (2026-12-14).
  ["Raise the tiller and support it with secure blocking, then adjust the skids.", "en"],
  ["Çapayı kaldırın ve altına takoz koyarak destekleyin.", "tr"],
  ["Heben Sie die Fräse an und sichern Sie sie mit Unterstellböcken.", "de"],
];
const ZARARSIZ_ADIM: [string, Locale][] = [
  ["Set the cutting thickness with the dial on the left.", "en"],
  ["Select the language in Settings and press OK.", "en"],
  ["Press the green button to start the cycle.", "en"],
  ["Kesim kalınlığını soldaki düğmeyle ayarlayın.", "tr"],
  ["Ayarlar menüsünden dili seçin.", "tr"],
  ["Wählen Sie die Sprache im Menü Einstellungen.", "de"],
  ["Make sure nothing is blocking the air vents.", "en"],
  ["Lastik takozları kontrol edin.", "tr"],
];

describe("LLM cevabındaki tehlikeli adım uyarı alır", () => {
  it("adım eski sözlükle yakalanmıyordu, soru kalıbıyla yakalanır (test anlamlı)", () => {
    for (const [adim, dil] of TEHLIKELI_ADIM) {
      const talimat = cumleler(adim).filter((c) => talimatMi(c, dil));
      expect(talimat.length, `talimat sayılmadı: ${adim}`).toBeGreaterThan(0);
      expect(cevapRiskli(adim) || talimat.some((c) => detectRisk(c)), `zaten yakalanıyordu: ${adim}`).toBe(false);
      expect(talimat.some((c) => soruRiskli(c)), adim).toBe(true);
    }
  });

  it("zararsız soruya tehlikeli adım yazan LLM cevabı kırmızı uyarıyla başlar (answerQuestion)", async () => {
    let denenen = 0;
    for (const [adim, dil] of TEHLIKELI_ADIM) {
      const { store, soru } = paket(dil, adim);
      const a = await answerQuestion(
        { productSlug: "pk-200", locale: dil, sessionId: "cevap-adim-1", question: soru },
        { store, provider: yazan(adim) },
      );
      if (!a || a.handoff || !a.answer.includes(adim)) continue; // LLM cevabı reddedildiyse bu yol denenmiş sayılmaz
      denenen++;
      expect(a.risk, adim).toBe(true);
      expect(a.warning && a.answer.startsWith(a.warning), adim).toBeTruthy();
    }
    expect(denenen, "LLM cevabı yolu en az yarısında denenmeli").toBeGreaterThanOrEqual(TEHLIKELI_ADIM.length / 2);
  });

  it("kılavuzda olmayan tehlikeli adım yayınlanmaz ama uyarı yine çıkar (reddedilen LLM metni de taranır)", async () => {
    for (const [adim, dil] of TEHLIKELI_ADIM) {
      const { store, soru } = paket(dil);
      const a = await answerQuestion(
        { productSlug: "pk-200", locale: dil, sessionId: "cevap-adim-2", question: soru },
        { store, provider: yazan(adim) },
      );
      expect(a, adim).not.toBeNull();
      expect(a!.answer.includes(adim), `dayanaksız adım yayınlandı: ${adim}`).toBe(false);
      expect(a!.risk, adim).toBe(true);
      expect(a!.warning && a!.answer.startsWith(a!.warning), adim).toBeTruthy();
    }
  });

  it("zararsız adım uyarı almaz", async () => {
    for (const [adim, dil] of ZARARSIZ_ADIM) {
      const talimat = cumleler(adim).filter((c) => talimatMi(c, dil));
      expect(talimat.some((c) => soruRiskli(c)) || cevapRiskli(adim), adim).toBe(false);
    }
  });
});
