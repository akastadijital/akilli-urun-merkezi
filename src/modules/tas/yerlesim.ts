// Parçaları plakalara gerçekten yerleştirir: düz testereyle (uçtan uca, giyotin) kesilebilen, belirlenimci bir yerleşim.
// En iyi yerleşim aranır ama bulunduğu garanti edilmez; dönen sayı her zaman kesilebilen bir yerleşimindir (az söylemez).
// Aynı ölçüden parçalar ızgara blok olarak konur, aynı dolan plakalar "tekrar" ile sayılır: 60.000 parça da birkaç bloktur.
import type { Parca, Plaka } from "./tip";

/** Konum ve ölçüler 0,1 mm tamsayı (ondalık hata plaka taşırmasın). */
export interface Blok {
  /** Girdideki parçanın sırası */
  satir: number;
  x: number;
  y: number;
  /** Tek parçanın bu yöndeki ölçüsü */
  en: number;
  boy: number;
  sutun: number;
  sira: number;
}
/** Aynı biçimde kesilen `tekrar` plaka. */
export interface Kalip {
  tekrar: number;
  bloklar: Blok[];
}
export interface Yerlesim {
  plaka: number;
  kaliplar: Kalip[];
  /** En boş plakada kalan alan (cm²) */
  enBosCm2: number;
}

/** Denenen blok sayısı sınırı: süre değil iş sayılır ki sonuç her telefonda aynı olsun. */
export const AZAMI_IS = 12_000;

const plakaBirimi = (cm: number) => Math.floor(cm * 100 + 1e-6);
const parcaBirimi = (cm: number) => Math.ceil(cm * 100 - 1e-6);

/** Bir plakadan ızgara kesimle çıkan parça sayısı (parça iki yöne de çevrilebilir). 0: sığmaz. */
export function plakadanCikan(p: Pick<Plaka, "enCm" | "boyCm">, parca: Pick<Parca, "enCm" | "boyCm">): number {
  const [W, H, a, b] = [plakaBirimi(p.enCm), plakaBirimi(p.boyCm), parcaBirimi(parca.enCm), parcaBirimi(parca.boyCm)];
  return Math.max(Math.floor(W / a) * Math.floor(H / b), Math.floor(W / b) * Math.floor(H / a));
}

interface Bos {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Kural {
  sira: number[];
  /** Artan yerin bölünmesi: 0 yatay kesim önce, 1 dikey kesim önce, 2 en büyük tek parçayı bırakan */
  bol: number;
  /** 0 çok parça alan yön, 1 yazıldığı gibi, 2 döndürülmüş */
  yon: number;
  /** Eksik dolan ızgara önce satırı mı sütunu mu doldursun */
  sutunOnce: boolean;
}

/** Bir plakayı doldurur; konan adetler `kalan`dan düşülmez, dönen bloklardan sayılır. */
function doldur(W: number, H: number, olcu: [number, number][], kalan: number[], k: Kural, is: { n: number }): Blok[] {
  const bos: Bos[] = [{ x: 0, y: 0, w: W, h: H }];
  const bloklar: Blok[] = [];
  for (const i of k.sira) {
    let adet = kalan[i];
    while (adet > 0) {
      is.n++;
      const yonler: [number, number][] = [olcu[i], [olcu[i][1], olcu[i][0]]];
      let en: { yer: number; w: number; h: number; c: number; r: number; puan: number } | null = null;
      for (let j = 0; j < bos.length; j++) {
        for (let y = 0; y < 2; y++) {
          const [w, h] = yonler[y];
          const c = Math.floor(bos[j].w / w), r = Math.floor(bos[j].h / h);
          if (c === 0 || r === 0) continue;
          const n = Math.min(adet, c * r);
          // Önce istenen yön, sonra en az boşluk bırakan yer (küçük boşluk büyük parçaya saklanmaz).
          const puan = (k.yon !== 0 && k.yon - 1 !== y ? 1e15 : 0) + (bos[j].w * bos[j].h - n * w * h);
          if (!en || puan < en.puan) en = { yer: j, w, h, c, r, puan };
        }
      }
      if (!en) break;
      const [b] = bos.splice(en.yer, 1);
      let sutun: number, sira: number;
      if (k.sutunOnce) {
        sira = Math.min(en.r, adet);
        sutun = Math.min(en.c, Math.floor(adet / sira));
      } else {
        sutun = Math.min(en.c, adet);
        sira = Math.min(en.r, Math.floor(adet / sutun));
      }
      adet -= sutun * sira;
      bloklar.push({ satir: i, x: b.x, y: b.y, en: en.w, boy: en.h, sutun, sira });
      const [bw, bh] = [sutun * en.w, sira * en.h];
      const yatay = k.bol === 0 || (k.bol === 2 && b.w * (b.h - bh) >= (b.w - bw) * b.h);
      const sag: Bos = { x: b.x + bw, y: b.y, w: b.w - bw, h: yatay ? bh : b.h };
      const ust: Bos = { x: b.x, y: b.y + bh, w: yatay ? b.w : bw, h: b.h - bh };
      for (const a of [sag, ust]) if (a.w > 0 && a.h > 0) bos.push(a);
    }
  }
  return bloklar;
}

const dolu = (k: Kalip) => k.bloklar.reduce((t, b) => t + b.en * b.boy * b.sutun * b.sira, 0);

/** Bütün parçaları verilen kuralla yerleştirir; iş sınırı ya da `enCok` aşılırsa null. */
function dene(W: number, H: number, olcu: [number, number][], adetler: number[], k: Kural, is: { n: number }, enCok: number): Kalip[] | null {
  const kalan = [...adetler];
  const kaliplar: Kalip[] = [];
  let toplam = 0;
  while (kalan.some((n) => n > 0)) {
    if (is.n >= AZAMI_IS) return null;
    const bloklar = doldur(W, H, olcu, kalan, k, is);
    const kullanilan = kalan.map(() => 0);
    for (const b of bloklar) kullanilan[b.satir] += b.sutun * b.sira;
    const tekrar = Math.min(...kullanilan.flatMap((n, i) => (n > 0 ? [Math.floor(kalan[i] / n)] : [])));
    kullanilan.forEach((n, i) => (kalan[i] -= n * tekrar));
    kaliplar.push({ tekrar, bloklar });
    toplam += tekrar;
    if (toplam >= enCok) return null;
  }
  return kaliplar;
}

function* siralamalar(d: number[]): Generator<number[]> {
  if (d.length < 2) return yield d;
  for (let i = 0; i < d.length; i++) for (const s of siralamalar([...d.slice(0, i), ...d.slice(i + 1)])) yield [d[i], ...s];
}

/** Hepsi plakaya sığan parçaların yerleşimi. Sığmayan parça verilirse hata verir: çağıran ayırır. */
export function yerlestir(plaka: Pick<Plaka, "enCm" | "boyCm">, parcalar: Parca[]): Yerlesim {
  const W = plakaBirimi(plaka.enCm), H = plakaBirimi(plaka.boyCm);
  const olcu = parcalar.map((p): [number, number] => [parcaBirimi(p.enCm), parcaBirimi(p.boyCm)]);
  const adetler = parcalar.map((p) => p.adet);

  // Güvenli üst sınır: her ölçü kendi plakalarından ızgara kesilir. İş sınırı aşılırsa bu kalır.
  let kaliplar: Kalip[] = parcalar.flatMap((p, i) => {
    const cikan = plakadanCikan(plaka, p);
    if (cikan === 0) throw new Error("yerlestir: parça plakaya sığmıyor");
    const [w, h] = Math.floor(W / olcu[i][0]) * Math.floor(H / olcu[i][1]) === cikan ? olcu[i] : [olcu[i][1], olcu[i][0]];
    const c = Math.floor(W / w);
    const kalip = (n: number, tekrar: number): Kalip => {
      const tam = Math.floor(n / c);
      const bloklar: Blok[] = [];
      if (tam > 0) bloklar.push({ satir: i, x: 0, y: 0, en: w, boy: h, sutun: c, sira: tam });
      if (n % c > 0) bloklar.push({ satir: i, x: 0, y: tam * h, en: w, boy: h, sutun: n % c, sira: 1 });
      return { tekrar, bloklar };
    };
    const [tam, artan] = [Math.floor(p.adet / cikan), p.adet % cikan];
    return [...(tam > 0 ? [kalip(cikan, tam)] : []), ...(artan > 0 ? [kalip(artan, 1)] : [])];
  });
  const say = (k: Kalip[]) => k.reduce((t, x) => t + x.tekrar, 0);
  let enIyi = say(kaliplar);

  const altSinir = Math.ceil(olcu.reduce((t, [a, b], i) => t + a * b * adetler[i], 0) / (W * H) - 1e-9);
  const is = { n: 0 };
  const sira = olcu.map((_, i) => i);
  const buyukten = (f: (o: [number, number]) => number) => [...sira].sort((a, b) => f(olcu[b]) - f(olcu[a]) || a - b);
  const ilkler = [buyukten(([a, b]) => a * b), buyukten(([a, b]) => Math.max(a, b)), buyukten(([a, b]) => Math.min(a, b))];
  const denenen = new Set<string>();
  function* siralar() {
    yield* ilkler;
    yield* siralamalar(ilkler[0]);
  }
  for (const s of siralar()) {
    if (enIyi <= altSinir || is.n >= AZAMI_IS) break;
    if (denenen.has(s.join())) continue;
    denenen.add(s.join());
    for (let v = 0; v < 18 && enIyi > altSinir && is.n < AZAMI_IS; v++) {
      const sonuc = dene(W, H, olcu, adetler, { sira: s, bol: v % 3, yon: Math.floor(v / 3) % 3, sutunOnce: v >= 9 }, is, enIyi);
      if (sonuc) [kaliplar, enIyi] = [sonuc, say(sonuc)];
    }
  }
  return { plaka: enIyi, kaliplar, enBosCm2: Math.max(...kaliplar.map((k) => W * H - dolu(k))) / 10_000 };
}
