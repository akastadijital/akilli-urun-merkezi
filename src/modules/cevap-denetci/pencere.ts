// Sahip: A. Cevap denetçisine verilen bölüm parçası: alıntının çevresinden en çok 1200 karakter (scripts/ai/denetci/pen.py ile aynı).
const tekBosluk = (s: string) => s.replace(/\s+/g, " ").trim();
export const PENCERE = 1200;

/** Alıntının ortasının bölümdeki yeri: baştan, ortadan ya da sondan birebir parça; hiçbiri yoksa en uzun ortak parça. */
function yer(c: string, a: string): number | null {
  const cK = c.toLowerCase();
  const aK = a.toLowerCase();
  const orta = Math.floor(a.length / 2);
  for (const n of [60, 30])
    for (const b of [0, Math.max(0, orta - n / 2), Math.max(0, a.length - n)]) {
      const p = aK.slice(b, b + n);
      const i = p.length < 12 ? -1 : cK.indexOf(p);
      if (i >= 0) return i - b + orta;
    }
  let en = 0;
  let r: number | null = null;
  let once = new Uint16Array(aK.length + 1);
  for (let i = 0; i < cK.length; i++) {
    const s = new Uint16Array(aK.length + 1);
    for (let j = 0; j < aK.length; j++)
      if (cK[i] === aK[j] && (s[j + 1] = once[j] + 1) > en) {
        en = s[j + 1];
        r = i - j + orta;
      }
    once = s;
  }
  return en >= 12 ? r : null;
}

export function pencere(icerik: string, alinti: string): string {
  const c = tekBosluk(icerik);
  if (c.length <= PENCERE) return c;
  const o = yer(c, tekBosluk(alinti));
  const i = o === null ? 0 : Math.max(0, Math.min(o - PENCERE / 2, c.length - PENCERE));
  return c.slice(i, i + PENCERE);
}
