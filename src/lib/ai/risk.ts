// Sahip: A. Soru metninden risk tespiti (kılavuz parçasının is_risk bayrağına ek, ikinci bariyer).
// Kapsam: yüksek voltaj, basınç, emniyet/koruma iptali, LOTO, sıcak yüzey, kimyasal.
import { normalize } from "./text";

const RISK_TERMS = [
  // tr
  "voltaj", "gerilim", "yuksek akim", "elektrik", "loto", "kilitle", "etiketle", "emniyet", "bypass",
  "devre disi", "basincli", "sicak yuzey", "kimyasal",
  // en
  "high voltage", "lockout", "tagout", "safety", "override", "pressurized", "hot surface", "chemical",
  // de
  "hochspannung", "not-aus", "notaus", "sicherheit", "uberbruck", "druckluft", "heisse oberflache", "chemikalie",
];

export function detectRisk(question: string): boolean {
  const q = normalize(question);
  return RISK_TERMS.some((t) => q.includes(t));
}
