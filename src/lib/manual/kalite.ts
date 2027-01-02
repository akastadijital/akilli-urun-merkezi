// Sahip: A. Kılavuz kalite değerlendirmesi: onaydan ÖNCE üreticiye verilecek liste ve 0-100 puan.
// Saf fonksiyon (dosya/ağ yok). Doğrulayıcının (`denetle`) durdurmadığı ama insanın görmesi gereken sinyaller:
// sayfa atlaması, hata kodu eksikliği, riskin tutarlılığı, çok kısa/uzun bölüm, çözüm adımı. Hukuki/teknik onay değildir.
import { butunUyarilar, YASAK } from "@/lib/ai/emniyet-cumlesi";
import { cumleler, uyariCumleleri } from "@/lib/ai/kilavuz-uyarisi";
import { detectRisk } from "@/lib/ai/risk";
import { normalize, trHarf } from "@/lib/ai/text";
import { karisikTabloBolgeleri } from "./tablo";
import { turkceHarfKusuru } from "./turkce-onar";

/** Kalite için gereken en az alan: Paket ve veritabanından okunan taslak ikisi de bunu verebilir. */
export interface KaliteGirdisi {
  /** Kılavuz dili; verilmezse Türkçe harf denetimi yalnız bozuk kodlamaya bakar. */
  dil?: string;
  parcalar: {
    baslik: string;
    sayfaBaslangic: number;
    sayfaBitis: number;
    metin: string;
    parcaEtiketi?: string | null;
    risk: boolean;
    riskGozdenGecirildi?: boolean | "yapay-zeka";
  }[];
  hataKodlari: { kod: string; anlam: string; cozumAdimlari?: string | null; sayfa: number }[];
}

export type KaliteOnemi = "kritik" | "dikkat" | "bilgi";

export interface KaliteBulgusu {
  kod: string;
  onem: KaliteOnemi;
  mesaj: string;
  /** Sayfa ya da bölüm; yoksa null */
  yer: string | null;
}

export interface KaliteSonucu {
  /** 0-100. Kritik bulgu başına -15, dikkat -4 (kodla tavanlı), bilgi 0. */
  puan: number;
  derece: "iyi" | "gozden-gecir" | "zayif";
  bulgular: KaliteBulgusu[];
  ozet: { bolum: number; sayfaAraligi: [number, number]; riskli: number; hataKodu: number; kapsananSayfa: number; toplamSayfa: number };
}

export const KISA_BOLUM = 40;
export const UZUN_BOLUM = 6000;
/** Bu kadar ardışık sayfa hiçbir bölümde yoksa "atlama" sayılır. */
export const SAYFA_BOSLUGU = 1;
const KOD_BENZERI = /\b(?:E|F|ERR|ERROR|HATA|FEHLER|CODE|KOD)[-\s]?\d{1,4}\b/gi;
/** İşleyenin bıraktığı işaret: büyük harfli ve ayraçlı ("[EKSİK]", "EKSİK:", "EKSİK/ÜRETİCİYE SOR"); "Faz eksik" düz metindir. */
const BELIRSIZ = /(?:\[\s*EKS[İI]K|EKS[İI]K\s*[/:\]]|ÜRET[İI]C[İI]YE SOR)/;

const norm = (k: string) => k.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** "error 12", "E-12", "Fehler 12" -> "12": kodun sayısal çekirdeği (bildirilen kodla gevşek eşleşme). */
const cekirdek = (k: string) => (/\d+/.exec(k)?.[0] ?? norm(k)).replace(/^0+(?=\d)/, "");

/** Sayfa aralıklarını birleştirip örtülmeyen sayfa boşluklarını döndürür: [ilk, son] (dahil). */
export function sayfaBosluklari(aralik: [number, number][]): [number, number][] {
  const sirali = [...aralik].sort((a, b) => a[0] - b[0]);
  const bosluk: [number, number][] = [];
  let son = 0;
  for (const [b, e] of sirali) {
    if (son > 0 && b > son + 1) bosluk.push([son + 1, b - 1]);
    son = Math.max(son, e);
  }
  return bosluk;
}

/** Bölüm adı: işlemenin eklediği parça son eki atılır ("… (part 2)", "… (teil 2)"). */
const bolumAdi = (t: string) => t.replace(/\s*\((?:part|teil|bölüm) \d+\)\s*$/i, "").trim();
/** Bu kadar harften az gövdesi olan bölüm metinsiz sayılır. */
export const METINSIZ_HARF = 25;
/** Başlık bir adım cümlesiyse ("15. After adjusting belt tension, tighten lock nuts (H)") işleme adımı başlık sanmıştır: içerik eksik değil. */
const ADIM_BASLIGI = /^\d{1,2}\.\s+\p{Lu}?\p{Ll}+(?:\s+\S+){2,}/u;
/** Kapak ve dizin sayfası metinsiz olabilir. */
const KAPAK = trHarf(/^(?:front matter|index|inhalt\w*|içindekiler|contents|deutsch|english|türkçe)$/i);
/** Bölüm metninde başlık ve kılavuzun uyarı cümleleri (etiketli ya da etiketsiz) atıldıktan sonra kalan harf sayısı. */
function govdeHarfi(ad: string, metin: string): number {
  let govde = metin.trim().startsWith(ad) ? metin.trim().slice(ad.length) : metin;
  for (const u of uyariCumleleri(govde)) govde = govde.replace(u, " ");
  govde = govde.replace(/\b(?:WARN\w*|CAUTION|DANGER|VORSICHT|ACHTUNG|GEFAHR|HINWEIS|UYARI|D[İI]KKAT|TEHL[İI]KE)\b|(?<!\p{L})uyarı(?!\p{L})/giu, " ");
  return (govde.match(/\p{L}/gu) ?? []).length;
}

/** Bölümde başlık ve uyarı dışında metin yok: adımlar kılavuzda yalnız resimle anlatılıyor. Adım cümlesi ve kapak sayılmaz. */
export function resimliBolum(baslik: string, metin: string): boolean {
  const ad = bolumAdi(baslik);
  return !KAPAK.test(ad) && !ADIM_BASLIGI.test(ad) && govdeHarfi(ad, metin) < METINSIZ_HARF;
}

const EMNIYET_BOLUMU = trHarf(/(?<!\p{L})(?:güvenlik|emniyet|uyarı|safety|warning|sicherheit)/iu);
/** Emniyet bölümündeki yasak cümleleri, uyarı ya da emniyet cümlesi sayılmayanlar. */
function emniyetBolumuKalanlari(metin: string): string[] {
  const bilinen = butunUyarilar(metin);
  return cumleler(metin).filter((c) => YASAK.test(` ${normalize(c)} `) && c.length <= 300 && !bilinen.some((u) => u.includes(c) || c.includes(u)));
}

const sayfaMetni = (b: number, e: number) => (b === e ? `sayfa ${b}` : `sayfa ${b}-${e}`);

export function kaliteDegerlendir(p: KaliteGirdisi): KaliteSonucu {
  const bulgular: KaliteBulgusu[] = [];
  const ekle = (kod: string, onem: KaliteOnemi, mesaj: string, yer: string | null = null) => bulgular.push({ kod, onem, mesaj, yer });

  const ilk = Math.min(...p.parcalar.map((c) => c.sayfaBaslangic));
  const son = Math.max(...p.parcalar.map((c) => c.sayfaBitis));
  const kapsanan = new Set<number>();
  for (const c of p.parcalar) for (let s = c.sayfaBaslangic; s <= c.sayfaBitis && s - c.sayfaBaslangic < 5000; s++) kapsanan.add(s);
  const toplamSayfa = son - ilk + 1;

  // 1) Sayfa atlaması
  const bosluklar = sayfaBosluklari(p.parcalar.map((c) => [c.sayfaBaslangic, c.sayfaBitis]));
  for (const [b, e] of bosluklar.slice(0, 20)) {
    const n = e - b + 1;
    if (n >= SAYFA_BOSLUGU) {
      ekle("sayfa-atlama", n >= 3 ? "kritik" : "dikkat", `${sayfaMetni(b, e)} hiçbir bölümde yok (içindekiler, görsel ya da atlanmış içerik olabilir; üretici kontrol etsin).`, sayfaMetni(b, e));
    }
  }
  if (bosluklar.length > 20) ekle("sayfa-atlama", "kritik", `${bosluklar.length} ayrı sayfa boşluğu var; ilk 20'si listelendi.`);

  // 2) Bölüm boyu
  p.parcalar.forEach((c) => {
    const yer = `“${c.baslik}” (${sayfaMetni(c.sayfaBaslangic, c.sayfaBitis)})`;
    if (c.metin.trim().length < KISA_BOLUM) ekle("kisa-bolum", "dikkat", `${yer}: metin çok kısa (${c.metin.trim().length} karakter); başlık kalıntısı ya da kopuk bölüm olabilir.`, yer);
    if (c.metin.length > UZUN_BOLUM) ekle("uzun-bolum", "bilgi", `${yer}: ${c.metin.length} karakter; asistan cevabında kaynak olarak fazla uzun olabilir, bölmeyi düşünün.`, yer);
    if (BELIRSIZ.test(c.metin)) ekle("belirsiz", "kritik", `${yer}: metinde “EKSİK/ÜRETİCİYE SOR” işareti kalmış.`, yer);
  });

  // 2a) Metinsiz bölüm: başlık ve uyarı cümlesi dışında metin yok. Talimat yalnızca görselde anlatılmış olabilir (JUKI DE
  // s.7 "8. ANBRINGEN DER NADEL": PDF'te iğne takma adımları resimde, metinde yalnızca uyarı var). Asistan bu konuyu
  // kılavuzdan cevaplayamaz ve servise aktarır (son sınav v0.1.67: iğne takma sorusu üç denemede de aktarıldı); üretici adımları
  // metin olarak eklemeli.
  const bolumler = new Map<string, typeof p.parcalar>();
  for (const c of p.parcalar) {
    const ad = bolumAdi(c.baslik);
    bolumler.set(ad, [...(bolumler.get(ad) ?? []), c]);
  }
  const metinsiz = [...bolumler.entries()].filter(
    ([ad, cs]) => !ADIM_BASLIGI.test(ad) && !KAPAK.test(ad) && govdeHarfi(ad, cs.map((c) => c.metin).join(" ")) < METINSIZ_HARF,
  );
  if (metinsiz.length > 0) {
    const yer = metinsiz
      .slice(0, 8)
      .map(([ad, cs]) => `“${ad}” (${sayfaMetni(cs[0].sayfaBaslangic, cs[cs.length - 1].sayfaBitis)})`)
      .join(", ");
    ekle("metinsiz-bolum", "dikkat", `${metinsiz.length} bölümde başlık ve uyarı dışında metin yok: talimat yalnızca görselde anlatılmış olabilir. Asistan bu konuları kılavuzdan cevaplayamaz, servise aktarır. Adımları kaynak PDF'e bakarak metin olarak ekleyin (/kilavuz-isle).`, yer);
  }

  // 2a2) Kopyalanmış yordam: farklı adlı bir bölüm, başka bölümün numaralı adımlarını aynen taşıyor (Prusa MINI+ s.49 "Replacing
  // the nozzle": metin nozul TEMİZLEME adımlarının kopyası, gerçek adımlar yalnızca fotoğrafta). Asistan doğru sayfadan yanlış iş
  // anlatır; hiçbir çalışma anı denetimi yakalayamaz, çünkü cevap kılavuza dayanıyor. Aynı ana bölümün altları (9.12.1/9.12.2) sayılmaz.
  const adimlar = [...bolumler.entries()].map(([ad, cs]) => ({
    ad,
    cs,
    no: /^\d+(?:\.\d+)?/.exec(ad)?.[0] ?? null,
    adim: new Set((cs.map((c) => c.metin).join("\n").replace(/\s+/g, " ").match(/(?<!\d)\d{1,2}[.)] .+?(?=(?<!\d)\d{1,2}[.)] |$)/g) ?? []).map((x) => x.replace(/^\d+[.)] /, "").replace(/\W+/g, " ").trim().slice(0, 90)).filter((x) => x.length >= 50)),
  }));
  const kopya: string[] = [];
  for (let i = 0; i < adimlar.length; i++)
    for (let j = i + 1; j < adimlar.length; j++) {
      const [a, b] = [adimlar[i], adimlar[j]];
      if (a.no !== null && a.no === b.no) continue;
      const ortak = [...b.adim].filter((x) => a.adim.has(x)).length;
      if (ortak >= 2 && ortak >= b.adim.size * 0.6 && !kopya.some((k) => k.startsWith(`“${b.ad}”`)))
        kopya.push(`“${b.ad}” (${sayfaMetni(b.cs[0].sayfaBaslangic, b.cs[b.cs.length - 1].sayfaBitis)}) = “${a.ad}”`);
    }
  if (kopya.length > 0)
    ekle("kopya-adim", "dikkat", `${kopya.length} bölüm başka bir bölümün adımlarını aynen taşıyor: kılavuza yanlış metin yapıştırılmış olabilir, asistan yanlış işi anlatır. Üreticiye sorun ve doğru adımları yazın.`, kopya.slice(0, 5).join(", "));

  // 2b) Okunamayan karakter (pdf.js'in eşlemesiz glifi "�"; pdf-oku.ts onaramadığında kalır): üretici de son
  // kullanıcı da bozuk metin görür; uyarı cümlesindeyse anlam kaybolabilir.
  const bozuk = p.parcalar.filter((c) => c.baslik.includes("�") || c.metin.includes("�"));
  if (bozuk.length > 0) {
    const adet = bozuk.reduce((n, c) => n + [...`${c.baslik}${c.metin}`].filter((x) => x === "�").length, 0);
    const yer = bozuk.slice(0, 5).map((c) => `“${c.baslik}” (${sayfaMetni(c.sayfaBaslangic, c.sayfaBitis)})`).join(", ");
    ekle("okunamayan-karakter", "dikkat", `${bozuk.length} bölümde ${adet} okunamayan karakter (�) var: PDF'in yazı tipi bazı harfleri metne çevirmiyor. Kaynak PDF'le karşılaştırıp düzeltin ya da metni elle işleyin (/kilavuz-isle).`, yer);
  }

  // 2b1) Türkçe harf bozukluğu: bozuk harfli metinde uyarı ve arıza kodu tanınmaz, sayfa kullanıcıya okunmaz görünür.
  const tumMetin = p.parcalar.map((c) => `${c.baslik}\n${c.metin}`).join("\n");
  const dil = p.dil ?? "";
  const harf = turkceHarfKusuru(tumMetin, dil);
  if (harf === "kodlama")
    ekle("harf-bozuk", "kritik", "Metindeki harfler bozuk (ör. “çalýþýrken”): PDF'in yazı tipi Türkçe harfleri yanlış kodluyor. Bu metinle uyarılar tanınmaz; PDF'i Word'den yeniden dışa aktarın ya da 3. adımda “Metni tanı” ile okutun.", null);
  if (harf === "harfsiz")
    ekle("harf-eksik", "dikkat", "Metinde ı, ş, ğ harfleri yok (ör. “calisirken”): kullanıcı kılavuzu böyle okur. Harfli bir PDF isteyin ya da 3. adımda “Metni tanı” ile okutun.", null);

  // 2b3) Emniyet bölümünde uyarı olarak taninmayan kural: asistan bu cümleyi uyarı diye gösteremez, insan bakmalı.
  const taninmayan = p.parcalar.flatMap((c) => (EMNIYET_BOLUMU.test(c.baslik) ? emniyetBolumuKalanlari(c.metin).map((m) => ({ m, c })) : []));
  if (taninmayan.length > 0)
    ekle(
      "taninmayan-emniyet",
      "dikkat",
      `Emniyet bölümlerindeki ${taninmayan.length} kural uyarı olarak tanınmadı; asistan bunları uyarı şeridinde göstermez. Emniyet kuralıysa cümleyi “UYARI: …” ile başlatın: ${taninmayan.slice(0, 5).map((x) => `“${x.m.slice(0, 120)}” (${sayfaMetni(x.c.sayfaBaslangic, x.c.sayfaBitis)})`).join("; ")}`,
      taninmayan.slice(0, 5).map((x) => sayfaMetni(x.c.sayfaBaslangic, x.c.sayfaBitis)).join(", "),
    );

  // 2b2) Karışık okunmuş sayı tablosu (tablo.ts): satır/sütun bağı kopmuş tablodan okunan değer doğru sayfayla yanlış satıra ait
  // olabilir. Asistan bu bölgeden sayı vermez; tablo metni elle satır satır yazılmalı ("100 SCFM, 25 ft: 3/4 in; …").
  const tablolu = p.parcalar.filter((c) => karisikTabloBolgeleri(c.metin).length > 0);
  if (tablolu.length > 0) {
    const yer = tablolu.slice(0, 8).map((c) => `“${c.baslik}” (${sayfaMetni(c.sayfaBaslangic, c.sayfaBitis)})`).join(", ");
    ekle("karisik-tablo", "dikkat", `${tablolu.length} bölümde sayı tablosu metne karışık sırayla çevrilmiş (satır ve sütun bağı kopuk). Asistan bu tablolardaki değerleri vermez, kullanıcıyı sayfaya yönlendirir. Tabloları kaynak PDF'e bakarak satır satır yazın (/kilavuz-isle).`, yer);
  }

  // 2c) Şüpheli glif: denetim karakteri, özel kullanım alanı simgesi ya da rakamın içinde harf ("3.i5 A", "i50"). Bozuk yazı
  // tipi "1"i "i" ile aynı karaktere eşleyebiliyor (JUKI); kalan sayı yanlış okunur ve asistanın sayı denetimi doğru cevabı
  // reddeder (canlı tanı 2026-12-11). Uyarı: kaynak PDF'le karşılaştırılmalı.
  const SUPHELI = /[\u0001-\u0008\u000B\u000C\u000E-\u001F\uE000-\uF8FF]|\d[.,]?[iIl]\d|(?<![\p{L}\d])[iIl]\d{2,}(?![\p{L}\d])/u;
  const supheli = p.parcalar.filter((c) => SUPHELI.test(c.baslik) || SUPHELI.test(c.metin));
  if (supheli.length > 0) {
    const ornek = supheli
      .slice(0, 3)
      .map((c) => {
        const m = `${c.baslik}\n${c.metin}`.match(SUPHELI)!;
        const goster = m[0].replace(/[\u0001-\u001F\uE000-\uF8FF]/gu, (x) => `U+${x.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`);
        return `“${c.baslik}” (${sayfaMetni(c.sayfaBaslangic, c.sayfaBitis)}): “${goster}”`;
      })
      .join(", ");
    ekle("supheli-glif", "dikkat", `${supheli.length} bölümde şüpheli karakter ya da harf içeren sayı var (ör. ${ornek}). PDF'in yazı tipi bazı rakam/simgeleri yanlış çevirmiş olabilir; kaynak PDF'le karşılaştırın.`, ornek);
  }

  // 3) Risk tutarlılığı
  const riskli = p.parcalar.filter((c) => c.risk);
  const gozdenGecirilen = p.parcalar.filter((c) => !c.risk && c.riskGozdenGecirildi && detectRisk(`${c.baslik} ${c.metin}`));
  if (riskli.length === 0) {
    ekle("risk-yok", "kritik", "Hiçbir bölüm riskli işaretli değil. Makine kılavuzunda yüksek voltaj, basınç, hareketli parça gibi riskler genelde vardır; üretici ve guvenlik-denetleyici gözden geçirsin.");
  }
  if (gozdenGecirilen.length > 0) {
    const insan = gozdenGecirilen.filter((c) => c.riskGozdenGecirildi === true).length;
    ekle("risk-istisna", "dikkat", `${gozdenGecirilen.length} bölümde risk sözcüğü var ama risk:false bırakılmış (${insan} bölümü insan, ${gozdenGecirilen.length - insan} bölümü yalnızca yapay zekâ gözden geçirdi); üretici bu istisnaları onaylasın.`, gozdenGecirilen.slice(0, 5).map((c) => `“${c.baslik}”`).join(", "));
  }
  const riskOrani = p.parcalar.length ? riskli.length / p.parcalar.length : 0;
  if (p.parcalar.length >= 20 && riskOrani > 0.6) {
    ekle("risk-orani", "bilgi", `Bölümlerin %${Math.round(riskOrani * 100)}'i riskli; fazla işaretleme asistanı hep kırmızı uyarıya iter, gerçekten riskli olanları ayırın.`);
  }
  const riskEtiketsiz = riskli.filter((c) => !c.parcaEtiketi).length;
  if (riskli.length > 0 && p.parcalar.some((c) => c.parcaEtiketi) && riskEtiketsiz === riskli.length) {
    ekle("risk-etiketsiz", "bilgi", "Riskli bölümlerin hiçbirinde parça etiketi yok; 3D'de riskli parça seçilince uyarı çıkmaz.");
  }

  // 4) Hata kodları
  const tablodaki = new Set(p.hataKodlari.map((h) => cekirdek(h.kod)));
  const metin = p.parcalar.map((c) => c.metin).join("\n");
  const metindeki = new Map<string, string>();
  for (const m of metin.matchAll(KOD_BENZERI)) metindeki.set(cekirdek(m[0]), m[0].trim());
  const eksikKodlar = [...metindeki].filter(([k]) => !tablodaki.has(k)).map(([, v]) => v);
  if (p.hataKodlari.length === 0) {
    ekle("kod-tablosu-yok", metindeki.size > 0 ? "dikkat" : "bilgi", metindeki.size > 0 ? `Hata kodu tablosu boş ama metinde kod benzeri ifadeler var (${[...metindeki.values()].slice(0, 5).join(", ")}); asistan kodla arama yapamaz.` : "Hata kodu tablosu boş. Kılavuzda hata kodu yoksa sorun değil; varsa eklenmeli.");
  } else if (eksikKodlar.length > 0) {
    ekle("kod-eksik", "dikkat", `Metinde geçip tabloda olmayan kod benzeri ifadeler: ${eksikKodlar.slice(0, 8).join(", ")}${eksikKodlar.length > 8 ? ` (+${eksikKodlar.length - 8})` : ""}.`, eksikKodlar.slice(0, 8).join(", "));
  }
  for (const h of p.hataKodlari) {
    if (!h.cozumAdimlari || h.cozumAdimlari.trim().length < 10) ekle("kod-cozum-yok", "dikkat", `Hata kodu ${h.kod} için çözüm adımı yok; asistan yalnızca anlamı söyler.`, h.kod);
    if (h.sayfa < ilk || h.sayfa > son) ekle("kod-sayfa", "kritik", `Hata kodu ${h.kod} sayfa ${h.sayfa}'yı gösteriyor, ama bölümler ${sayfaMetni(ilk, son)} aralığında; kaynak sayfa yanlış olabilir.`, h.kod);
  }

  // 5) 3D bağı
  if (!p.parcalar.some((c) => c.parcaEtiketi)) ekle("etiket-yok", "bilgi", "Hiçbir bölümde parça etiketi yok; 3D'de parça seçince ilgili kılavuz bölümü bulunamaz.");

  // Puan: kritik -15, dikkat -4 (aynı koddan en çok -16), bilgi 0.
  const kodSayac = new Map<string, number>();
  let puan = 100;
  for (const b of bulgular) {
    if (b.onem === "kritik") puan -= 15;
    else if (b.onem === "dikkat") {
      const n = (kodSayac.get(b.kod) ?? 0) + 1;
      kodSayac.set(b.kod, n);
      if (n <= 4) puan -= 4;
    }
  }
  puan = Math.max(0, Math.min(100, puan));
  const sira: Record<KaliteOnemi, number> = { kritik: 0, dikkat: 1, bilgi: 2 };
  bulgular.sort((a, b) => sira[a.onem] - sira[b.onem]);
  const derece = puan >= 85 && !bulgular.some((b) => b.onem === "kritik") ? "iyi" : puan >= 60 ? "gozden-gecir" : "zayif";

  return {
    puan,
    derece,
    bulgular,
    ozet: { bolum: p.parcalar.length, sayfaAraligi: [ilk, son], riskli: riskli.length, hataKodu: p.hataKodlari.length, kapsananSayfa: kapsanan.size, toplamSayfa },
  };
}

const ONEM_ETIKETI: Record<KaliteOnemi, string> = { kritik: "KRİTİK", dikkat: "Dikkat", bilgi: "Bilgi" };
const DERECE_ETIKETI = { iyi: "iyi", "gozden-gecir": "gözden geçirin", zayif: "zayıf" } as const;

/** Üreticiye / ortağa verilecek özet (Markdown). */
export function kaliteMarkdown(baslik: string, k: KaliteSonucu): string {
  const o = k.ozet;
  const s = [
    `# Kılavuz kalite raporu: ${baslik}`,
    "",
    `**Puan: ${k.puan}/100 (${DERECE_ETIKETI[k.derece]})** · ${o.bolum} bölüm · sayfa ${o.sayfaAraligi[0]}-${o.sayfaAraligi[1]} (${o.kapsananSayfa}/${o.toplamSayfa} kapsanan) · ${o.riskli} riskli · ${o.hataKodu} hata kodu`,
    "",
    "Bu rapor onaydan önce gözden geçirilecek noktaları listeler; teknik ya da hukuki onay değildir.",
    "",
  ];
  if (k.bulgular.length === 0) s.push("Bulgu yok.");
  for (const b of k.bulgular) s.push(`- **${ONEM_ETIKETI[b.onem]}** (${b.kod}): ${b.mesaj}`);
  return s.join("\n") + "\n";
}
