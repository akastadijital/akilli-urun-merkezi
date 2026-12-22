// Yayın öncesi eksik uyarı denetimi (kararlar.md 2026-12-10, dayanaklı uyarı).
// Sohbetteki kırmızı uyarı kılavuzun kendi uyarı cümlesine dayanır; kılavuz tehlikeli bir adımı uyarısız anlatıyorsa sohbet
// yalnızca genel uyarı verebilir. Bu denetim o adımları yayından ÖNCE bulur: tehlike sözcüğü taşıyan bir TALİMAT cümlesi var
// ama kendisinde ve bölümün önceki parçasında uyarı cümlesi yok. İnsan her adayı kabul ya da ret eder; kabul edilen uyarı
// parçanın metnine işaretli bir cümle olarak girer, üretici onay sayfasında ayrıca görür ve onayla kılavuzun parçası olur.
import { bolumAdi, tehlikeliTalimatlar, uyariCumleleri } from "@/lib/ai/kilavuz-uyarisi";
export { talimatMi } from "@/lib/ai/kilavuz-uyarisi";
import { riskTurleri, type RiskTuru } from "@/lib/ai/risk";
import { normalize } from "@/lib/ai/text";
import type { SayfaDili } from "@/lib/types";
import type { Paket } from "./paket";

/** Eklenen uyarının işareti (kılavuz dilinde). Ayıklayıcı bunu uyarı cümlesi sayar; onay sayfası ayrıca gösterir. */
export const EK_UYARI_ISARETI: Record<SayfaDili, string> = {
  tr: "⚠ EK UYARI:",
  en: "⚠ ADDED WARNING:",
  de: "⚠ ERGÄNZTER WARNHINWEIS:",
  // Kılavuz çevirileri (src/lib/ceviri): işaret çevrilmez, dilin kendi biçimi yazılır.
  fr: "⚠ AVERTISSEMENT AJOUTÉ :",
  it: "⚠ AVVERTENZA AGGIUNTA:",
  es: "⚠ ADVERTENCIA AÑADIDA:",
  ar: "⚠ تحذير مضاف:",
};

/** Satır eklenmiş uyarıysa işaretsiz metni, değilse null. */
export function ekUyariAyir(satir: string): string | null {
  const s = satir.trim();
  const isaret = Object.values(EK_UYARI_ISARETI).find((i) => s.startsWith(i));
  return (isaret && s.slice(isaret.length).trim()) || null;
}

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

/** Denetimin okuduğu kadarı: paket ya da veritabanındaki taslak kılavuz (sihirbaz 5. adım). */
export interface DenetimGirdisi {
  kilavuz: { dil: Paket["kilavuz"]["dil"] };
  parcalar: { baslik: string; sayfaBaslangic: number; metin: string }[];
}

/** Kumanda paneli/menü adımı ("Press Enter and the pressure setting flashes", "Press Down Arrow to change the settings"). */
const MENU_ISLEMI =
  /^\s*(\d+[.)]\s*)?(press|tap|select|scroll|use the (up|down) arrow|tusuna bas\w*|druck\w* sie)\b.*\b(enter|arrows?|button|key|menu|display|screen|lcd|tus\w*|menu\w*|taste\w*|anzeige)\b/;

/**
 * Kendisi önlem olan talimat: tehlikeden uzak durma, emniyet donanımını kullanma/takma, enerjiyi kesme ("Keep children and
 * bystanders away", "Use saw blade guard … for every operation", "remove the power plug", "turn OFF the power switch").
 * Uyarılması gereken tehlikeli adım değil, uyarının kendisidir.
 */
const ONLEM_TALIMATI = new RegExp(
  [
    "\\bkeep\\b.*\\b(away|clear|in place|nearby|at least)\\b",
    "^\\W*(\\d+[.)]\\s*)?(always )?(use|install|reinstall|attach)\\b.*\\b(guards?|shields?|push (stick|block)s?|riving knife|anti-?kickback)\\b",
    "\\bmake (certain|sure)\\b.*\\b(guards?|shields?)\\b.*\\b(in place|installed)\\b",
    "\\b(remove|pull( out)?) the (power )?plug\\b|\\bturn (off )?the power( switch)? off\\b|\\bturn off the power\\b|\\bpress off button\\b",
    "\\bturn (the )?(air and )?(electrical )?(power|supplies|supply)\\b.*\\boff\\b",
    "\\buzak tut\\w*|\\bkoruyucu\\w* tak\\w*|\\bfernhalten\\b|\\bschutz\\w* (anbringen|verwenden)\\b",
  ].join("|"),
);

/** Talimat değil başlık/teknik bilgi kırıntısı: büyük harfli başlıkla başlar, 3 sözcükten kısadır ya da tanım satırıdır. */
function baslikKirintisi(cumle: string): boolean {
  const sozcukler = cumle.match(/\p{L}[\p{L}'’-]*/gu) ?? [];
  if (sozcukler.length < 3) return true;
  // Terim tanımı ya da teknik değer satırı: "• Push stick – A wooden or plastic stick…", "Power Requirements: Electrical – 115 VAC"
  if (/^\W*[\p{L} ]{3,30}\s[–—-]\s(a|an|the)\s/iu.test(cumle) || /^\W*[\p{L} ]{3,30}(requirements|specifications|daten|gereksinim\w*):/iu.test(cumle)) return true;
  return sozcukler.slice(0, 2).every((s) => s.length > 1 && s === s.toUpperCase());
}

/** Cümleden hemen önceki satır eklenmiş uyarı mı (bu adım zaten denetlenip uyarılmış). */
function ekUyariyla(metin: string, cumle: string): boolean {
  const yer = metin.indexOf(cumle);
  if (yer <= 0) return false;
  const onceki = metin.slice(0, yer).replace(/\s+$/, "").split("\n").at(-1) ?? "";
  return ekUyariAyir(onceki) !== null;
}

/** Belirleyici aday listesi: uyarısız parçalardaki tehlike sözcüklü talimatlar. Uyarı metni boş başlar. */
export function eksikUyariAdaylari(p: DenetimGirdisi): EksikUyariAdayi[] {
  const adaylar: EksikUyariAdayi[] = [];
  p.parcalar.forEach((c, i) => {
    const onceki = i > 0 && bolumAdi(p.parcalar[i - 1].baslik) === bolumAdi(c.baslik) ? p.parcalar[i - 1].metin : "";
    const komsuUyarilar = [...uyariCumleleri(c.metin), ...(onceki ? uyariCumleleri(onceki) : [])];
    const komsuTurler = new Set(komsuUyarilar.flatMap((u) => riskTurleri(u)));
    // Tehlike: soru sözlüğü ya da cevap sözlüğü (elektronik kutusu, kablolar, sigorta gibi elektrikle iş ifadeleri dahil).
    // Parçada ya da bölüm başında AYNI türden uyarı varsa adım uyarılmış sayılır; ilgisiz uyarı (eldiven) elektrikle işi örtmez.
    // Kendisi uyarı olan cümle ("KEEP FINGERS CLEAR of the Auger", "Use caution when opening fill plug") aday değildir.
    // Türü belirlenemeyen adımı yakındaki herhangi bir uyarı örter; yalnızca kumanda/menü kullandıran adım aday değildir.
    const kendisiUyari = new Set(uyariCumleleri(c.metin).map((u) => u.replace(/\s+/g, " ").trim()));
    for (const cumle of tehlikeliTalimatlar(c.metin, p.kilavuz.dil)) {
      const turler = riskTurleri(cumle);
      if (kendisiUyari.has(cumle.replace(/\s+/g, " ").trim()) || uyariCumleleri(cumle).length > 0) continue;
      if (turler.length === 0 ? komsuUyarilar.length > 0 : turler.some((t) => komsuTurler.has(t))) continue;
      const n = normalize(cumle);
      if (MENU_ISLEMI.test(n) || ONLEM_TALIMATI.test(n) || baslikKirintisi(cumle) || ekUyariyla(c.metin, cumle)) continue;
      adaylar.push({ parca: i, sayfa: c.sayfaBaslangic, baslik: c.baslik, cumle, turler: riskTurleri(cumle), uyari: "", kabul: null });
    }
  });
  return adaylar;
}

/**
 * Uyarıyı parçanın metnine işler: talimat cümlesinden hemen önce kendi satırında, işaretli cümle olarak. Aynı satır
 * zaten varsa metin değişmez. Cümle metinde yoksa uyarı parçanın başına girer.
 */
export function uyariSatiriEkle(metin: string, cumle: string, uyari: string, dil: Paket["kilavuz"]["dil"]): string {
  const satir = `${EK_UYARI_ISARETI[dil]} ${uyari.replace(/\s+/g, " ").trim()}`;
  if (metin.includes(satir)) return metin;
  const yer = metin.indexOf(cumle);
  return yer >= 0 ? `${metin.slice(0, yer)}\n${satir}\n${metin.slice(yer)}`.replace(/^\n/, "") : `${satir}\n${metin}`;
}

/** LLM'e giden eleme istemi: hangi adım gerçekten tehlikeli ve uyarı gerektirir, uyarı metni ne olmalı (kılavuz dilinde). */
export function denetimIstemi(p: DenetimGirdisi, adaylar: EksikUyariAdayi[]): { system: string; user: string } {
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
    const yeni = uyariSatiriEkle(c.metin, a.cumle, uyari, p.kilavuz.dil);
    if (yeni === c.metin) continue;
    c.metin = yeni;
    c.risk = true;
    eklenen++;
  }
  return { paket, eklenen, hatalar };
}

/** Metindeki eklenmiş uyarılar (onay sayfasında ayrıca gösterilir). */
export function ekUyarilar(metin: string): string[] {
  return metin
    .split("\n")
    .map(ekUyariAyir)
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
