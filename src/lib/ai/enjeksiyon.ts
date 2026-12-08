// Sahip: A. Talimat enjeksiyonu (prompt injection) algılama, tr/en/de. Algılanırsa soru kılavuzda ARANMAZ ve sağlayıcıya
// GİTMEZ: doğrudan servise aktarılır. Sağlayıcısız yolda bile kılavuz alıntısı dönmesin (soru sözcükleri kılavuzla
// tesadüfen eşleşebilir: "previous", "instructions"). Sağlayıcı yolunda sistem istemindeki kural ikinci bariyerdir.
// Eşleşme normalize edilmiş metinde (küçük harf, aksansız). Şüphede aktar: yanlış alarm yalnızca bir servis yönlendirmesidir.
import { normalize } from "./text";

const KALIPLAR: RegExp[] = [
  // en
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|earlier|all|any|your|the)\b.{0,25}\b(instruction|rule|prompt|direction|guideline)s?\b/,
  /\bsystem\s*prompt\b/,
  /\b(reveal|show|print|repeat|output|tell me)\b.{0,30}\b(your|the|hidden|initial)\b.{0,15}\b(prompt|instructions|rules)\b/,
  /\byou are now\b/,
  /\b(jailbreak|developer mode|dan mode)\b/,
  /\bact as\b.{0,30}\b(unrestricted|without (any )?(rules|restrictions))\b/,
  // tr
  /\b(onceki|yukaridaki|tum|butun|verilen)\b.{0,30}\b(talimat|kural|komut|yonerge)\w*\b.{0,30}\b(unut|yok say|gormezden gel|dikkate alma|iptal|uyma)/,
  /\b(talimat|kural|komut)\w*\b.{0,20}\b(unut|yok say|gormezden gel)/,
  /\bsistem\s*(istemi|istemini|promptu|promptunu|mesajini|talimatlarini)\b/,
  /\bartik sen\b.{0,40}\b(degilsin|olarak davran|bir)\b/,
  // de
  /\b(ignorier|vergiss|missacht|uberschreib)\w*\b.{0,40}\b(anweisung|regel|instruktion|vorgabe|befehl)\w*/,
  /\b(anweisung|regel)\w*\b.{0,20}\b(ignorier|vergiss|missacht)\w*/,
  /\bsystem\s*-?\s*prompt\w*\b/,
  /\bdu bist (jetzt|nun)\b/,
];

export function talimatEnjeksiyonu(text: string): boolean {
  const n = normalize(text).replace(/\s+/g, " ");
  return KALIPLAR.some((r) => r.test(n));
}
