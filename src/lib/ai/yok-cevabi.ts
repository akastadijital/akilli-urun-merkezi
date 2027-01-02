// Yapay zekâ "kılavuzda yok" dediğinde, kılavuzda yeri kesin belli olan iki durum servise aktarılmaz (sınav v0.1.127):
//  1. Soru bir arıza kodu soruyor ve kod kılavuzda tek bölümde yazıyor ("Fehler 12 auf dem Display" -> E-12, s.20): o bölümün
//     kendi metni gösterilir.
//  2. Sorulan işin bölümü var ama adımlar yalnız resimde ("8. ANBRINGEN DER NADEL", s.7): bölüm, sayfası ve uyarısı söylenir.
// Tahmin yok: kod aynen eşleşmeli, başlık sorulan parçayı ve işi adlandırmalı. Soru kılavuzda geçmeyen bir model adı taşıyorsa
// (başka makine) ikisi de çalışmaz, soru servise gider.
import { resimliBolum } from "@/lib/manual/kalite";
import { butunUyarilar, emniyetCumleleri } from "./emniyet-cumlesi";
import { isTurleri } from "./kilavuz-uyarisi";
import { parcaSoruKodunuTasiyor } from "./retrieve";
import type { ChunkRecord } from "./store";
import { normalize, tokenize } from "./text";

const bolumAdi = (t: string) => t.replace(/\s*\((?:part|teil|bölüm) \d+\)\s*$/i, "").trim();

/** Takma/yerleştirme işi: `isTurleri`nin parça değiştirme fiillerinde olmayan karşılıklar. */
const TAKMA =
  /\b(?:attach\w*|insert\w*|fit(?:ting)?|mount\w*|put (?:in|on)|plac(?:e|ing)|thread\w*|anbring\w*|einsetz\w*|setz\w*|einleg\w*|einfadel\w*|einfuhr\w*|aufsetz\w*|tak(?:ma\w*|il\w*|ar\w*|aca\w*|ay\w*|im|sam)|yerlestir\w*|gecir\w*)\b/;

/** Birleşik parça adının ikinci sözcüğü (tr/en). */
const BASKA_PARCA = /^(?:bar|plate|holder|clamp|screw|shaft|guard|cover|housing|block|arm|lever|thread\w*|mil\w*|plaka\w*|tutucu\w*|vida\w*|kapa[gk]\w*|kol\w*|govde\w*|yata[gk]\w*)$/;

/** Kılavuzda hiç geçmeyen model/kod sözcüğü ("DDL-9000", "R4520"): soru başka makineyi soruyor olabilir. */
function yabanciModel(soru: string, tum: ChunkRecord[], urun: string): boolean {
  const kilavuz = normalize([urun, ...tum.map((c) => `${c.sectionTitle} ${c.content}`)].join(" ")).replace(/[^\p{L}\p{N}]/gu, "");
  // Ayrı yazılmış model: "DDL 9000", "SPK 800". Harf kısmı büyük yazılmış ya da kılavuzun model önekiyse bakılır.
  for (const m of soru.matchAll(/(?<![\p{L}\d])(\p{Lu}|\p{L}{2,5})[ -](\d{3,5})(?![\d])(?!\s*(?:mm|cm|kg|v|w|hz|rpm|bar|psi|sti|d\/dk|V|W|Hz)(?!\p{L}))/gu)) {
    const onek = normalize(m[1]);
    if (/^(?:error|err|hata|fehler|alarm|code|kod|und|ve|and|no|nr|e|f|a)$/.test(onek) || kilavuz.includes(onek + m[2])) continue;
    if (m[1] === m[1].toUpperCase() || new RegExp(`${onek}\\d{3}`).test(kilavuz)) return true;
  }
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
  const sozcukler = tokenize(soru).map(normalize);
  const takma = TAKMA.test(normalize(soru)) || /\b(?:wechs\w*|tausch\w*|replac\w*|chang\w*|swap\w*|degis\w*)\b/.test(normalize(soru));
  /** Aynı ad, yalnız çekim eki farkıyla: "Nadel" ~ "Nadeln"; "Nadelstange" başka parçadır. */
  const ayniAd = (a: string) => sozcukler.some((s) => (s.startsWith(a) || a.startsWith(s)) && s.length >= 3 && Math.abs(s.length - a.length) <= 3);
  const aday = tum.filter((c) => {
    if (!resimliBolum(c.sectionTitle, c.content)) return false;
    const ad = bolumAdi(c.sectionTitle).replace(/^\s*\d+[.)]?\s*/, "");
    // Takma bölümü sökme ya da ayar sorusuna gösterilmez.
    if (!isAdi(ad) || (TAKMA.test(normalize(ad)) && !takma)) return false;
    // Başlıktaki parça adlarının hepsi soruda: "Anbringen der Nadel" ↔ "neue nadel"; "Nadelstange" başka parçadır.
    const nesne = tokenize(ad).filter((x) => x.length >= 3 && !/^\d/.test(x) && !TAKMA.test(x) && isTurleri([x]).size === 0);
    // "Needle bar", "iğne mili": ardındaki sözcük başka bir parçayı adlandırıyorsa bu bölüm onun değildir.
    if (nesne.some((x) => sozcukler.some((s, i) => s.startsWith(normalize(x)) && BASKA_PARCA.test(sozcukler[i + 1] ?? "")))) return false;
    return nesne.length > 0 && nesne.every((x) => ayniAd(normalize(x)));
  });
  return new Set(aday.map((c) => bolumAdi(c.sectionTitle))).size === 1 ? aday[0] : null;
}

const KOD_SATIRI = /^\s*(?:[•*-]\s*)?(?:[A-Z]{1,3}[- ]?\d{1,4}|(?:[Ee]rror|ERROR|[Hh]ata|HATA|[Ff]ehler|FEHLER|[Aa]larm|ALARM)\s*(?:[Cc]ode|[Kk]odu)?\s*:?\s*[A-Z]{0,2}-?\d{1,4})(?![\p{L}\d])/u;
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
  // Listenin üstünde emniyet kuralı varsa kırpılmaz.
  if (butunUyarilar(satirlar.slice(0, baslar[0]).join("\n")).length > 0) return null;
  // Art arda yazılmış kodlar aynı neden ve çözümü paylaşır (JUKI "E730 … / E731 … / • Check the connector"): birlikte gösterilir.
  const aciklama = (i: number) => i < satirlar.length && satirlar[i].trim() !== "" && !baslar.includes(i);
  let bas = sorulan[0];
  while (baslar.includes(bas - 1)) bas--;
  let son = sorulan[0] + 1;
  while (son < satirlar.length && !aciklama(son)) son++;
  while (son < satirlar.length && !baslar.includes(son)) son++;
  // Kesilen kısımda işaretsiz emniyet kuralı varsa (şeritte kendiliğinden çıkmaz) liste kırpılmaz.
  if (emniyetCumleleri([...satirlar.slice(0, bas), "", ...satirlar.slice(son)].join("\n")).length > 0) return null;
  return satirlar.slice(bas, son).join("\n").trim();
}
