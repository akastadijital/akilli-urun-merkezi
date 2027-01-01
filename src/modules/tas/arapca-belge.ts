// docs/tas-arapca-kontrol.md metnini METIN'den üretir: ana dil konuşuru TR ile AR'yi yan yana okur. metin.test.ts belgeyi bununla
// karşılaştırır; metin değişince belge yenilenmeden test geçmez. Okuyanın doldurduğu son iki sütun, satır değişmediyse korunur.
import { METIN, type TasMetni } from "./metin";
import type { TasDili } from "./tip";

export const BELGE = "docs/tas-arapca-kontrol.md";

/** Fonksiyonla yazılan metinlerin örnek değerleri. */
const ornek: { [K in keyof TasMetni as TasMetni[K] extends (...a: never[]) => string ? K : never]: (m: TasMetni, d: TasDili) => string[] } = {
  dogrulandi: (m) => [m.dogrulandi("30.12.2026")],
  plakaAdet: (m) => [m.plakaAdet(1), m.plakaAdet(12)],
  mekanAciklama: (m) => [m.mekanAciklama(m.mekan.lobi, "Calacatta", m.dizilim.ikili)],
  satirSil: (m) => [m.satirSil(2)],
  satir: (m) => [m.satir(2)],
  eksik: (m) => [m.eksik(12, 3)],
  sigmayan: (m) => [m.sigmayan(m.satir(1))],
  katNotu: (m) => [m.katNotu(2), m.katNotu(4)],
  konu: (m) => [m.konu("Calacatta", "T-1234")],
  mesaj: (m) => [m.mesaj({ firma: "Ege Mermer", plaka: "Calacatta", lot: "KD-2041", dizilim: m.dizilim.ikili, net: "45,5 m²", adet: 10, alinan: "57 m²", tutar: "12.255 EUR", kod: "T-1234", adres: "https://ornek.example/tas" })],
};

/** Çeviri denetiminde emin olunmayan karşılıklar. */
const SUPHE: Record<string, string> = {
  gorunum: 'EMİN DEĞİLİZ: "العرض" aynı ekranda "en (genişlik)" için de kullanılıyor; "طريقة العرض" ya da "المشهد" daha mı doğru?',
  mekanAciklama: 'EMİN DEĞİLİZ: "عرض" burada görünüm; genişlik ya da teklif sanılır mı?',
  dizilimAdi: 'EMİN DEĞİLİZ: "طريقة التركيب" montaj yöntemi gibi okunur mu? Kastedilen plakaların desen dizilimi.',
  "dizilim.ikili": 'EMİN DEĞİLİZ: "متناظر (Bookmatch)" taş sektöründe kullanılan karşılık mı?',
};

const icice = (v: object, yer: string): [string, string][] =>
  Object.entries(v).flatMap(([a, x]): [string, string][] => (typeof x === "string" ? [[`${yer}.${a}`, x]] : icice(x as object, `${yer}.${a}`)));

function satirlar(d: TasDili): [string, string][] {
  const m = METIN[d];
  return Object.entries(m).flatMap(([k, v]): [string, string][] => {
    if (typeof v === "string") return [[k, v]];
    if (typeof v === "object") return icice(v, k);
    const l = ornek[k as keyof typeof ornek](m, d);
    return l.map((x, i) => [l.length > 1 ? `${k}.${i + 1}` : k, x]);
  });
}
const hucre = (s: string) => s.replaceAll("|", "\\|").replaceAll("\n", "<br>");

/** `eski`: belgenin şimdiki hâli; metni değişmeyen satırda okuyanın yazdıkları kalır. */
export function arapcaKontrol(eski: string): string {
  const notlar = new Map(
    eski.split("\n").flatMap((s): [string, string][] => {
      const m = /^(\| [\w.]+ \| .* \|)( [^|]* \| [^|]* \|)$/.exec(s);
      return m ? [[m[1], m[2]]] : [];
    }),
  );
  const ar = new Map(satirlar("ar"));
  const govde = satirlar("tr").map(([k, tr]) => {
    const bas = `| ${k} | ${hucre(tr)} | ${hucre(ar.get(k)!)} |`;
    return bas + (notlar.get(bas) ?? `  | ${SUPHE[k] ?? ""} |`);
  });
  return `# Taş showroom'u: Arapça metin kontrolü

**Durum: Ana dil konuşuru henüz okumadı.** Okuyan kişi "Doğru mu?" sütununa evet ya da hayır, "Not" sütununa önerisini yazar (hücrede \`|\` kullanmayın). Bitince bu satıra okuyanı ve tarihi yazmak için \`src/modules/tas/arapca-belge.ts\` değiştirilir.

Tablo \`src/modules/tas/metin.ts\` dosyasından üretilir, metin sütunları elle değiştirilmez. Metin değişince yenileyin: \`BELGE_YAZ=1 npx vitest run src/modules/tas/metin.test.ts\` (PowerShell: \`$env:BELGE_YAZ=1\`). Metni değişmeyen satırların notları korunur. Değişken içeren metinler örnek değerle yazıldı.

| Anahtar | TR | AR | Doğru mu? | Not |
| --- | --- | --- | --- | --- |
${govde.join("\n")}
`;
}
