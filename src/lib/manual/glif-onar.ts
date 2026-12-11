// Sahip: A. PDF'ten çıkan metindeki "okunamayan glif"i (U+FFFD) güvenli olduğunda onarır.
// Bölümlemeden SONRA, paketin metinlerine uygulanır: isle.ts aynı girdiyi görür, bölüm sınırları değişmez.
import type { Paket } from "./paket";

const OKUNAMAYAN = "�";
const DIZI = /[ \t]*�{3,}[ \t]*/g;
const TEK = /(?<!�)�(?!�)/g;
const SONDA_TEK = /(?<=[\p{L}\p{N}])�(?=\s|$)/gu;

/**
 * Yazı tipinde Unicode eşlemesi olmayan glifi pdf.js "�" diye verir; metin üreticiye ve son kullanıcıya böyle gider.
 * İki güvenli onarım (Avantco test kılavuzunda nokta glifi eşlemesizdi: "1� ALWAYS", "PLATE�", içindekilerde
 * "Assembly ������ 5"):
 * 1. Art arda 3+ "�" içindekiler nokta dizisidir: tek boşluk olur.
 * 2. Tek "�"lerin HEPSİ harf/rakamdan hemen sonra ve boşluk/satır sonundan önce duruyorsa eşlemesiz glif noktadır:
 *    "." olur. Bir tane bile başka yerdeyse hiçbirine dokunulmaz (tahmin yok); kalan "�" kalite denetiminde görünür.
 * Karar verilen metinlerin tamamına bakılarak verilir (tek belge).
 */
export function okunamayanGlifleriOnar(metinler: string[]): string[] {
  if (!metinler.some((s) => s.includes(OKUNAMAYAN))) return metinler;
  // Satır başı/sonundaki dizi boşluk bırakmaz ("Kısım ���" → "Kısım").
  const dizisiz = metinler.map((s) =>
    s.replace(DIZI, (m: string, at: number) => (at === 0 || at + m.length === s.length || s[at + m.length] === "\n" || s[at - 1] === "\n" ? "" : " ")),
  );
  const tum = dizisiz.join("\n");
  const tek = tum.match(TEK)?.length ?? 0;
  const sonda = tum.match(SONDA_TEK)?.length ?? 0;
  if (tek === 0 || sonda !== tek) return dizisiz;
  return dizisiz.map((s) => s.replace(SONDA_TEK, "."));
}

/** Paketin bütün metin alanlarına (başlık, bölüm metni, hata kodu anlamı ve çözümü) tek kararla uygular. */
export function paketGlifleriniOnar(p: Paket): Paket {
  const alanlar = [
    ...p.parcalar.flatMap((c) => [c.baslik, c.metin]),
    ...p.hataKodlari.flatMap((h) => [h.anlam, h.cozumAdimlari ?? ""]),
  ];
  if (!alanlar.some((s) => s.includes(OKUNAMAYAN))) return p;
  const o = okunamayanGlifleriOnar(alanlar);
  let i = 0;
  const al = () => o[i++];
  const parcalar = p.parcalar.map((c) => ({ ...c, baslik: al(), metin: al() }));
  const hataKodlari = p.hataKodlari.map((h) => {
    const anlam = al();
    const cozum = al();
    return { ...h, anlam, ...(h.cozumAdimlari !== undefined ? { cozumAdimlari: cozum } : {}) };
  });
  return { ...p, parcalar, hataKodlari };
}
