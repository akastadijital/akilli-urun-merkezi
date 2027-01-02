// Yapay zekâ "kılavuzda yok" dediğinde, kılavuzda yeri kesin belli olan iki durum servise aktarılmaz (sınav v0.1.127):
//  1. Soru bir arıza kodu soruyor ve kod kılavuzda tek bölümde yazıyor ("Fehler 12 auf dem Display" -> E-12, s.20): o bölümün
//     kendi metni gösterilir.
//  2. Sorulan işin bölümü var ama adımlar yalnız resimde ("8. ANBRINGEN DER NADEL", s.7): bölüm, sayfası ve uyarısı söylenir.
// Tahmin yok: kod aynen eşleşmeli, başlık sorulan parçayı ve işi adlandırmalı. Soru kılavuzda geçmeyen bir model adı taşıyorsa
// (başka makine) ikisi de çalışmaz, soru servise gider.
import { resimliBolum } from "@/lib/manual/kalite";
import { isTurleri } from "./kilavuz-uyarisi";
import { parcaSoruKodunuTasiyor } from "./retrieve";
import type { ChunkRecord } from "./store";
import { normalize, stem, tokenize } from "./text";

const bolumAdi = (t: string) => t.replace(/\s*\((?:part|teil|bölüm) \d+\)\s*$/i, "").trim();

/** Takma/yerleştirme işi: `isTurleri`nin parça değiştirme fiillerinde olmayan karşılıklar. */
const TAKMA =
  /\b(?:attach\w*|insert\w*|fit(?:ting)?|mount\w*|put (?:in|on)|plac(?:e|ing)|thread\w*|anbring\w*|einsetz\w*|setz\w*|einleg\w*|einfadel\w*|einfuhr\w*|aufsetz\w*|tak(?:ma\w*|il\w*|ar\w*|aca\w*|ay\w*|im|sam)|yerlestir\w*|gecir\w*)\b/;

/** Kılavuzda hiç geçmeyen model/kod sözcüğü ("DDL-9000", "R4520"): soru başka makineyi soruyor olabilir. */
function yabanciModel(soru: string, tum: ChunkRecord[], urun: string): boolean {
  const kilavuz = normalize([urun, ...tum.map((c) => `${c.sectionTitle} ${c.content}`)].join(" ")).replace(/[^\p{L}\p{N}]/gu, "");
  return tokenize(soru).some((t) => /^(?=.*\p{L})(?=.*\d{3})[\p{L}\d-]{4,}$/u.test(t) && !kilavuz.includes(t.replace(/-/g, "")));
}

/** Arıza kodunun tek bölümü; kod birden çok bölümde ya da hiç yoksa null (hangisi olduğu tahmin edilmez). */
export function kodunBolumu(soru: string, tum: ChunkRecord[], urun = ""): ChunkRecord | null {
  const tasiyan = tum.filter((c) => parcaSoruKodunuTasiyor(c, soru));
  // Kodun adı başlıkta olan bölüm öbürlerinden (kodu yalnız anan) öncedir.
  const baslikta = tasiyan.filter((c) => parcaSoruKodunuTasiyor({ sectionTitle: c.sectionTitle, content: "" }, soru));
  const aday = baslikta.length > 0 ? baslikta : tasiyan;
  if (new Set(aday.map((c) => bolumAdi(c.sectionTitle))).size !== 1 || yabanciModel(soru, tum, urun)) return null;
  return aday[0];
}

/** Sorulan işi adlandıran, adımları yalnız resimde olan bölüm; tek değilse null. */
export function resimliIsBolumu(soru: string, tum: ChunkRecord[], urun = ""): ChunkRecord | null {
  const isAdi = (t: string) => isTurleri([t]).size > 0 || TAKMA.test(normalize(t));
  if (!isAdi(soru) || yabanciModel(soru, tum, urun)) return null;
  const soruKok = new Set(tokenize(soru).map(stem));
  const aday = tum.filter((c) => {
    if (!resimliBolum(c.sectionTitle, c.content)) return false;
    const ad = bolumAdi(c.sectionTitle).replace(/^\s*\d+[.)]?\s*/, "");
    if (!isAdi(ad)) return false;
    // Başlıktaki parça adlarının hepsi soruda: "Anbringen der Nadel" ↔ "neue nadel"; "Nadelstange" başka parçadır.
    const nesne = tokenize(ad).filter((x) => x.length >= 3 && !/^\d/.test(x) && !TAKMA.test(x) && isTurleri([x]).size === 0);
    return nesne.length > 0 && nesne.every((x) => soruKok.has(stem(x)));
  });
  return new Set(aday.map((c) => bolumAdi(c.sectionTitle))).size === 1 ? aday[0] : null;
}

const KOD_SATIRI = /^\s*(?:[•*-]\s*)?(?:[A-Z]{1,3}[- ]?\d{1,4}|(?:error|hata|fehler|alarm)\s*(?:code|kodu)?\s*:?\s*[A-Z]{0,2}-?\d{1,4})(?![\p{L}\d])/iu;
/**
 * Arıza kodu listesinde yalnız sorulan kodun satırları ("E733 …" satırından sonraki kod satırına kadar). Liste değilse (üçten az
 * kod satırı), kod satır başında değilse ya da iki kez geçiyorsa null: bölümün tamamı gösterilir.
 */
export function kodBlogu(icerik: string, soru: string): string | null {
  const satirlar = icerik.split("\n");
  const baslar = satirlar.flatMap((s, i) => (KOD_SATIRI.test(s) ? [i] : []));
  if (baslar.length < 3) return null;
  const sorulan = baslar.filter((i) => parcaSoruKodunuTasiyor({ sectionTitle: "", content: KOD_SATIRI.exec(satirlar[i])![0] }, soru));
  if (sorulan.length !== 1) return null;
  return satirlar.slice(sorulan[0], baslar.find((i) => i > sorulan[0]) ?? satirlar.length).join("\n").trim();
}
