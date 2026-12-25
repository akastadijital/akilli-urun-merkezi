// Sahip: A. Taranmış kılavuzda metin tanıma: motorun çıktısını denetlenecek satırlara çevirir (saf fonksiyonlar; motor tarayıcıda çalışır,
// _bilesen/MetinTanima.tsx). Ölçüm (2026-12-25, yapay taranmış test kılavuzları): düz metin %95-100, tablo ve şekil sayfalarında %55-85;
// motorun emin olduğu (güven 85-96) yanlış sayılar var. Bu yüzden güven puanı yalnızca işaret koyar; her sayfayı insan karşılaştırır.

export const TANIMA_DILI: Record<string, string> = { tr: "tur", en: "eng", de: "deu" };
/** Bu kadar görünür karakterden azı olan sayfada seçilebilir metin yok sayılır. */
const METINSIZ = 25;
const TARANMIS_ORTALAMA = 60; // isle.ts ile aynı: altı = belgenin tamamı taranmış
const GUVEN = 85;

export function metinDurumu(karakter: number[]): { taranmis: boolean; metinsiz: number[] } {
  const toplam = karakter.reduce((a, b) => a + b, 0);
  return {
    taranmis: karakter.length > 0 && toplam / karakter.length < TARANMIS_ORTALAMA,
    metinsiz: karakter.flatMap((k, i) => (k < METINSIZ ? [i + 1] : [])),
  };
}

interface Kutu {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
interface MotorSatiri {
  words: { text: string; confidence: number; bbox: Kutu }[];
  baseline: Kutu;
  rowAttributes: { rowHeight: number };
}
export type MotorBloklari = { paragraphs: { lines: MotorSatiri[] }[] }[] | null;

/** Sayfa görüntüsünde bir metin parçası (piksel). Tabloda bir satır, sütun boşluklarından birkaç parçaya bölünür. */
export interface TaninanSatir extends Kutu {
  metin: string;
  guven: number;
  taban: number;
  boy: number;
}

const harfli = (s: string) => /[\p{L}\p{N}]/u.test(s);

export function satirlaraBol(bloklar: MotorBloklari): TaninanSatir[] {
  const out: TaninanSatir[] = [];
  for (const b of bloklar ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        const boy = l.rowAttributes.rowHeight || l.baseline.y0 - Math.min(...l.words.map((w) => w.bbox.y0));
        let grup: MotorSatiri["words"] = [];
        const bitir = () => {
          if (grup.some((w) => harfli(w.text))) {
            const k = {
              x0: Math.min(...grup.map((w) => w.bbox.x0)),
              y0: Math.min(...grup.map((w) => w.bbox.y0)),
              x1: Math.max(...grup.map((w) => w.bbox.x1)),
              y1: Math.max(...grup.map((w) => w.bbox.y1)),
            };
            const egim = (l.baseline.y1 - l.baseline.y0) / Math.max(1, l.baseline.x1 - l.baseline.x0);
            out.push({
              ...k,
              metin: grup.map((w) => w.text).join(" "),
              guven: Math.round(Math.min(...grup.map((w) => w.confidence))),
              taban: Math.round(l.baseline.y0 + egim * (k.x0 - l.baseline.x0)),
              boy,
            });
          }
          grup = [];
        };
        for (const w of l.words) {
          const son = grup.at(-1);
          if (son && w.bbox.x0 - son.bbox.x1 > 1.5 * boy) bitir();
          grup.push(w);
        }
        bitir();
      }
  // Satır yüksekliği harflere göre oynar ("ara" / "Ağ"); gövde boyuna yakın olanlar eşitlenir ki başlık sanılmasın.
  const boylar = out.map((s) => s.boy).sort((a, b) => a - b);
  const orta = boylar[Math.floor((boylar.length - 1) / 2)] ?? 0;
  for (const s of out) if (Math.abs(s.boy - orta) <= 0.3 * orta) s.boy = orta;
  return out;
}

export type Isaret = "belirsiz" | "rakam" | null;
/** Özellikle bakılacak satır: motor emin değil ya da satırda rakam var (yanlış sayı en tehlikeli hatadır). */
export const isaret = (s: { metin: string; guven: number }): Isaret => (s.guven < GUVEN ? "belirsiz" : /\d/.test(s.metin) ? "rakam" : null);
