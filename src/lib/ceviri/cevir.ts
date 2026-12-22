// Sahip: A. Kılavuz metnini çevirir (panel; sonucu üretici onaylar). Asistanın cevap çevirisiyle aynı motor ve denetimler
// (cok-dilli.ts satirlariCevir: sayı, kod, birim, yasak/olumsuzluk, yazı sistemi, ikinci LLM ile anlam karşılaştırması) + uyarı düzeyi.
// Satır yapısı kaynaktakiyle aynı kalır. Denetimden geçmeyen cümle GİZLENMEZ: reddedilen çeviri nedeniyle birlikte döner,
// insan düzeltmeden kılavuz yayına hazırlanmaz.
import { belirsizGider, CIKIS_SYSTEM, satirlariCevir, type SatirKusuru } from "@/lib/ai/cok-dilli";
import { KAYNAK_YASAK, OLUMSUZ } from "@/lib/ai/diller";
import type { LlmProvider } from "@/lib/ai/provider";
import { DEVAM } from "@/lib/manual/okuyucu";
import { EK_UYARI_ISARETI, ekUyariAyir } from "@/lib/manual/eksik-uyari";
import type { Locale, SayfaDili } from "@/lib/types";
import { adDefteri, listeSatirlari, parcaAdi, type ParcaAdi } from "./parca-adi";
import { gecenTerimler, terimBaglami, terimIstemi, terimKusuru, type UrunTerimi } from "./terim-listesi";
import { duzeyKusuru, terimMetni } from "./terimler";

/** Bir çağrıdaki kaynak metin (karakter) ve cümle sayısı üst sınırı; aynı anda en çok bu kadar çağrı. */
export const GRUP_KARAKTER = 2200;
const GRUP_CUMLE = 20;
export const PARALEL = 4;
const CEVIRI_MS = 90_000;
const DENETIM_MS = 60_000;

export interface CeviriKusuru {
  kaynak: string;
  ceviri: string;
  neden: string;
}
export interface CevrilenMetin {
  metin: string;
  kusurlar: CeviriKusuru[];
}

const HARF = /\p{L}/u;
/**
 * Çeviri birimi: satırın cümleleri. Asistanın bölücüsünden (cumlelere) farkı: kısa satır da bölünür ("Do not open the cover.
 * Do not touch the blade.": biri düşerse öbürü örtmesin), Arapça cümle de tanınır; kısaltmada ("max. Druck") bölünmez.
 */
const CUMLE_SONU =
  /(?<=[\p{Ll}\p{Script=Arabic}][.!?؟]|[)”"»][.!?؟]|\d[.!?؟])(?<!(?<!\p{L})(?:[Mm]ax|[Mm]in|[Mm]aks|[Cc]a|[Ii]nkl|[Ee]xkl|[Ee]vtl|[Gg]gf|[Bb]zw|[Uu]sw|[Vv]gl|[Nn]r|[Aa]bb|[Aa]bs|[Nn]o|[Ff]ig|[Rr]ef|[Aa]pprox|[Ii]ncl|[Ee]xcl|[Ee]tc|[Vv]s|[Öö]rn|[Bb]kz|[Yy]ak)\.)\s+(?=[\p{Lu}\p{Script=Arabic}¿¡«])/u;
export const cumleleri = (satir: string): string[] => satir.split(CUMLE_SONU).map((c) => c.trim()).filter(Boolean);
/** Denetim kalıplarının (KAYNAK_YASAK) görmediği yasak adları; çeviride olumsuzluk izi aranır. */
const YASAK_ADI: Record<Locale, RegExp> = {
  tr: /(?<!\p{L})(?:yasak|içilmez|girilmez|dokunulmaz)\p{L}*/iu,
  en: /\b(?:prohibited|forbidden|no (?:smoking|entry|access|open flames?|naked flames?|touching))\b/i,
  de: /(?<!\p{L})(?:verboten|untersagt|unzulässig)(?!\p{L})/iu,
};
/** Satır başındaki madde ya da parça numarası ("39 Hex Head Bolt", "3. Remove …") yerinde kalmalı: parça listesinde numara resimdeki yeridir. */
const numaraKusuru = (kaynak: string, hedef: string): string | null => {
  const no = kaynak.match(/^(\d+)[.)]?\s+(?=\p{Lu})/u)?.[1];
  return no && !new RegExp(`^${no}(?!\\d)`).test(hedef.trim()) ? `the line must start with the number ${no}` : null;
};
/**
 * Fransızca ve İtalyancada kesme işaretli kısaltma yalnızca ünlü (ya da h) önünde olur. Canlı deneme (2026-12-23): "autres
 * qu’commerciales" iki denetimden de geçti. Harf harf okunan kod ("l’M12", "l’RCD") hata değildir.
 */
const KISALTMA: Partial<Record<SayfaDili, string>> = {
  fr: "l|d|j|m|n|s|t|c|qu|jusqu|lorsqu|puisqu|quoiqu",
  it: "l|d|c|un|all|dall|dell|nell|sull|coll|quell|bell",
};
const kisaltmaKusuru = (hedef: string, dil: SayfaDili): string | null => {
  const kalip = KISALTMA[dil];
  if (!kalip) return null;
  for (const m of hedef.matchAll(new RegExp(`(?<![\\p{L}\\d'’])(?:${kalip})['’]([\\p{L}\\d]+)`, "giu"))) {
    // Aksanlı ünlü de ünlüdür ("l’étape", "c’è").
    const unlu = /^[aeiouyhœæ]/i.test(m[1].normalize("NFD"));
    const kod = /\d/.test(m[1]) || /^\p{Lu}{2,5}$/u.test(m[1]);
    if (!unlu && !kod) return `wrong elision before a consonant: ${m[0]}`;
  }
  return null;
};
/** Cümle düzeyinde kılavuza özgü denetim: uyarı düzeyi, satır başı numarası, yasak adı ve hatalı kısaltma. */
export const kilavuzKusuru = (kaynak: string, hedef: string, kaynakDili: Locale, dil: SayfaDili): string | null =>
  duzeyKusuru(kaynak, hedef, kaynakDili, dil) ?? numaraKusuru(kaynak, hedef) ?? (YASAK_ADI[kaynakDili].test(kaynak) && !OLUMSUZ[dil].test(hedef) ? "the prohibition or negation was lost" : null) ?? kisaltmaKusuru(hedef, dil);
/** Kaynak cümle yasak mı: insan düzeltmesinde cümle sayısı değişirse uyarılır. */
export const yasakli = (s: string, dil: Locale): boolean => KAYNAK_YASAK[dil].test(s) || YASAK_ADI[dil].test(s);

type Parca = { onEk: string; cumleler: string[]; sonEk: string };

/**
 * Bölüm metni başlığıyla başlıyorsa ("Safety Warnings NEVER operate …") başlık ayrı birimdir: başlıkla aynı çevrilir, cümleye
 * karışıp düşmez. Tek sözcüklü başlık ("Power" / "Power Cord must …") cümlenin parçası olabilir, yalnızca numara izliyorsa ayrılır.
 */
function basligiAyir(satir: string, baslik: string | undefined): string[] {
  const kalan = baslik && baslik.length <= 120 && satir.startsWith(`${baslik} `) ? satir.slice(baslik.length + 1).trim() : "";
  if (!kalan || !(/\s/.test(baslik!) ? /^[\p{Lu}\d•]/u : /^[\d•]/u).test(kalan)) return cumleleri(satir);
  return [...cumleleri(baslik!), ...cumleleri(kalan)];
}

/** Metin → satırlar → cümleler. Eklenmiş uyarı işareti ve "(part 2)" çevrilmez, dilin kendi biçimiyle geri konur. */
function ayir(metin: string, onceki: string | undefined, kaynakDili: Locale, dil: SayfaDili): Parca[] {
  return metin.split("\n").map((satir, i) => {
    const ek = ekUyariAyir(satir);
    const govde = ek ?? satir.trim();
    const devam = govde.match(DEVAM)?.[0] ?? "";
    const oz = devam ? govde.slice(0, -devam.length) : govde;
    return {
      onEk: ek !== null ? `${EK_UYARI_ISARETI[dil]} ` : "",
      cumleler: oz ? (i === 0 ? basligiAyir(oz, onceki) : cumleleri(oz)) : [],
      sonEk: devam,
    };
  });
}

/** Aynı kılavuzda tek hitap: gruplar ayrı çevrildiği için biri "Débrancher", öbürü "Débranchez" yazıyordu. */
const HITAP: Record<SayfaDili, string> = {
  tr: 'the polite imperative ("Fişi çekin", "Kapağı açmayın")',
  en: 'the direct imperative ("Unplug the machine", "Do not open the cover")',
  de: 'the Sie imperative ("Ziehen Sie den Netzstecker", "Öffnen Sie die Abdeckung nicht")',
  fr: 'the vous imperative ("Débranchez la machine", "N’ouvrez jamais le capot"), not the infinitive',
  it: 'the infinitive ("Scollegare la macchina", "Non aprire mai il coperchio")',
  es: 'the usted imperative ("Desenchufe la máquina", "No abra nunca la tapa")',
  ar: 'the formal imperative ("افصل الآلة", "لا تفتح الغطاء")',
};

export interface CeviriBilgisi {
  /** Makinenin adı ve modeli: aynı sözcük başka makinede başka şey demektir */
  urun?: string;
  terimler?: UrunTerimi[];
  /** Kılavuzun daha önce çevrilmiş bölümlerindeki parça adları: liste birkaç bölüme yayılabilir */
  adlar?: ParcaAdi[];
}

const system = (kaynakDili: Locale, dil: SayfaDili, { urun, terimler = [] }: CeviriBilgisi) =>
  [
    CIKIS_SYSTEM.replace("You translate the numbered lines of a service answer for the operator standing at the machine.", "You translate numbered sentences of a machine manual. The manufacturer approves the result and publishes it as the official manual in the target language."),
    urun ? `The manual is for this machine: ${urun}. Translate every machine and part name as it is used for this kind of machine.` : "",
    `Write every instruction in ${HITAP[dil]}. Keep words in capital letters in capital letters.`,
    "A line that starts with an item number keeps the number at its start.",
    "Headings stay short headings. Table rows and parts lists keep their separators (| ; :) and their order.",
    "Keep the level of signal words (danger, warning, caution); never raise, lower or drop them.",
    `Use exactly these terms:\n${terimMetni(kaynakDili, dil)}`,
    terimIstemi(terimler),
  ]
    .filter(Boolean)
    .join("\n");

/** Fransızca ve İtalyancada tek kesme işareti: "l'eau" ve "l’eau" aynı kılavuzda karışmasın. */
const kesme = (s: string, dil: SayfaDili) => (dil === "fr" || dil === "it" ? s.replace(/(?<=\p{L})'(?=\p{L})/gu, "’") : s);

/** Metinleri çevirir (sırayla aynı sayıda sonuç). LLM çağrısı düşerse hata fırlatır: yarım iş kaydedilmez. */
export async function metinleriCevir(provider: LlmProvider, metinler: string[], kaynakDili: Locale, dil: SayfaDili, bilgi: CeviriBilgisi = {}): Promise<CevrilenMetin[]> {
  const { urun, terimler = [], adlar = [] } = bilgi;
  const yapilar = metinler.map((m, i) => ayir(m, metinler[i - 1], kaynakDili, dil));
  const hazirla = (c: string) => belirsizGider(c, kaynakDili);
  const cevrilecek = [...new Set(yapilar.flat().flatMap((p) => p.cumleler).filter((c) => HARF.test(c)).map(hazirla))];

  const gruplar: string[][] = [];
  let boy = 0;
  for (const c of cevrilecek) {
    const son = gruplar.at(-1);
    if (!son || boy + c.length > GRUP_KARAKTER || son.length >= GRUP_CUMLE) {
      gruplar.push([c]);
      boy = c.length;
    } else {
      son.push(c);
      boy += c.length;
    }
  }

  const sozluk = new Map<string, string>();
  const kusurlar = new Map<string, SatirKusuru>();
  const secenek = {
    system: system(kaynakDili, dil, bilgi),
    denetimBaglami: [terimBaglami(terimler), urun ? `The manual is about this machine: ${urun}. If a translation names a different kind of machine or a different part than the source, "same" is false.` : ""].filter(Boolean).join("\n"),
    sureMs: CEVIRI_MS,
    denetimMs: DENETIM_MS,
    ekDenetim: (k: string, h: string) => kilavuzKusuru(k, h, kaynakDili, dil) ?? terimKusuru(k, h, terimler, kaynakDili, dil),
  };
  const kuyruk = [...gruplar];
  const isci = async () => {
    for (let g = kuyruk.shift(); g; g = kuyruk.shift()) {
      const r = await satirlariCevir(provider, g, kaynakDili, dil, secenek);
      for (const [k, v] of r.ceviri) sozluk.set(k, kesme(v, dil));
      for (const k of r.kusurlu) kusurlar.set(k.satir, { ...k, ceviri: kesme(k.ceviri, dil) });
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALEL, gruplar.length) }, isci));

  // Başka bir parçanın adını almış satırlar yeniden çevrilir; yine çakışırsa insana kalır. Terim listesindeki parça adını korur.
  const defter = adDefteri(kaynakDili, dil);
  const adKusuru = (k: string, h: string) => {
    const [kaynak, hedef] = [parcaAdi(k), parcaAdi(h)];
    return kaynak && hedef ? defter.kusur({ kaynak, hedef }) : null;
  };
  adlar.forEach((x) => defter.kusur(x));
  const listeli = (s: string) => gecenTerimler(s, terimler, kaynakDili).length > 0;
  const satirlar = [...new Set(metinler.flatMap(listeSatirlari).map(hazirla))].filter((s) => sozluk.has(s));
  const cakisan = [...satirlar.filter(listeli), ...satirlar.filter((s) => !listeli(s))].flatMap((s) => {
    const neden = adKusuru(s, sozluk.get(s)!);
    return neden ? [{ s, neden }] : [];
  });
  for (let i = 0; i < cakisan.length; i += GRUP_CUMLE) {
    const grup = cakisan.slice(i, i + GRUP_CUMLE);
    const r = await satirlariCevir(provider, grup.map((x) => x.s), kaynakDili, dil, {
      ...secenek,
      system: `${secenek.system}\nThese lines come from a parts list. Different parts must have different names, otherwise the customer orders the wrong part. Give each the technical name that tells it apart:\n${grup.map((x) => `${x.s.slice(0, 80)}: ${x.neden}`).join("\n")}`,
      ekDenetim: (k, h) => secenek.ekDenetim(k, h) ?? adKusuru(k, h),
    });
    for (const [k, v] of r.ceviri) sozluk.set(k, kesme(v, dil));
    for (const k of r.kusurlu) {
      sozluk.delete(k.satir);
      kusurlar.set(k.satir, { ...k, ceviri: kesme(k.ceviri, dil) });
    }
  }

  return yapilar.map((parcalar) => {
    const bulunan: CeviriKusuru[] = [];
    const metin = parcalar
      .map((p) => {
        const govde = p.cumleler.map((c) => {
          const anahtar = hazirla(c);
          if (!HARF.test(c)) return c;
          const iyi = sozluk.get(anahtar);
          if (iyi !== undefined) return iyi;
          const k = kusurlar.get(anahtar);
          bulunan.push({ kaynak: c, ceviri: k?.ceviri ?? "", neden: k?.neden ?? "not translated" });
          // Boş çeviride kaynak cümle yerinde kalır: metin eksilmesin, insan görsün.
          return k?.ceviri || c;
        });
        return `${p.onEk}${govde.join(" ")}${p.sonEk}`;
      })
      .join("\n");
    return { metin, kusurlar: bulunan };
  });
}
