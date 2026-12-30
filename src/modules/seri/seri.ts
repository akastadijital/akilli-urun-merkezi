// Sahip: A. Seri numarası kaydının saf kuralları: yapıştırılan listeyi okuma, makineleri gruplama, güncel revizyonu almayanlar, CSV.
import { trHarf } from "@/lib/ai/text";

export const EN_COK_SERI = 1000;
const SERI_BOYU = 60;
const MUSTERI_BOYU = 120;

export interface SeriSatiri {
  seri: string;
  musteri: string | null;
}

/** "sn-12" ile "SN-12" aynı makinedir (veritabanındaki serial_key ile aynı kural). */
export const seriAnahtari = (s: string): string => s.toUpperCase();

const sade = (s: string) => s.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim();
const BASLIK = trHarf(/^(seri(al)?|serien)?[\s-]*(no|nr|numara(sı)?|number|nummer)?\.?$/iu);

/**
 * Yapıştırılan liste: her satır bir makine; yanında (Excel sütunu, sekme ya da noktalı virgülle) müşteri firma olabilir.
 * Satırda müşteri yoksa `varsayilan` yazılır. Hata varsa hiçbir satır kabul edilmez: yarım liste kaydedilmesin.
 */
export function seriListesi(metin: string, varsayilan: string | null = null): { satirlar: SeriSatiri[]; tekrar: number; hatalar: string[] } {
  const satirlar = new Map<string, SeriSatiri>();
  const hatalar: string[] = [];
  let tekrar = 0;
  let ilk = true;
  for (const [i, ham] of metin.split(/\r\n|\r|\n/).entries()) {
    const huc = ham.split(/[\t;]/).map(sade);
    if (huc.every((h) => !h)) continue;
    const [seri, musteri = ""] = huc;
    const baslikMi = ilk && BASLIK.test(seri) && seri !== "";
    ilk = false;
    if (baslikMi) continue;
    if (!seri) hatalar.push(`Satır ${i + 1}: seri numarası boş.`);
    else if (seri.length > SERI_BOYU) hatalar.push(`Satır ${i + 1}: seri numarası en çok ${SERI_BOYU} karakter.`);
    else if (musteri.length > MUSTERI_BOYU) hatalar.push(`Satır ${i + 1}: müşteri adı en çok ${MUSTERI_BOYU} karakter.`);
    else if (satirlar.has(seriAnahtari(seri))) tekrar++;
    else satirlar.set(seriAnahtari(seri), { seri, musteri: musteri || varsayilan });
  }
  if (satirlar.size > EN_COK_SERI) hatalar.push(`Bir seferde en çok ${EN_COK_SERI} seri numarası girilir.`);
  return { satirlar: hatalar.length ? [] : [...satirlar.values()], tekrar, hatalar: hatalar.slice(0, 10) };
}

export interface TeslimKaydi {
  id: string;
  kilavuz: string;
  seri: string;
  tarih: string;
  musteri: string | null;
}
export interface TeslimKilavuzu {
  id: string;
  dil: string;
  revizyon: string;
  yayinda: boolean;
  yayinTarihi: string | null;
}
export interface Makine {
  seri: string;
  /** En son kayıttaki müşteri firma */
  musteri: string | null;
  belgeler: { id: string; dil: string; revizyon: string; tarih: string; yayinda: boolean }[];
  /** Makineye bu dilde kılavuz verilmiş ama yayındaki revizyon verilmemiş */
  eksikDiller: string[];
}

/**
 * Formdaki sıra: yayındaki revizyon hep önce (ilk sıradaki kendiliğinden seçilir), sonra yeniden eskiye.
 * Yayın tarihi gün olarak durur; aynı gün yayınlananlarda büyük revizyon yenidir, tarihi bilinmeyen sona gider.
 */
export const kilavuzSirala = (k: TeslimKilavuzu[]): TeslimKilavuzu[] =>
  [...k].sort(
    (a, b) =>
      Number(b.yayinda) - Number(a.yayinda) ||
      (b.yayinTarihi ?? "").localeCompare(a.yayinTarihi ?? "") ||
      b.revizyon.localeCompare(a.revizyon, "tr", { numeric: true }) ||
      a.dil.localeCompare(b.dil),
  );

/** Kayıtları makineye göre toplar; güncel revizyonu almayanlar önce, sonra seri sırası. */
export function makineler(kayitlar: TeslimKaydi[], kilavuzlar: TeslimKilavuzu[]): Makine[] {
  const kil = new Map(kilavuzlar.map((k) => [k.id, k]));
  const yayindaki = new Set(kilavuzlar.filter((k) => k.yayinda).map((k) => k.dil));
  const grup = new Map<string, TeslimKaydi[]>();
  for (const r of kayitlar) {
    if (!kil.has(r.kilavuz)) continue;
    const a = seriAnahtari(r.seri);
    grup.set(a, [...(grup.get(a) ?? []), r]);
  }
  return [...grup.values()]
    .map((g) => {
      const sirali = [...g].sort((a, b) => a.tarih.localeCompare(b.tarih));
      const belgeler = sirali.map((r) => {
        const k = kil.get(r.kilavuz)!;
        return { id: r.id, dil: k.dil, revizyon: k.revizyon, tarih: r.tarih, yayinda: k.yayinda };
      });
      const diller = [...new Set(belgeler.map((b) => b.dil))].sort();
      return {
        seri: sirali[0].seri,
        musteri: sirali.findLast((r) => r.musteri)?.musteri ?? null,
        belgeler,
        eksikDiller: diller.filter((d) => yayindaki.has(d) && !belgeler.some((b) => b.dil === d && b.yayinda)),
      };
    })
    .sort((a, b) => Number(b.eksikDiller.length > 0) - Number(a.eksikDiller.length > 0) || a.seri.localeCompare(b.seri, "tr", { numeric: true }));
}

/** "Yeni revizyon iletildi" kaydı için liste metni: güncel revizyonu almayan makineler, müşterileriyle. */
export const eksikListesi = (m: Makine[], dil: string): string =>
  m
    .filter((x) => x.eksikDiller.includes(dil))
    .map((x) => (x.musteri ? `${x.seri}\t${x.musteri}` : x.seri))
    .join("\n");

// Excel hücreyi formül saymasın (CSV enjeksiyonu): =, +, -, @ ile başlayan değerin önüne kesme işareti.
const hucre = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

/** Türkçe Excel'in doğrudan açtığı CSV (UTF-8 BOM, noktalı virgül): makine + belge başına bir satır. */
export function teslimCsv(liste: Makine[]): string {
  const satirlar = liste.flatMap((m) =>
    m.belgeler.map((b) => [m.seri, m.musteri ?? "", b.dil.toUpperCase(), b.revizyon, b.tarih, m.eksikDiller.includes(b.dil) ? "güncel revizyon iletilmedi" : "güncel revizyon iletildi"]),
  );
  return `\uFEFF${[["Seri no", "Müşteri", "Dil", "Verilen revizyon", "Tarih", "Durum"], ...satirlar].map((s) => s.map(hucre).join(";")).join("\r\n")}\r\n`;
}
