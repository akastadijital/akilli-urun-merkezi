// Sahip: A. Panelden (onay bağlantısı kullanılmadan) kaydedilen üretici onayının kanıtı: nasıl, ne zaman, nerede duruyor.
// Onay kaydının notuna yazılır; uyum dosyası gösterir. Kural sunucu eylemlerinde uygulanır, formdaki `required` yetmez.

export const KANIT_YOLLARI = ["E-posta", "İmzalı belge", "WhatsApp yazışması", "Toplantı", "Telefon"] as const;

const ONEK = "Kanıt: ";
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

/** Yedekten dönen bağlantı onayının notu: bağlantı kaydı kaynak ortamda kalır. Panelden bu biçimde not yazılamaz (kanitMetni, veritabanı). */
export const YEDEK_BAGLANTI_KANITI = "Kanıt: üretici onay bağlantısı (yedekteki bilgiye göre; kaydı kaynak ortamda, burada doğrulanamaz).";

/** Veritabanının kabul ettiği biçim (20270107090000): "Kanıt: <nasıl>, <YYYY-AA-GG>. <nerede>". Komut satırı bununla denetler. */
export const kanitNotuGecerli = (not: string | null | undefined): boolean => /^Kanıt: .+, \d{4}-\d\d-\d\d\. .{10,}/.test(not ?? "");

export interface OnayKaydi {
  not: string | null | undefined;
  /** approvals.request_id dolu: üretici kendi onay bağlantısından onayladı. Ada yazılan söz kanıt sayılmaz. */
  baglanti: boolean;
}

/** Onay kaydının kanıtı; üretici onay bağlantısını kullandıysa bağlantının kendisi. Kayıt yoksa null. */
export function onayKaniti(k: OnayKaydi): string | null {
  if (k.baglanti) return "Kanıt: üretici onay bağlantısı";
  return k.not?.startsWith(ONEK) ? k.not : null;
}
