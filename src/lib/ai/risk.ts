// Sahip: A. Soru metninden risk tespiti (kılavuz parçasının is_risk bayrağına ek, ikinci bariyer).
// Kapsam: yüksek voltaj, basınç, emniyet/koruma iptali, LOTO, sıcak yüzey, kimyasal.
import { normalize } from "./text";

const RISK_TERMS = [
  // tr
  "voltaj", "gerilim", "yuksek akim", "elektrik", "loto", "kilitle", "etiketle", "emniyet", "bypass",
  "devre disi", "basincli", "sicak yuzey", "kimyasal",
  "yanik", "yanabilir", "yaralan", "yangin", "elektrik carpma", "sicak nozul", "sicak tabla",
  // en
  "high voltage", "lockout", "tagout", "safety", "override", "pressurized", "hot surface", "chemical",
  "burn", "scald", "electric shock", "electrical", "injur", "fire hazard", "overheat", "heated", "hot nozzle", "hot bed", "heatbed",
  // de
  "hochspannung", "not-aus", "notaus", "sicherheit", "uberbruck", "druckluft", "heisse oberflache", "chemikalie",
  "verbrenn", "stromschlag", "verletz", "brandgefahr", "uberhitz", "heisse duse",
];

export function detectRisk(question: string): boolean {
  const q = normalize(question);
  return RISK_TERMS.some((t) => q.includes(t));
}
