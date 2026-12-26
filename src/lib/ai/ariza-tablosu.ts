// Sahip: A. Düz alıntıda uzun arıza tablosunun yalnızca ilgili belirtiye ait satırları (saf fonksiyon).
// Canlı deneme v0.1.97 (JUKI s.57): LLM doğru satırları seçti ama cevabı dayanak denetiminden geçmeyince 11 satırlık tablonun
// tamamı alıntılandı; sorulan belirti yalnızca 3 satırdı. Satır seçimi tahmin değildir: LLM'in kılavuzdan kopyaladığı alıntının
// bulunduğu satırın belirtisi, o belirtinin bütün satırlarıyla. Bir alıntı bile yerine oturmazsa tablo eskisi gibi gösterilir.
import { uyariCumleleri } from "./kilavuz-uyarisi";
import { normalize, stem, tokenize } from "./text";

/** Daraltmaya değer en az satır. */
const EN_AZ_SATIR = 3;
/** İlk satırın önündeki başlık/giriş ("4. Error codes In case of the following, check again …") en çok bu kadar karakter. */
const EN_COK_GIRIS = 300;
// normalize edilmiş metinde aranır (ı → i, ö → o).
const BELIRTI = /(?:^|\s)(?:phenomenon|problem|symptom|fault|trouble|storung|fehler|ariza|belirti|sorun)\s*:/;
const NEDEN = /(?:^|[\s|])(?:possible cause|cause|mogliche ursache|ursache|olasi neden|neden|sebep)\s*\d*\s*:/;

const duz = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

const DEVAM_EKI = /\s*\((?:continued|cont'?d\.?|fortsetzung|fortgesetzt|devam\w*)\)\s*/giu;

interface Satir {
  belirti: string;
  /** Belirtinin kılavuzdaki yazılışı. */
  belirtiHam: string;
  /** Satır ve ona ait devam satırları. */
  satirlar: string[];
}

function ayir(metin: string): { giris: string[]; tablo: Satir[] } | null {
  const giris: string[] = [];
  const tablo: Satir[] = [];
  for (const ham of metin.split("\n")) {
    if (!ham.trim()) continue;
    // Karakter karakter: uzunluk korunur (alinti-pencere.ts gibi).
    const n = [...ham].map((c) => (normalize(c)[0] ?? " ").repeat(c.length)).join("");
    const b = BELIRTI.exec(n);
    const kalan = b ? n.slice(b.index + b[0].length) : "";
    const neden = b ? NEDEN.exec(kalan) : null;
    // Nedeni olmayan belirti satırı ("Problem: X | Solution: Y"): önceki satıra yapıştırılmaz, tablo biçimi tanınmıyor.
    if (b && !neden && tablo.length > 0) return null;
    if (!b || !neden) {
      if (tablo.length === 0) giris.push(ham);
      else tablo[tablo.length - 1].satirlar.push(ham);
      continue;
    }
    const on = ham.slice(0, b.index).trim();
    // Tek satırda iki belirti ya da ortada kalan metin: satır sınırı güvenilir değil.
    if (BELIRTI.test(kalan) || (on && tablo.length > 0)) return null;
    if (on) giris.push(on);
    tablo.push({ belirti: duz(kalan.slice(0, neden.index).replace(/\((?:continued|cont'?d\.?|fortsetzung|fortgesetzt|devam\w*)\)/g, " ")), belirtiHam: ham.slice(b.index + b[0].length, b.index + b[0].length + neden.index).replace(DEVAM_EKI, " ").replace(/[\s|]+/g, " ").trim(), satirlar: [ham.slice(b.index).trim()] });
  }
  return giris.join("\n").length > EN_COK_GIRIS ? null : { giris, tablo };
}

/** Parçadaki tablo satırlarının belirtileri ve satırları (komşu parçada süren tablo için). */
const satirAnahtarlari = (metin: string) => (ayir(metin)?.tablo ?? []).map((s) => ({ belirti: s.belirti, satir: duz(s.satirlar[0]) }));

const uyariSatiri = (x: string) => uyariCumleleri(x).length > 0;

/** Her belirtide geçebilen, belirtiyi ayırt etmeyen sözcükler. */
const AYIRT_ETMEZ = new Set("not will wont does doesnt dont even when fail fails nicht kein keine wenn wird".split(" "));

/** Soruyla belirtinin paylaştığı ayırt edici kök sayısı. */
function ortusme(belirti: string, soruKok: Set<string>): number {
  return new Set(tokenize(belirti).filter((t) => !AYIRT_ETMEZ.has(t)).map(stem).filter((k) => soruKok.has(k))).size;
}

/**
 * Tablonun, `alintilar`ın (LLM'in kılavuzdan kopyaladığı metinler) bulunduğu belirtilere ait bütün satırları; güvenle
 * daraltılamıyorsa null (tablo tam gösterilir). Giriş metni ve düşen satırların altındaki uyarı satırları ("⚠ …", "TURN OFF
 * POWER before …") kalır, başa alınır. Güvenlik denetçisi 2026-12-26:
 * - soruya seçilen kadar ya da daha yakın başka belirti varsa daraltılmaz (LLM komşu satırı seçmiş olabilir, Ö4);
 * - uyarı satırının alıntısı belirti seçtirmez (Ö5);
 * - belirti komşu parçada sürüyorsa daraltılmaz, kullanıcı nedenlerin hepsini gördüğünü sanmasın (Ö3).
 */
export function arizaSatirlari(metin: string, alintilar: string[], soru: string, digerParcalar: string[] = []): string | null {
  const ayrik = ayir(metin);
  if (!ayrik || ayrik.tablo.length < EN_AZ_SATIR) return null;
  const { giris, tablo } = ayrik;
  // Uyarı etiketi kendi satırında, maddeleri altındaysa satır satır süzmek uyarıyı bölerdi.
  const sayi = (x: string) => uyariCumleleri(x).length;
  if (tablo.some(({ satirlar: [, ...devam] }) => sayi(devam.join("\n")) > devam.reduce((n, x) => n + sayi(x), 0))) return null;
  const uyarilar = tablo.flatMap((s) => s.satirlar.slice(1).filter(uyariSatiri));
  const uyariDuz = [...giris, ...uyarilar].map(duz);
  const satirDuz = tablo.map((s) => ({ belirti: s.belirti, metin: duz(s.satirlar.filter((x, i) => i === 0 || !uyariSatiri(x)).join(" ")) }));
  const secili = new Set<string>();
  const belirsiz: Set<string>[] = [];
  for (const a of alintilar.map(duz).filter((x) => x.trim() !== "")) {
    const uyan = new Set(satirDuz.filter((s) => s.metin.includes(a)).map((s) => s.belirti));
    if (uyan.size === 1) secili.add([...uyan][0]);
    else if (uyan.size > 1) belirsiz.push(uyan);
    else if (!uyariDuz.some((u) => u.includes(a))) return null;
  }
  // Birden çok belirtide geçen alıntı ("Connect the cord properly."): seçili bir belirtideyse o, değilse hepsi.
  const kesin = new Set(secili);
  for (const uyan of belirsiz) if (![...uyan].some((b) => kesin.has(b))) for (const b of uyan) secili.add(b);
  if (secili.size === 0 || tablo.every((s) => secili.has(s.belirti))) return null;
  const soruKok = new Set(tokenize(soru).map(stem));
  const enCok = (sec: boolean) => Math.max(0, ...tablo.filter((s) => secili.has(s.belirti) === sec).map((s) => ortusme(s.belirti, soruKok)));
  if (enCok(true) <= enCok(false)) return null;
  const burada = new Set(tablo.map((s) => duz(s.satirlar[0])));
  if (digerParcalar.some((d) => satirAnahtarlari(d).some((s) => secili.has(s.belirti) && !burada.has(s.satir)))) return null;
  const dusenUyari = tablo.filter((s) => !secili.has(s.belirti)).flatMap((s) => s.satirlar.slice(1).filter(uyariSatiri));
  return [...giris, ...new Set(dusenUyari), ...tablo.filter((s) => secili.has(s.belirti)).flatMap((s) => s.satirlar)].join("\n");
}

/** Alıntı metinde (noktalama ve büyük/küçük harf farkı dışında) aynen geçiyor mu. */
export const aynenGeciyor = (metin: string, alinti: string) => duz(metin).includes(duz(alinti));

/** Parçada arıza tablosu satırı var mı (tablonun sayfa aralığı için). */
export const arizaTablosuVar = (metin: string) => satirAnahtarlari(metin).length > 0;

const COZUM = /(?:^|[\s|])(?:corrective measure|corrective action|correction|resolution|solution|remedy|abhilfe|behebung|losung|cozum)\s*\d*\s*:/;
/** Kılavuz satırı cevaba bundan uzunsa konmaz. */
const EN_COK_SATIR = 600;

/**
 * Alıntının içinde geçtiği TEK arıza tablosu satırı, kılavuzun kendi sözleriyle: "Low oil level: Add oil". Altındaki devam ve
 * uyarı satırları da gelir. `ham`: satırın kılavuzdaki metni. Satır belirsizse, çözümü yoksa ya da sınırı güvenilir değilse null.
 * Kullanım: dayanak denetimi doğru maddeyi atınca liste eksik kalmasın (dayanak.ts; canlı v0.1.98, EMAX "air pressure is low").
 */
export function arizaSatiri(metin: string, alinti: string): { metin: string; ham: string; belirti: string } | null {
  const tablo = ayir(metin)?.tablo ?? [];
  const a = duz(alinti);
  if (tablo.length < EN_AZ_SATIR || !a.trim()) return null;
  const uyan = tablo.filter((s) => duz(s.satirlar.join(" ")).includes(a));
  if (uyan.length !== 1) return null;
  const [satir] = uyan;
  const ham = satir.satirlar.join("\n");
  // Yalnız belirtiyi ya da satırın altındaki uyarıyı alıntılayan madde bu satırın neden/çözümünü anlatmıyordur.
  if (satir.belirti.includes(a) || satir.satirlar.slice(1).some((x) => uyariSatiri(x) && duz(x).includes(a))) return null;
  // Tablonun son satırına sayfa altlığı ya da sonraki bölüm yapışmış olabilir: alıntı satırın sonuna kadar gitmeli.
  if (satir === tablo[tablo.length - 1] && !duz(ham).endsWith(a)) return null;
  const yazi = satirYazisi(ham);
  return yazi ? { metin: yazi.metin, ham, belirti: satir.belirti } : null;
}

/** Satırın "neden: çözüm" yazılışı ve hücreleri; hücreler ayrılamıyorsa ya da satır çok uzunsa null. */
function satirYazisi(ham: string): { metin: string; neden: string; cozum: string } | null {
  const n = [...ham].map((c) => (normalize(c)[0] ?? " ").repeat(c.length)).join("");
  const neden = NEDEN.exec(n);
  const cozum = COZUM.exec(n);
  if (!neden || !cozum || cozum.index <= neden.index) return null;
  const nedenBas = neden.index + neden[0].length;
  const temiz = (t: string) => t.replace(DEVAM_EKI, " ").replace(/\s+/g, " ").trim();
  const nedenMetni = temiz(ham.slice(nedenBas, cozum.index)).replace(/[\s|.;:]+$/, "");
  const cozumMetni = temiz(ham.slice(cozum.index + cozum[0].length));
  const yazi = `${nedenMetni}: ${cozumMetni}`;
  if (!nedenMetni || !cozumMetni || yazi.length > EN_COK_SATIR) return null;
  return { metin: /[.!?]$/.test(yazi) ? yazi : `${yazi}.`, neden: nedenMetni, cozum: cozumMetni };
}

export interface BelirtiSatiri {
  /** Satırın kılavuzdaki metni (devam ve uyarı satırlarıyla). */
  ham: string;
  /** Satır ayırt edici mi: aynı satır komşu parçada yinelenebilir. */
  anahtar: string;
  /** Cevaba yazılabilecek hâli; hücreleri ayrılamıyorsa ya da sonu güvenilmezse yok. */
  yazi?: { metin: string; neden: string; cozum: string };
}

/**
 * Belirtinin parçadaki bütün satırları, tablo sırasıyla. Tablonun son satırına sayfa altlığı ya da sonraki bölümün başlığı
 * yapışmış olabilir ("Clean or replace valve 800r3 Case Sealer …"): cümle sonu taşımayan son satırın `yazi`sı yoktur.
 */
export function belirtiSatirlari(metin: string, belirti: string): BelirtiSatiri[] {
  const tablo = ayir(metin)?.tablo ?? [];
  if (tablo.length < EN_AZ_SATIR) return [];
  return tablo.flatMap((s, i) => {
    if (s.belirti !== belirti) return [];
    const ham = s.satirlar.join("\n");
    const yazi = satirYazisi(ham);
    const guvenli = i < tablo.length - 1 || /[.!?)]\s*$/.test(ham);
    return [{ ham, anahtar: yazi ? duz(`${yazi.neden} ${yazi.cozum}`) : duz(ham), ...(yazi && guvenli ? { yazi } : {}) }];
  });
}

/** Alıntı satırda (altındaki uyarı satırları hariç) geçiyor mu. */
export const satirdaGeciyor = (ham: string, alinti: string) => {
  const a = duz(alinti);
  return !!a.trim() && duz(ham.split("\n").filter((x, i) => i === 0 || !uyariSatiri(x)).join(" ")).includes(a);
};

/** Alıntının geçtiği satırların tek belirtisi; birden çok belirtide geçiyorsa ya da hiç geçmiyorsa null. */
export function alintiBelirtisi(metin: string, alinti: string): string | null {
  const a = duz(alinti);
  if (!a.trim()) return null;
  const b = new Set((ayir(metin)?.tablo ?? []).filter((s) => duz(s.satirlar.join(" ")).includes(a)).map((s) => s.belirti));
  return b.size === 1 ? [...b][0] : null;
}

/** Alıntı arıza tablosunun bir satırında mı (satırın altındaki uyarı satırları hariç). */
export function tabloSatirinda(metin: string, alinti: string): boolean {
  const a = duz(alinti);
  return !!a.trim() && (ayir(metin)?.tablo ?? []).some((s) => duz(s.satirlar.filter((x, i) => i === 0 || !uyariSatiri(x)).join(" ")).includes(a));
}

/** Belirtinin kılavuzdaki yazılışı ("Air pressure is too low"). */
export const belirtiYazilisi = (metin: string, belirti: string): string | null =>
  ayir(metin)?.tablo.find((s) => s.belirti === belirti)?.belirtiHam || null;

/** Bu parçalarda soruya `belirti`den daha yakın başka bir belirti var mı ("too high" anlatılmış, "low" sorulmuş). */
export function dahaYakinBelirtiVar(metinler: string[], belirti: string, soru: string): boolean {
  const soruKok = new Set(tokenize(soru).map(stem));
  const puan = ortusme(belirti, soruKok);
  return metinler.some((m) => (ayir(m)?.tablo ?? []).some((s) => s.belirti !== belirti && ortusme(s.belirti, soruKok) > puan));
}

/** Belirti soruya tablodaki bütün öbür belirtilerden daha yakın mı. */
export function soruBelirtisi(metin: string, belirti: string, soru: string): boolean {
  const soruKok = new Set(tokenize(soru).map(stem));
  const puan = ortusme(belirti, soruKok);
  return puan > 0 && (ayir(metin)?.tablo ?? []).every((s) => s.belirti === belirti || ortusme(s.belirti, soruKok) < puan);
}
