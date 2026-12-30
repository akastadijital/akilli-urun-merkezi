// Sahip: A. Kılavuz parçasındaki numaralı yordam listeleri (bağımsız modül: uyarı ve dayanak kodu döngüsüz kullanır).

/** Cevap yordamın en az bu kadar adımını anlatıyor olmalı; yoksa kullanıcı yalnızca bir bilgiyi soruyordur. */
export const EN_AZ_ADIM = 3;

export interface Adim {
  no: number;
  metin: string;
}

/** Satır başında 1'den kesintisiz artan numaralı listeler. */
export function adimListeleri(icerik: string): Adim[][] {
  const isaretler = [...icerik.matchAll(/(?:^|\n)[^\S\n]*(\d{1,2})[.)](?=\s)/g)].map((m) => ({ no: Number(m[1]), bas: m.index, son: m.index + m[0].length }));
  const listeler: Adim[][] = [];
  let l: Adim[] = [];
  for (const [i, m] of isaretler.entries()) {
    if (m.no === 1) listeler.push((l = []));
    else if (l.length === 0 || m.no !== l[l.length - 1].no + 1) {
      l = [];
      continue;
    }
    l.push({ no: m.no, metin: icerik.slice(m.son, isaretler[i + 1]?.bas ?? icerik.length).trim() });
  }
  return listeler.filter((x) => x.length >= EN_AZ_ADIM);
}
