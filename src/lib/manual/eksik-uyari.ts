// Yayın öncesi eksik uyarı denetimi (kararlar.md 2026-12-10, dayanaklı uyarı).
// Sohbetteki kırmızı uyarı kılavuzun kendi uyarı cümlesine dayanır; kılavuz tehlikeli bir adımı uyarısız anlatıyorsa sohbet
// yalnızca genel uyarı verebilir. Bu denetim o adımları yayından ÖNCE bulur: tehlike sözcüğü taşıyan bir TALİMAT cümlesi var
// ama kendisinde ve bölümün önceki parçasında uyarı cümlesi yok. İnsan her adayı kabul ya da ret eder; kabul edilen uyarı
// parçanın metnine işaretli bir cümle olarak girer, üretici onay sayfasında ayrıca görür ve onayla kılavuzun parçası olur.
import { bolumAdi, uyariCumleleri } from "@/lib/ai/kilavuz-uyarisi";
import { cevapRiskli, detectRisk, riskTurleri, type RiskTuru } from "@/lib/ai/risk";
import { normalize } from "@/lib/ai/text";
import type { Paket } from "./paket";

/** Eklenen uyarının işareti (kılavuz dilinde). Ayıklayıcı bunu uyarı cümlesi sayar; onay sayfası ayrıca gösterir. */
export const EK_UYARI_ISARETI = { tr: "⚠ EK UYARI:", en: "⚠ ADDED WARNING:", de: "⚠ ERGÄNZTER WARNHINWEIS:" } as const;
const EK_UYARI_KALIP = /^⚠ (EK UYARI|ADDED WARNING|ERGÄNZTER WARNHINWEIS):\s*(.+)$/;

export interface EksikUyariAdayi {
  /** paket.parcalar içindeki sıra */
  parca: number;
  sayfa: number;
  baslik: string;
  /** Kılavuzdaki talimat cümlesi (olduğu gibi) */
  cumle: string;
  turler: RiskTuru[];
  /** Eklenecek uyarı metni (kılavuz dilinde; insan ya da LLM önerir, insan düzeltir) */
  uyari: string;
  /** null: karar verilmedi · true: eklenecek · false: gerek yok */
  kabul: boolean | null;
  /** LLM'in gerekçesi (varsa) */
  gerekce?: string;
}

/** Talimat cümlesi mi: emir kipi (tr -In/-ın…, de "… Sie", en cümle başı fiil) ya da "you must/should". */
const EN_FIIL =
  /^(open|remove|disconnect|connect|replace|check|clean|adjust|loosen|tighten|insert|push|pull|heat|touch|lift|unscrew|screw|install|uninstall|detach|attach|reach|turn|switch|press|hold|drain|refill|fill|grease|oil|lubricate|cut|unload|load|place|put|take|release|bleed|reset|start|run|operate|power|plug|unplug|disassemble|assemble|wipe|spray|apply|use|set|move|slide|rotate|bend|change|repair|inspect|service|wait|let|keep|make)\b/;
export function talimatMi(cumle: string, dil: "tr" | "en" | "de"): boolean {
  const n = normalize(cumle).replace(/^[\s\d.)•*\-–:]+/, "").trim();
  if (dil === "en") return EN_FIIL.test(n) || /\byou (must|should|need to|have to)\b/.test(n);
  // tr: cümle ya da yan cümle emirle biter ("sökün.", "açınız", "bekleyin;")
  if (dil === "tr") return /\p{L}+(in|un|iniz|unuz)\s*[.!;,]?(\s|$)/u.test(n.replace(/\b(icin|once|sonra|kadar)\b/g, ""));
  return /^\p{L}+(en|n) sie\b/u.test(n) || /\b(mussen|sollten) sie\b/.test(n); // de: "Öffnen Sie …"
}

const CUMLE = /\n+|(?<=[.!?])\s+(?=[\p{Lu}\d"„“(•\-–])/u;

/** Belirleyici aday listesi: uyarısız parçalardaki tehlike sözcüklü talimatlar. Uyarı metni boş başlar. */
export function eksikUyariAdaylari(p: Paket): EksikUyariAdayi[] {
  const adaylar: EksikUyariAdayi[] = [];
  p.parcalar.forEach((c, i) => {
    const onceki = i > 0 && bolumAdi(p.parcalar[i - 1].baslik) === bolumAdi(c.baslik) ? p.parcalar[i - 1].metin : "";
    if (uyariCumleleri(c.metin).length > 0 || (onceki && uyariCumleleri(onceki).length > 0)) return;
    const goruldu = new Set<string>();
    for (const ham of c.metin.split(CUMLE)) {
      const cumle = ham.replace(/\s+/g, " ").trim();
      if (cumle.length < 12 || goruldu.has(cumle)) continue;
      // Tehlike: soru sözlüğü ya da cevap sözlüğü (elektronik kutusu, kablolar, sigorta gibi elektrikle iş ifadeleri dahil).
      if (!talimatMi(cumle, p.kilavuz.dil) || !(detectRisk(cumle) || cevapRiskli(cumle))) continue;
      goruldu.add(cumle);
      adaylar.push({ parca: i, sayfa: c.sayfaBaslangic, baslik: c.baslik, cumle, turler: riskTurleri(cumle), uyari: "", kabul: null });
    }
  });
  return adaylar;
}

/** LLM'e giden eleme istemi: hangi adım gerçekten tehlikeli ve uyarı gerektirir, uyarı metni ne olmalı (kılavuz dilinde). */
export function denetimIstemi(p: Paket, adaylar: EksikUyariAdayi[]): { system: string; user: string } {
  const dil = { tr: "Turkish", en: "English", de: "German" }[p.kilavuz.dil];
  return {
    system: [
      "You review a machine manual before publication for missing safety warnings.",
      "Each STEP is an instruction from the manual with no warning nearby. Decide if carrying it out exposes the user to a hazard (electricity, hot surfaces, moving parts, pressure, chemicals, disabled safety devices) that the manual should warn about.",
      `If yes, write ONE short warning sentence in ${dil}, in the manual's tone, that states the precaution (for example: disconnect the power, let it cool, wear gloves). Do not invent values or procedures that are not common safety practice.`,
      'Reply with JSON only: {"items":[{"no":number,"needed":boolean,"warning":string,"reason":string}]}.',
    ].join("\n"),
    user: adaylar.map((a, i) => `STEP ${i + 1} (page ${a.sayfa}, section "${a.baslik}"): ${a.cumle}`).join("\n"),
  };
}

/** LLM cevabını adaylara uygular: gereksiz denilenler kabul=false, gerekli denilenlere önerilen uyarı yazılır (kabul yine insanda). */
export function denetimCevabiUygula(raw: string, adaylar: EksikUyariAdayi[]): EksikUyariAdayi[] {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return adaylar;
  let items: unknown;
  try {
    items = (JSON.parse(m[0]) as { items?: unknown }).items;
  } catch {
    return adaylar;
  }
  if (!Array.isArray(items)) return adaylar;
  const sonuc = adaylar.map((a) => ({ ...a }));
  for (const it of items as { no?: unknown; needed?: unknown; warning?: unknown; reason?: unknown }[]) {
    const a = typeof it.no === "number" ? sonuc[it.no - 1] : undefined;
    if (!a) continue;
    if (typeof it.reason === "string") a.gerekce = it.reason.slice(0, 300);
    if (it.needed === false) a.kabul = false;
    else if (it.needed === true && typeof it.warning === "string") a.uyari = it.warning.replace(/\s+/g, " ").trim().slice(0, 300);
  }
  return sonuc;
}

/**
 * Kabul edilen uyarıları pakete işler: uyarı, talimat cümlesinden hemen önce kendi satırında, işaretli cümle olarak girer;
 * parça riskli işaretlenir. Aynı uyarı iki kez eklenmez. Kabul edilip metni boş olan aday hata sayılır.
 */
export function uyarilariEkle(p: Paket, adaylar: EksikUyariAdayi[]): { paket: Paket; eklenen: number; hatalar: string[] } {
  const paket: Paket = { ...p, parcalar: p.parcalar.map((c) => ({ ...c })) };
  const isaret = EK_UYARI_ISARETI[p.kilavuz.dil];
  const hatalar: string[] = [];
  let eklenen = 0;
  for (const a of adaylar.filter((x) => x.kabul === true)) {
    const c = paket.parcalar[a.parca];
    const uyari = a.uyari.replace(/\s+/g, " ").trim();
    if (!c) {
      hatalar.push(`parça ${a.parca} yok`);
      continue;
    }
    if (!uyari) {
      hatalar.push(`s.${a.sayfa} "${a.cumle.slice(0, 60)}": kabul edildi ama uyarı metni boş`);
      continue;
    }
    const satir = `${isaret} ${uyari}`;
    if (c.metin.includes(satir)) continue;
    const yer = c.metin.indexOf(a.cumle);
    c.metin = yer >= 0 ? `${c.metin.slice(0, yer)}\n${satir}\n${c.metin.slice(yer)}`.replace(/^\n/, "") : `${satir}\n${c.metin}`;
    c.risk = true;
    eklenen++;
  }
  return { paket, eklenen, hatalar };
}

/** Metindeki eklenmiş uyarılar (onay sayfasında ayrıca gösterilir). */
export function ekUyarilar(metin: string): string[] {
  return metin
    .split("\n")
    .map((s) => s.trim().match(EK_UYARI_KALIP)?.[2]?.trim())
    .filter((s): s is string => !!s);
}

export function denetimMarkdown(baslik: string, adaylar: EksikUyariAdayi[]): string {
  const satir = (a: EksikUyariAdayi) =>
    `| ${a.sayfa} | ${a.baslik.replace(/\|/g, "/")} | ${a.cumle.replace(/\|/g, "/")} | ${a.uyari.replace(/\|/g, "/") || "—"} | ${a.kabul === null ? "karar bekliyor" : a.kabul ? "eklenecek" : "gerek yok"} |`;
  return [
    `# Eksik uyarı denetimi: ${baslik}`,
    "",
    `${adaylar.length} aday (uyarısız bölümde tehlike sözcüğü taşıyan talimat). Her biri için \`kabul\` (true/false) ve \`uyari\` metnini JSON dosyasında doldurun, sonra \`npm run kilavuz -- uyari-ekle\`.`,
    "",
    "| Sayfa | Bölüm | Talimat | Önerilen uyarı | Karar |",
    "| --- | --- | --- | --- | --- |",
    ...adaylar.map(satir),
    "",
  ].join("\n");
}
