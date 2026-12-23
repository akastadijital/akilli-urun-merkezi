// Sahip: A. Sayfa içi kılavuz okuyucunun verisi: onaylı parçalar bölüm bölüm. Metin ÜRETİLMEZ ve KISALTILMAZ; yalnızca
// işlemenin böldüğü "(part 2)" parçaları kendi başlığının altında toplanır.
export interface OkuyucuBolum {
  /** İlk parçasının kılavuzdaki sırası (1'den başlar): ölçümde bölümün kimliği (rapor_bolumleri aynı sırayla sayar) */
  no: number;
  baslik: string;
  sayfa: number;
  /** Parçalar kılavuzdaki sırayla; `risk` parçanın kendi işaretidir. `metin` boşsa yalnızca içindekiler gösterilir. */
  parcalar: { sayfa: number; risk: boolean; metin: string }[];
}

export interface OkuyucuKilavuz {
  revizyon: string;
  bolumler: OkuyucuBolum[];
  hataKodlari: { kod: string; anlam: string; sayfa: number | null }[];
}

export const DEVAM = /\s*\(part \d+\)\s*$/i;

export function bolumlereAyir(parcalar: { pageStart: number; sectionTitle: string; isRisk: boolean; content: string }[]): OkuyucuBolum[] {
  const bolumler: OkuyucuBolum[] = [];
  for (const [i, p] of parcalar.entries()) {
    const baslik = p.sectionTitle.replace(DEVAM, "") || "—";
    const parca = { sayfa: p.pageStart, risk: p.isRisk, metin: p.content };
    const son = bolumler.at(-1);
    // Yalnızca art arda gelen devam parçası birleşir: aynı adlı ayrı bölümler ("Safety") ayrı kalır.
    if (son && son.baslik === baslik && DEVAM.test(p.sectionTitle)) son.parcalar.push(parca);
    else bolumler.push({ no: i + 1, baslik, sayfa: p.pageStart, parcalar: [parca] });
  }
  return bolumler;
}
