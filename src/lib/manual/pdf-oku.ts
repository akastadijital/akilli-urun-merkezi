// Sahip: A. PDF baytlarından sayfa başına metin (unpdf: sunucusuz pdf.js; yerel ikili dosya/kanvas gerekmez).
// Yalnızca sunucuda çağrılır (Next sunucu eylemi ya da CLI). Taranmış PDF'te metin boş döner; karar isle.ts'de.
//
// Okuma sırası: pdf.js metni PDF'in içerik akışı sırasıyla verir; bazı kılavuzlarda bu sıra görünen sıra değildir (JUKI:
// başlık içeriğinden sonra, adımlar 6-5-4 diye ters; EMAX/3M: uyarı kutuları ve sütunlar karışık). Metin öğeleri konumlarıyla
// satırlara toplanır, sayfa boşluklarından yatay bantlara ve (iki yanda da düzyazı varsa) sütunlara bölünerek yukarıdan
// aşağıya, soldan sağa okunur (XY kesimi). Tablo hücreleri sütun sütun değil satır satır okunur. pdftotext'e göre ölçüm
// (sözcük ikili sırası, 6 test kılavuzu): akış sırası 0,83–0,98 → bu okuma 0,90–1,00 (2026-12-13).
//
// Satır hizalı tablo (arıza tablosu: sorun | olası nedenler | çözümler) uzun hücreli olduğu için düzyazı sanılıp sütun sütun
// okunuyordu: bütün sorun adları bir yerde, nedenleri ve çözümleri sayfanın başka yerinde kalıyordu (EMAX s.33-37, 3M s.27-28).
// Böyle bölge önce satır bantlarına bölünür; her satır kendi içinde soldan sağa okunur (tabloBolgesi, 2026-12-15). Tablodan
// ayrılan iki satırlık parça tek satır ayırıcıyla da tablo sayılır; yoksa sütun sütun okunurdu (JUKI hata kodu tablosu:
// "E072 E079" alt alta, açıklamaları ayrı).
//
// Başlık işareti: sayfanın gövde yazısından belirgin büyük (≥ 1,3 kat) kısa satırın başına BASLIK_ISARETI konur; isle.ts
// numarasız başlığı ("Forklift Safety", "Maintenance Schedule") buradan tanır. EMAX'ta gövdenin tamamı tek başlık altında
// kalıyordu ("CALIFORNIA PROPOSITION 65 (part 1…40)") çünkü başlıklar numarasız ve büyük harfli değildi.
import { getDocumentProxy } from "unpdf";
import { BASLIK_ISARETI } from "./isle";
import { EK_ISARETI, TANIMA_ANAHTARI } from "./metin-katmani";

export const PDF_SAYFA_SINIRI = 600; // bundan uzun kılavuz bu yolla işlenmez (bellek/süre); /kilavuz-isle kullanılır
export const PDF_ZAMAN_ASIMI_MS = 90_000;
const BUYUK_ORAN = 1.3;
const DOLGU = /^[\s.·…\d–\-•▪■◦●)(]+$/;
/** İçindekiler dolgusu (nokta dizisi) ya da yalın sayfa numarası; satır sonu tirelemesi ("vergewis-") değil. */
const LIDER = /^(?:[\s.·…]{3,}|\d{1,4})$/;
const SINYAL_SOZ = /^(?:WARNING|CAUTION|NOTICE|NOTE|DANGER|IMPORTANT|WARNUNG|VORSICHT|ACHTUNG|GEFAHR|HINWEIS|UYAR[Iı]|D[İI]KKAT|TEHL[İI]KE|NOT)[!:]?$/iu;

export type PdfOkuma = { tamam: true; sayfalar: string[]; taranmis: number[] } | { tamam: false; neden: string };

type Oge = { x: number; y: number; w: number; h: number; s: string };
type Kutu = { x0: number; x1: number; y0: number; y1: number; h: number; s: string };

/** Aynı taban çizgisindeki öğeler bir satır (yukarıdan aşağı, soldan sağa). */
function satirlar(ogeler: Oge[]): Oge[][] {
  const sirali = [...ogeler].sort((a, b) => b.y - a.y || a.x - b.x);
  const out: Oge[][] = [];
  for (const o of sirali) {
    const son = out[out.length - 1];
    if (son && Math.abs(son[0].y - o.y) <= 0.45 * Math.max(o.h, son[0].h)) son.push(o);
    else out.push([o]);
  }
  return out.map((l) => l.sort((a, b) => a.x - b.x));
}

function kutu(l: Oge[]): Kutu {
  let s = "";
  let sag = -Infinity;
  for (const o of l) {
    if (s && o.x - sag > 0.12 * o.h && !s.endsWith(" ") && !o.s.startsWith(" ")) s += " ";
    s += o.s;
    sag = o.x + o.w;
  }
  return {
    x0: Math.min(...l.map((o) => o.x)),
    x1: Math.max(...l.map((o) => o.x + o.w)),
    y0: Math.min(...l.map((o) => o.y)),
    y1: Math.max(...l.map((o) => o.y + o.h)),
    h: Math.max(...l.map((o) => o.h)),
    s: s.replace(/\s+/g, " ").trim(),
  };
}

function bosluklar(araliklar: [number, number][]): { bas: number; son: number }[] {
  const s = [...araliklar].sort((a, b) => a[0] - b[0]);
  const out: { bas: number; son: number }[] = [];
  let uc = s[0][1];
  for (const [a, b] of s.slice(1)) {
    if (a > uc) out.push({ bas: uc, son: a });
    uc = Math.max(uc, b);
  }
  return out;
}

type Aralik = { bas: number; son: number };
/**
 * Numaralı liste maddesi ya da parça çağrısı: numara ve ardından adı aynı blokta ("PC11 Stand Part 1", "26 Hex Wrench",
 * "3. …"). Yalnız koddan oluşan blok ("E070") liste maddesi değil, tablonun kod sütunudur (JUKI hata kodu tablosu).
 */
const NUMARA = /^(?:[A-Z]{1,3} ?\d{1,3}[a-z]?|\d{1,3}[.)]?)\s+\S/;

/**
 * Satır hizalı tablo mu: sütunlara bölünen bölgede en az blok taşıyan sütunun (sorun adları) bloklarının çoğunun üstü öbür
 * her sütunda bir bloğun üstüyle aynı çizgide ve satırları ayıran, her sütunu kesen en az iki yatay boşluk var (tablo
 * bölgesinden ayrılmış parçada bir). Öyleyse bölge sütun sütun değil satır satır okunur (sorun → nedenleri → çözümleri).
 * Yanlış tablo sanılmasın diye:
 * - İki sütunda biri öbürünün en çok yarısı genişlikte olmalı (yan başlık, kısa soru sütunu). Eşit genişlikte iki sütunlu düzyazı
 *   aynı satır ızgarasına oturduğu için paragraf başları rastlantıyla hizalanır (3M teknik özellikler sayfası).
 * - Etiket sütunu numaralı madde ise tablo değil, sütunlara dökülmüş listedir (RIDGID parça listesi "PC1 … PC13"): sütun sütun.
 */
function tabloBolgesi(kutular: Kutu[], xb: Aralik[], yb: Aralik[], hm: number, enAzAyirici: number): boolean {
  const sinir = [...xb].sort((a, b) => a.bas - b.bas);
  const sutunlar: Kutu[][] = [...sinir.map(() => []), []];
  for (const k of kutular) {
    let i = 0;
    while (i < sinir.length && k.x0 >= sinir[i].son - 0.01) i++;
    sutunlar[i].push(k);
  }
  if (sutunlar.length < 2 || sutunlar.some((s) => s.length < 2)) return false;
  const gen = (l: Kutu[]) => Math.max(...l.map((k) => k.x1)) - Math.min(...l.map((k) => k.x0));
  if (sutunlar.length === 2) {
    const [a, b] = sutunlar.map(gen);
    if (Math.min(a, b) > 0.5 * Math.max(a, b)) return false;
  }
  const etiket = sutunlar.reduce((m, s) => (s.length < m.length ? s : m));
  if (etiket.filter((k) => NUMARA.test(k.s)).length >= 0.6 * etiket.length) return false;
  const digerleri = sutunlar.filter((s) => s !== etiket);
  const hizali = etiket.filter((k) => digerleri.every((s) => s.some((q) => Math.abs(q.y1 - k.y1) <= 0.35 * hm))).length;
  if (hizali < 0.75 * etiket.length) return false;
  // Satır ayırıcı: her sütunu kesen yatay boşluk (boyu önemsiz: sıkışık tabloda satır arası 1-2 pt; JUKI hata kodu tablosu).
  const kesen = yb.filter((g) =>
    sutunlar.every((l) => l.some((k) => k.y0 >= g.son - 0.01) && l.some((k) => k.y1 <= g.bas + 0.01)),
  );
  return kesen.length >= enAzAyirici;
}

/** XY kesimi: en geniş boşluktan böl (sütun ya da bant), parçaları sırayla oku. ustTablo: bölge bir tablodan ayrılmış bant. */
function kes(kutular: Kutu[], hm: number, ustTablo = false): Kutu[] {
  if (kutular.length <= 1) return kutular;
  const yb = bosluklar(kutular.map((k) => [k.y0, k.y1]));
  const xb = bosluklar(kutular.map((k) => [k.x0, k.x1])).filter((g) => g.son - g.bas >= 1.2 * hm);
  const enYatay = yb.reduce((m, g) => Math.max(m, g.son - g.bas), 0);
  const enDikey = xb.reduce((m, g) => Math.max(m, g.son - g.bas), 0);
  // Sütun kesimi yalnızca en az bir yanda düzyazı varsa: tablo hücreleri (kısa) sütun sütun değil satır satır okunur.
  const duzyazi = (l: Kutu[]) => l.length >= 2 && l.reduce((t, k) => t + k.s.length, 0) / l.length >= 14;
  let tablo = false;
  if (xb.length && enDikey >= enYatay) {
    const g = xb.find((x) => x.son - x.bas === enDikey)!;
    const sol = kutular.filter((k) => k.x1 <= g.bas + 0.01);
    const sag = kutular.filter((k) => k.x0 >= g.son - 0.01);
    // Satır hizalı tablo: önce yatay bant (satır), sonra satır içinde sütunlar.
    tablo = yb.length > 0 && tabloBolgesi(kutular, xb, yb, hm, ustTablo ? 1 : 2);
    const iki = duzyazi(sol) && duzyazi(sag) && !tablo;
    // Bir yanı şekil etiketi olan bölgede (JUKI: şekil solda, metni sağda; bölümler alt alta) önce yatay bant aranır.
    // Şekil etiketi yanı: kutuların çoğu 1-3 karakterlik çağrı harfi/numarası ("A", "B 1"), arada bir başlık olabilir.
    const etiket = (l: Kutu[]) => l.length > 0 && l.filter((k) => k.s.length <= 3).length >= 0.6 * l.length;
    const sekilYani = (duzyazi(sol) && etiket(sag)) || (duzyazi(sag) && etiket(sol));
    const yatayVar = (sekilYani && enYatay >= 0.8 * hm) || tablo;
    // Tablonun tek satırlık bandı hücre hücre soldan sağa okunur (üst çizgideki ondalık kayma sırayı bozmasın: 3M arıza
    // tablosunda çözüm "Replace belt" sorunun adından önce okunuyordu).
    const tabloSatiri = ustTablo && !yb.length;
    if (iki || tabloSatiri || ((duzyazi(sol) || duzyazi(sag)) && !yatayVar))
      return [...kes(sol, hm, tabloSatiri), ...kes(sag, hm, tabloSatiri)];
  }
  if (yb.length) {
    const g = yb.find((x) => x.son - x.bas === enYatay)!;
    const ust = kutular.filter((k) => k.y0 >= g.son - 0.01);
    const alt = kutular.filter((k) => k.y1 <= g.bas + 0.01);
    return [...kes(ust, hm, tablo), ...kes(alt, hm, tablo)];
  }
  return [...kutular].sort((a, b) => b.y1 - a.y1 || a.x0 - b.x0);
}

const ortusme = (a: Oge, b: Oge) => {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (x <= 0 || y <= 0) return 0;
  return (x * y) / Math.max(1e-6, Math.min(a.w * a.h, b.w * b.h));
};

/**
 * Üst üste basılmış metin katmanları (Avantco s.5: aynı talimatın numaralı ve madde işaretli iki sürümü aynı yerde).
 * Konuma göre birleştirilirse satırlar harf harf karışır. Akışta öncekilerle büyük ölçüde örtüşen öğelerin başladığı yerden
 * akış ayrı katmana bölünür; her katman ayrı okunur. Aynı yere aynı metin iki kez basılmışsa (gölge/kalın efekti) biri atılır.
 */
export function katmanlar(ogeler: Oge[]): Oge[][] {
  const tek: Oge[] = [];
  for (const o of ogeler) {
    if (tek.some((q) => q.s === o.s && Math.abs(q.x - o.x) < 1 && Math.abs(q.y - o.y) < 1)) continue;
    tek.push(o);
  }
  // Yalnızca harf içeren öğeler sayılır: içindekilerde sayfa numarası nokta dizisinin üstüne düşer, katman değildir.
  const harfli = (o: Oge) => o.w > 0 && /\p{L}{2}/u.test(o.s);
  const ortusur = (o: Oge, onceki: Oge[]) => harfli(o) && onceki.some((q) => harfli(q) && ortusme(o, q) > 0.5);
  for (let i = 1; i < tek.length; i++) {
    if (!ortusur(tek[i], tek.slice(0, i))) continue;
    const kalan = tek.slice(i);
    const sayi = kalan.filter((o) => ortusur(o, tek.slice(0, i))).length;
    if (kalan.length >= 5 && sayi >= 0.3 * kalan.length) return [tek.slice(0, i), ...katmanlar(kalan)];
  }
  return [tek];
}

/** Bir sayfanın öğelerinden okuma sıralı metin; büyük yazılı kısa satır BASLIK_ISARETI ile başlar. */
export function sayfaMetni(ogeler: Oge[]): string {
  const dolu = ogeler.filter((o) => o.s.trim());
  const k = katmanlar(dolu);
  return k.length > 1 ? k.map(katmanMetni).filter(Boolean).join("\n") : katmanMetni(dolu);
}

/**
 * Akış blokları: içerik akışında ardışık gelen ve aynı satırda sağa doğru ya da hemen alt satırda süren öğeler bir bloktur
 * (paragraf, tablo hücresi, şekil etiketi). Blok içinde akış sırası doğrudur; bozuk olan blokların sırasıdır (JUKI).
 */
function bloklar(ogeler: Oge[]): Oge[][] {
  const out: Oge[][] = [];
  let cur: Oge[] = [];
  let x0 = 0;
  let x1 = 0;
  for (const o of ogeler) {
    const L = cur[cur.length - 1];
    let devam = false;
    if (L) {
      const h = Math.max(o.h, L.h);
      const ayniSatir = Math.abs(o.y - L.y) <= 0.45 * h && o.x >= L.x + L.w - 0.5 * h && o.x - (L.x + L.w) <= 1.8 * h;
      // Nokta dizisi / yalın sayfa no (içindekiler dolgusu) alt satıra blok olarak bağlanmaz.
      const altSatir =
        !LIDER.test(L.s) &&
        L.y - o.y >= 0.5 * Math.min(o.h, L.h) &&
        L.y - o.y <= 2.2 * h &&
        o.x < x1 + 0.5 * h &&
        o.x + o.w > x0 - 0.5 * h &&
        // Dar tablo hücresinin altında çok solundan başlayan, çok daha geniş satır yeni bloktur (RIDGID s.9: "12 AWG" hücresinin
        // altındaki "** Used on 12 gauge - 20 amp circuit" notu hücreye bağlanınca "50'" satırı tablodan kopuyordu).
        !(o.x < x0 - 4 * h && o.w > 2 * (x1 - x0)) &&
        Math.abs(o.h - L.h) <= 0.12 * h; // başka boyuttaki satır (başlığın altındaki alt başlık) yeni bloktur
      devam = ayniSatir || altSatir;
    }
    if (devam) {
      cur.push(o);
      x0 = Math.min(x0, o.x);
      x1 = Math.max(x1, o.x + o.w);
    } else {
      if (cur.length) out.push(cur);
      cur = [o];
      x0 = o.x;
      x1 = o.x + o.w;
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

/**
 * Tek satırlık bloklar aynı taban çizgisinde yan yanaysa birleşir: içindekiler satırı ("4.4. Unpacking … ...... 14" akışta
 * başlık, nokta dizisi ve sayfa no ayrı gelir), tek satırlık tablo hücreleri ("Supply voltage | Single phase 100 to 120V").
 */
function satirBirlestir(bl: Oge[][]): Oge[][] {
  const tekSatir = (b: Oge[]) => b.every((o) => Math.abs(o.y - b[0].y) <= 0.35 * o.h);
  const sinir = (b: Oge[]) => ({ x0: Math.min(...b.map((o) => o.x)), x1: Math.max(...b.map((o) => o.x + o.w)), y: b[0].y, h: Math.max(...b.map((o) => o.h)) });
  const out = bl.map((b) => [...b]);
  // Solda tek başına duran numara/madde imi ("3", "•") sağındaki çok satırlı bloğun ilk satırına aittir
  // (3M: "3  E-Stop Switch" + açıklama paragrafı; akışta numara ayrı gelir).
  for (let i = out.length - 1; i >= 0; i--) {
    const a = out[i];
    if (!tekSatir(a) || !DOLGU.test(a.map((o) => o.s).join(""))) continue;
    const sa = sinir(a);
    const j = out.findIndex((b, k) => {
      if (k === i || tekSatir(b)) return false;
      const ust = Math.max(...b.map((o) => o.y));
      const ilk = b.filter((o) => Math.abs(o.y - ust) <= 0.35 * o.h);
      const x0 = Math.min(...ilk.map((o) => o.x));
      const h = Math.max(sa.h, ...ilk.map((o) => o.h));
      return Math.abs(ust - sa.y) <= 0.35 * h && x0 >= sa.x1 - 0.5 * h && x0 - sa.x1 <= 6 * h;
    });
    if (j < 0) continue;
    out[j] = [...a, ...out[j]];
    out.splice(i, 1);
  }
  let degisti = true;
  while (degisti) {
    degisti = false;
    for (let i = 0; i < out.length && !degisti; i++) {
      if (!tekSatir(out[i])) continue;
      const a = sinir(out[i]);
      for (let j = 0; j < out.length; j++) {
        if (i === j || !tekSatir(out[j])) continue;
        const b = sinir(out[j]);
        const h = Math.max(a.h, b.h);
        // Nokta dizisi ya da yalın sayı (içindekiler, tablo) uzaktan ve biraz farklı boyda da bağlanır; iki metin yalnızca
        // aynı boyda ve bitişikse.
        const dolgu = (q: Oge[]) => DOLGU.test(q.map((o) => o.s).join(""));
        const dolguVar = dolgu(out[i]) || dolgu(out[j]);
        if (Math.abs(a.y - b.y) > 0.35 * h || Math.abs(a.h - b.h) > (dolguVar ? 0.3 : 0.12) * h) continue;
        const bosluk = b.x0 >= a.x0 ? b.x0 - a.x1 : a.x0 - b.x1;
        const sinirB = dolguVar ? 6 * h : 1.5 * h;
        if (bosluk < -0.5 * h || bosluk > sinirB) continue;
        out[i] = [...out[i], ...out[j]].sort((p, q) => p.x - q.x);
        out.splice(j, 1);
        degisti = true;
        break;
      }
    }
  }
  return out;
}

type Blok = Kutu & { satirlar: string[]; buyuk: boolean };

function katmanMetni(ogeler: Oge[]): string {
  if (!ogeler.length) return "";
  const hs = ogeler.map((o) => o.h).sort((a, b) => a - b);
  const hm = hs[Math.floor(hs.length / 2)];
  const kutular: Blok[] = satirBirlestir(bloklar(ogeler)).map((bl) => {
    const satirMetni = satirlar(bl).map((l) => kutu(l).s).filter(Boolean);
    const k = kutu(bl);
    const s = satirMetni.join(" ");
    const buyuk = k.h >= BUYUK_ORAN * hm && s.length <= 90 && (s.match(/\p{L}/gu)?.length ?? 0) >= 3 && !SINYAL_SOZ.test(s.trim());
    return { ...k, s, satirlar: satirMetni, buyuk };
  });
  // Sayfada çok sayıda büyük yazılı blok varsa (büyük punto tablo: EMAX bakım çizelgesi) yalnızca en büyük boydakiler başlıktır.
  const buyukler = kutular.filter((k) => k.buyuk);
  if (buyukler.length > 6) {
    const enBuyuk = Math.max(...buyukler.map((k) => k.h));
    for (const k of buyukler) if (k.h < enBuyuk - 0.5) k.buyuk = false;
    if (kutular.filter((k) => k.buyuk).length > 6) for (const k of kutular) k.buyuk = false;
  }
  const sirali = kes(kutular, hm) as Blok[];
  return sirali.map((k) => (k.buyuk ? BASLIK_ISARETI + k.satirlar.join(" ") : k.satirlar.join("\n"))).join("\n");
}

/** Döndürülmüş sayfada (/Rotate; tarayıcılar yan sayfayı böyle kaydeder) konum, sayfanın göründüğü yöne çevrilir. */
const gorunen = (x: number, y: number, aci: number): [number, number] =>
  aci === 90 ? [y, -x] : aci === 180 ? [-x, -y] : aci === 270 ? [-y, x] : [x, y];

export async function pdfSayfalari(bayt: Uint8Array): Promise<PdfOkuma> {
  // %PDF- imzası: uzantı/MIME'e güvenilmez, içerik denetlenir.
  const imza = new TextDecoder("latin1").decode(bayt.subarray(0, 1024));
  if (!imza.includes("%PDF-")) return { tamam: false, neden: "Dosya geçerli bir PDF değil." };
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bayt));
    if (pdf.numPages > PDF_SAYFA_SINIRI) {
      return {
        tamam: false,
        neden: `PDF ${pdf.numPages} sayfa; bu yol en çok ${PDF_SAYFA_SINIRI} sayfayı işler. /kilavuz-isle kullanın.`,
      };
    }
    const belge = pdf;
    const bilgi = (await belge.getMetadata().catch(() => null))?.info as { Custom?: Map<string, unknown> } | undefined;
    const taranmis = String(bilgi?.Custom?.get?.(TANIMA_ANAHTARI) ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const okuma = (async () => {
      const sayfalar: string[] = [];
      for (let n = 1; n <= belge.numPages; n++) {
        const sayfa = await belge.getPage(n);
        const tc = await sayfa.getTextContent();
        const ogeler: Oge[] = [];
        const ekler: string[] = [];
        for (const it of tc.items as { str?: string; transform?: number[]; width?: number }[]) {
          if (!it.str || !it.transform) continue;
          if (it.str.startsWith(EK_ISARETI)) {
            ekler.push(it.str.slice(1).trim());
            continue;
          }
          const [, , c, d, px, py] = it.transform;
          const [x, y] = gorunen(px, py, sayfa.rotate);
          ogeler.push({ x, y, w: it.width ?? 0, h: Math.hypot(c, d) || 1, s: it.str });
        }
        sayfalar.push([sayfaMetni(ogeler), ...ekler].filter(Boolean).join("\n"));
      }
      return sayfalar;
    })();
    let zamanlayici: ReturnType<typeof setTimeout> | undefined;
    const sure = new Promise<never>((_, red) => {
      zamanlayici = setTimeout(() => red(new Error("zaman aşımı")), PDF_ZAMAN_ASIMI_MS);
    });
    try {
      return { tamam: true, sayfalar: await Promise.race([okuma, sure]), taranmis };
    } finally {
      clearTimeout(zamanlayici);
    }
  } catch (e) {
    const sifreli = e instanceof Error && /password/i.test(`${e.name} ${e.message}`);
    return {
      tamam: false,
      neden: sifreli
        ? "PDF parolalı; parolasız bir kopya yükleyin."
        : "PDF okunamadı (bozuk ya da desteklenmeyen dosya).",
    };
  } finally {
    await pdf?.loadingTask.destroy().catch(() => undefined);
  }
}
