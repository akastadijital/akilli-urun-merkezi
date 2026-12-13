// Sahip: A. Günlük dil -> kılavuz terimi kavramları (tr/en/de). Sağlayıcı gerektirmez.
// Operatör "bant takıldı, öttü" yazar; kılavuz "sıkışma", "alarm" der. Bir kavram, sorudaki herhangi bir üyeyle tetiklenir
// ve kılavuz parçasında herhangi bir üyesi geçince o parçaya TEK eşleşme sayılır (bir sözcük iki kez saymaz).
// Kavramlar bilerek dar tutulur: genel sözcük ("ses", "sil", "yok") eklenmez; konu dışı soru yine servise gider.
// Üyeler normalize edilmiş biçimde yazılır (küçük harf, aksansız, ASCII); arama kökü (stem) ile karşılaştırılır.
import { stem } from "./text";

export interface Kavram {
  ad: string;
  uyeler: string[];
}

export const KAVRAMLAR: Kavram[] = [
  {
    ad: "sikisma",
    uyeler: [
      "sikisma", "sikisti", "sikismis", "takildi", "takili", "takilmis", "tikandi", "tikali", "tikanma", "donmuyor",
      "jam", "jammed", "jamming", "stuck", "blocked", "blockage", "clogged",
      "klemmt", "verklemmt", "blockiert", "stau", "verstopft",
    ],
  },
  {
    ad: "alarm",
    uyeler: [
      "alarm", "ottu", "otuyor", "bip", "bipliyor", "siren",
      "beep", "beeping", "buzzer",
      "piept", "signalton",
    ],
  },
  {
    ad: "hata",
    uyeler: ["hata", "ariza", "arizali", "error", "fault", "failure", "fehler", "stoerung", "storung", "defekt"],
  },
  {
    ad: "asiri-isinma",
    uyeler: [
      "isindi", "isiniyor", "kizdi", "sicak", "sicaklik", "temperature", "temperatur",
      "overheat", "overheating", "overheated", "hot",
      "heiss", "ueberhitzt", "uberhitzt", "ueberhitzung",
    ],
  },
  {
    ad: "calismiyor",
    uyeler: [
      "acilmiyor", "calismiyor", "baslamiyor", "kalkmiyor", "calismaz",
      "startup", "dead", "inoperative",
      "startet", "anlaufen", "ausgefallen",
    ],
  },
  {
    // "açtım ama panel karanlık" ~ kılavuz "backlight of the operation panel does not light up" (JUKI s.22).
    ad: "ekran-karanlik",
    uyeler: ["karanlik", "karardi", "kapkara", "dark", "blank", "unlit", "backlight", "dunkel", "hintergrundbeleuchtung"],
  },
  {
    ad: "sizinti",
    uyeler: ["sizdiriyor", "sizinti", "akitiyor", "sizma", "leak", "leaking", "leakage", "undicht", "leck", "tropft"],
  },
  {
    ad: "gurultu",
    uyeler: [
      "gurultu", "tikirti", "tikirdiyor", "vizilti", "vizildiyor",
      "noise", "noisy", "rattle", "rattling", "grinding", "squeal", "clicking", "clicks", "skipping", "knocking",
      "geraeusch", "gerausch", "klappern", "klackern",
    ],
  },
  {
    ad: "fisten-cekme",
    uyeler: [
      "fisten", "fisini", "fisi",
      "unplug", "unplugging", "unplugged", "disconnect", "disconnecting", "disconnected",
      "ausstecken", "netzstecker", "stecker", "trennen",
    ],
  },
  {
    ad: "cocuk",
    uyeler: ["cocuk", "cocuklar", "cocuklarin", "child", "children", "kid", "kids", "kinder", "kindern"],
  },
  {
    ad: "malzeme",
    uyeler: ["malzeme", "malzemeler", "material", "materials", "werkstoff", "werkstoffe", "materialien"],
  },
  {
    ad: "temizlik",
    uyeler: ["temizlik", "temizle", "temizlemek", "kirli", "clean", "cleaning", "dirty", "reinigen", "reinigung", "sauber"],
  },
  {
    ad: "yeniden-baslat",
    uyeler: [
      "sifirla", "sifirlama", "yeniden", "reset", "restart", "reboot",
      "neustart", "zuruecksetzen", "zurucksetzen",
    ],
  },
];

const KOKLER = KAVRAMLAR.map((k) => ({ ad: k.ad, kokler: new Set(k.uyeler.map(stem)) }));

/** Sorudaki sözcüklerin tetiklediği kavramlar (kök kümeleriyle). */
export function tetiklenenKavramlar(soruSozcukleri: string[]): { ad: string; kokler: Set<string>; tetikleyen: Set<string> }[] {
  const out: { ad: string; kokler: Set<string>; tetikleyen: Set<string> }[] = [];
  const qStems = soruSozcukleri.map(stem);
  for (const k of KOKLER) {
    const tetikleyen = new Set(qStems.filter((s) => k.kokler.has(s)));
    if (tetikleyen.size > 0) out.push({ ad: k.ad, kokler: k.kokler, tetikleyen });
  }
  return out;
}
