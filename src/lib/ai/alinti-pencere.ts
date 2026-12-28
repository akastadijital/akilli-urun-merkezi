// Sahip: A. Düz kılavuz alıntısının hangi kısmının gösterileceği (saf fonksiyon).
// Uzun parçada baştan 700 karakter göstermek sorulan satırı kesebiliyordu (canlı ölçüm 2026-12-17, bağımsız sınav seti: JUKI DE
// teknik veriler tablosu 8700L satırına gelmeden kesildi, kullanıcı 5 mm sanabilirdi, doğrusu 7 mm; Avantco plaka parça numaraları;
// 3M arıza tablosunda "Squeaking noise" satırı). Pencere sorunun sözcüklerini en çok taşıyan yerden alınır. Karışık okunmuş sayı
// tablosu (manual/tablo.ts) hiç ham gösterilmez: satır bağı kopuk tablodan okunan değer yanlış satıra ait olabilir; yerine
// "değeri PDF'te sayfa N'den okuyun" notu.
import { karisikTabloBolgeleri } from "@/lib/manual/tablo";
import { normalize } from "./text";

export const MAX_ALINTI = 700;
/**
 * Bu uzunluğa kadar bölüm hiç kesilmez. Cevap denetimi v0.1.107 (JUKI EN s.25, 1386 karakter): "min max" sorulmuştu, alıntı
 * "(The number of stitches that can be set is 0 to 15.)" cümlesinden önce bitiyordu.
 */
export const TAM_BOLUM = 1600;
/** Pencere, eşleşen sözcükten bu kadar karakter önce başlar (satırın başı/etiketi görünsün). */
const ONCE = 160;
/** Çapanın ardından yakın sayılan karakter (birincil puan). */
const YAKIN = 300;
/** Cümle başı bu kadar karakter içindeyse pencere oradan başlar. */
const UZUN_CUMLE = 400;
/** Atlanırsa anlamı değiştiren sözcükler (tr/en/de; normalize edilmiş metinde). */
const OLUMSUZ_KOSUL =
  /[\s(](not|never|no|dont|don't|cannot|without|unless|until|only|if|before|after|nicht|nie|niemals|kein\w*|ohne|nur|wenn|falls|bevor|nachdem|degil|asla|hic|eger|once|sonra|yalniz\w*|\w+ma(y|z)\w*|\w+me(y|z)\w*)[\s,.;:)]/;
const DURAK = new Set(
  "the and for with what how which can does this that from have your are you mine whats wie was ist der die das und mit bei kann ich den dem des ein eine nasıl ne kaç mı mi mu mü bir ve ile için".split(" "),
);

function soruSozcukleri(soru: string): { s: string; agirlik: number }[] {
  const out = new Map<string, number>();
  for (const w of normalize(soru).match(/[\p{L}\p{N}][\p{L}\p{N}\-]*/gu) ?? []) {
    const rakamli = /\d/.test(w);
    if (rakamli ? w.replace(/\D/g, "").length < 2 : w.length < 4 || DURAK.has(w)) continue;
    // Harfli sözcük kökü ile aranır (ilk 5 harf, text.ts stem gibi: "plates" ~ "plate", "grinding" ~ "grinder"); rakamlı sözcük olduğu gibi ("8700l", "mg22", "22").
    out.set(rakamli ? w : w.slice(0, 5), rakamli ? 3 : 1);
  }
  return [...out].map(([s, agirlik]) => ({ s, agirlik }));
}

/** Metnin [bas, son) penceresi: sorunun sözcüklerini en çok taşıyan, en çok `enCok` karakterlik, sözcük sınırlı kısım. */
export function alintiPenceresi(metin: string, soru: string, enCok = MAX_ALINTI): { bas: number; son: number } {
  if (metin.length <= enCok) return { bas: 0, son: metin.length };
  // Karakter karakter normalleştirilir: uzunluk korunur (konumlar metinle aynı kalır; "ß" → "s").
  const kucuk = [...metin].map((c) => (normalize(c)[0] ?? " ").repeat(c.length)).join("");
  const sozcukler = soruSozcukleri(soru);
  const konumlar = sozcukler.map((w) => {
    const k: number[] = [];
    for (let i = kucuk.indexOf(w.s); i >= 0; i = kucuk.indexOf(w.s, i + 1)) k.push(i);
    return k;
  });
  // Parçada sık geçen sözcük ayırt edici değildir ("part", "22" her satırda): ağırlık geçme sayısının köküne bölünür.
  const puanAralik = (bas: number, son: number) =>
    sozcukler.reduce((p, w, j) => p + (konumlar[j].some((i) => i >= bas && i + w.s.length <= son) ? w.agirlik / Math.sqrt(konumlar[j].length) : 0), 0);
  const puan = (bas: number) => puanAralik(bas, bas + enCok);
  // Pencere cümle başında başlar: cümle ortasından başlamak baştaki "Do not"/"Never"/koşulu keser ve anlamı tersine çevirir
  // (güvenlik incelemesi 2026-12-17, Ö1). Cümle çok uzunsa (noktasız parça listesi, tablo satırları) sözcük sınırında başlar;
  // ama atlanan kısımda olumsuzluk ya da koşul sözcüğü varsa yine cümle başından (çapa pencereye sığmazsa o çapa seçilmez).
  const sinirlar = [0, ...[...metin.matchAll(/[.!?;:](?=\s)\s+|\n+/g)].map((m) => m.index + m[0].length)];
  const sinir = (i: number) => {
    const b = Math.max(0, i);
    if (b === 0) return 0;
    const cb = sinirlar.filter((x) => x <= b).at(-1) ?? 0;
    if (b - cb <= UZUN_CUMLE || OLUMSUZ_KOSUL.test(` ${normalize(metin.slice(cb, b))} `)) return cb;
    const bosluk = metin.lastIndexOf(" ", b);
    return bosluk > cb && b - bosluk < 40 ? bosluk + 1 : b;
  };
  // Birincil puan: çapa sözcüğünün yakın çevresindeki (önce ONCE, sonra YAKIN karakter) farklı soru sözcükleri: sorulan satır
  // sözcükleri bir arada taşır ("Grinder Plates … (MG22)"); pencere geneli ikincil (aynı sözcük parçanın her yerinde geçebilir).
  const yakinPuan = (k: number) => puanAralik(k - ONCE, k + YAKIN);
  let enIyi = 0;
  let enIyiPuan: [number, number] = [-1, puan(0)];
  for (const k of konumlar.flat().sort((a, b) => a - b)) {
    const bas = sinir(k - ONCE);
    const p: [number, number] = [yakinPuan(k), puan(bas)];
    if (p[0] > enIyiPuan[0] || (p[0] === enIyiPuan[0] && p[1] > enIyiPuan[1])) {
      enIyi = bas;
      enIyiPuan = p;
    }
  }
  // Hiçbir çapa baştaki pencereden iyi değilse baştan (soru sözcüğü yoksa eski davranış).
  if (enIyiPuan[1] < puan(0)) enIyi = 0;
  let son = Math.min(metin.length, enIyi + enCok);
  if (son < metin.length) {
    // Sözcük sınırında kesilir: sayının ortasından kesmek kılavuzda olmayan bir değer gösterir ("[38.25]" → "38.2…").
    const bosluk = metin.slice(enIyi, son + 1).search(/\s\S*$/);
    if (bosluk > enCok / 2) son = enIyi + bosluk;
  }
  return { bas: enIyi, son };
}

/**
 * Gösterilecek alıntı metni. `tam`: parça kesilmez (uyarı taşıyan parça). Karışık tablo bölgeleri `tabloNotu` ile değiştirilir;
 * kesilen uçlara "…" konur.
 */
export function alintiMetni(metin: string, soru: string, tam: boolean, tabloNotu: string): string {
  const t = metin.trim();
  const { bas, son } = tam || t.length <= TAM_BOLUM ? { bas: 0, son: t.length } : alintiPenceresi(t, soru);
  let out = "";
  let i = bas;
  for (const b of karisikTabloBolgeleri(t)) {
    if (b.son <= bas || b.bas >= son) continue;
    out += `${t.slice(i, Math.max(i, b.bas))}${tabloNotu} `;
    i = Math.max(i, Math.min(son, b.son));
  }
  out += t.slice(i, son);
  out = out.replace(/\s+$/, "");
  return `${bas > 0 ? "…" : ""}${out.trimStart()}${son < t.length ? "…" : ""}`;
}
