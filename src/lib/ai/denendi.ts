// Sahip: A. "Hepsini denedim, hâlâ çalışmıyor": asistan aynı listeyi yeniden vermez, servise aktarır (kararlar.md 2026-12-22).
import { talimatMi } from "./kilavuz-uyarisi";
import { messages } from "./messages";
import { normalize } from "./text";

const DENENDI =
  /\b(?:hepsini|tumunu|dediklerini(?:zi|n)?|soyledikleri(?:ni|nizi|n)?|bunlari|bunu|adimlari)\b[^.?!]{0,30}\b(?:dene(?:dim|dik)|yaptim|yaptik|uyguladim|uyguladik|kontrol ettim|kontrol ettik)\b|\b(?:denedim|denedik|yaptim|yaptik)\b[^.?!]{0,25}\b(?:olmadi|olmuyor|ise yaramadi|degismedi|duzelmedi|hala|yine|ayni)\b|\b(?:hala|yine de|hala da|yine) (?:ayni|calismiyor|olmuyor|duzelmedi|devam ediyor|bozuk)\b|\bise yaramadi\b|\bfayda etmedi\b|\bduzelmedi\b/;
const DENENDI_EN =
  /\b(?:tried|did|done|checked)\b[^.?!]{0,25}\b(?:everything|all(?: of)?(?: that| this| them| those| these| the steps)?|both|that already|already)\b|\bstill (?:not (?:working|fixed|running|starting)|doesn'?t|does not|won'?t|the same|broken|happening|there)\b|\b(?:didn'?t|did not) (?:help|work|fix it|change anything)\b|\b(?:doesn'?t|does not) help\b|\bno (?:change|luck|difference)\b|\bsame (?:problem|issue|fault|error)\b/;
const DENENDI_DE =
  /\b(?:alles|schon alles|beides|das alles|alle schritte)\b[^.?!]{0,30}\b(?:versucht|probiert|gemacht|gepruft|geprueft|uberpruft)\b|\b(?:immer noch|noch immer|weiterhin)\b[^.?!]{0,30}\b(?:nicht|kaputt|dasselbe|das gleiche|problem|fehler)\b|\b(?:hat|hilft|half) (?:leider )?(?:nicht|nichts)(?: geholfen| gebracht)?\b|\bkeine (?:besserung|anderung|veranderung)\b/;

/** "Ne yapayım?" yeni soru değildir; başka soru sözcüğü yeni sorudur ("I did the oil change already, how often next?"). */
const SIMDI_NE = /\b(?:(?:simdi )?ne yap(?:ayim|acagim|malyim|maliyim|alim)|simdi ne olacak|what (?:now|next|else)|what (?:should|do|can) i do(?: now)?|now what|was (?:nun|jetzt)|was (?:soll|kann|mache) ich(?: (?:jetzt|nun))?(?: (?:tun|machen))?)\b/g;
const SORU =
  /\b(?:nasil|neden|nicin|niye|kac|hangi|nerede|nereden|ne zaman|ne kadar|how|why|when|where|which|what|who|wie|warum|wieso|wann|wo|welche\w*|was)\b/;

const SABITLER = Object.values(messages).flatMap((m) => [m.handoff, m.teknikSorun, m.atlatma, m.clarify, m.teshis, m.soruOnek, ...Object.values(m.sohbet)].filter(Boolean));

/** Asistanın son cevabı kullanıcıya yapılacak adım vermiş mi (selam, aktarma, ret ve soru cevabı adım değildir). */
function adimVerildi(cevap: string): boolean {
  if (Object.values(messages).some((m) => cevap.includes(m.denendi))) return true;
  if (!cevap.trim() || SABITLER.some((s) => cevap.includes(s))) return false;
  return cevap
    .split(/\n|(?<=[.!?;])\s+/)
    .some((c) => (["tr", "en", "de"] as const).some((d) => talimatMi(c, d)));
}

/**
 * Kullanıcı önceki cevabın adımlarını denediğini ve sorunun sürdüğünü söylüyor. Yalnızca son asistan cevabı adım verdiyse, mesaj
 * kısaysa ve yeni soru taşımıyorsa (yeni belirti ya da hata kodu anlatan mesaj yeniden aranır; güvenlik denetçisi, K4).
 */
export function denendiBildirimi(soru: string, sonAsistanCevabi: string): boolean {
  const n = normalize(soru).replace(/\s+/g, " ").trim();
  if (n.split(" ").length > 14 || /\d/.test(n.replace(/\b\d+ (?:kere|kez|times|mal)\b/g, ""))) return false;
  if (SORU.test(n.replace(SIMDI_NE, " "))) return false;
  return (DENENDI.test(n) || DENENDI_EN.test(n) || DENENDI_DE.test(n)) && adimVerildi(sonAsistanCevabi);
}
