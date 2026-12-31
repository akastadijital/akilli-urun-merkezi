// Sahip: A. Panelden (onay bağlantısı kullanılmadan) kaydedilen üretici onayının kanıtı: nasıl, ne zaman, nerede duruyor.
// Onay kaydının notuna yazılır; uyum dosyası gösterir. Kural sunucu eylemlerinde uygulanır, formdaki `required` yetmez.

export const KANIT_YOLLARI = ["E-posta", "İmzalı belge", "WhatsApp yazışması", "Toplantı", "Telefon"] as const;

const ONEK = "Kanıt: ";
const BAGLANTI_EKI = "(onay bağlantısıyla)";
const EN_AZ = 10;
const EN_COK = 500;

const sade = (s: string) => s.replace(/[\s\p{Cc}]+/gu, " ").trim();
const gunMu = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T00:00:00Z`)) && new Date(`${t}T00:00:00Z`).toISOString().startsWith(t);

export interface KanitGirdisi {
  kanitYolu: string;
  kanitTarihi: string;
  kanit: string;
}

/** Eksik ya da geçersiz kanıt alanları. bugun: İstanbul tarihi (YYYY-AA-GG). */
export function kanitDenetle(g: KanitGirdisi, bugun: string): Record<string, string> {
  const h: Record<string, string> = {};
  if (!(KANIT_YOLLARI as readonly string[]).includes(g.kanitYolu)) h.kanitYolu = "Onayın nasıl verildiğini seçin.";
  if (!gunMu(g.kanitTarihi)) h.kanitTarihi = "Onayın verildiği tarihi yazın.";
  else if (g.kanitTarihi > bugun) h.kanitTarihi = "Tarih ileride olamaz.";
  const metin = sade(g.kanit);
  if (metin.length < EN_AZ) h.kanit = "Kanıtın ne olduğunu ve nerede durduğunu yazın (en az 10 karakter).";
  else if (metin.length > EN_COK) h.kanit = "En çok 500 karakter.";
  return h;
}

/** Onay kaydının notuna yazılan metin. */
export const kanitMetni = (g: KanitGirdisi): string => `${ONEK}${g.kanitYolu}, ${g.kanitTarihi}. ${sade(g.kanit)}`;

/** Onay kaydının kanıtı; üretici onay bağlantısını kullandıysa bağlantının kendisi. Kayıt yoksa null. */
export function onayKaniti(onaylayan: string | null | undefined, not: string | null | undefined): string | null {
  if (onaylayan?.trimEnd().endsWith(BAGLANTI_EKI)) return "Kanıt: üretici onay bağlantısı";
  return not?.startsWith(ONEK) ? not : null;
}
