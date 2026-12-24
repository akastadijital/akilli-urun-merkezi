import type { ChatRequest } from "@/lib/contracts";

// Cevap, sayfanın dilinde değil sorunun dilinde verilir (Türkçe sayfada İngilizce soran İngilizce, İngilizce sayfada
// Türkçe soran Türkçe cevap alır). Yalnızca desteklenen üç dil (tr/en/de) tanınır; emin olunmayan kısa ya da karışık
// metinde (kod, sayı, "ok", "E-12") sayfa dili kalır. Kısa takip mesajı önceki kullanıcı turlarının diline bakar.

type Dil = ChatRequest["locale"];

// Yalnızca o dilde geçen harfler: tek başına güçlü kanıt.
const HARF: Record<Dil, RegExp> = {
  tr: /[ğışİ]/g,
  de: /[äß]/g,
  en: /(?!)/g,
};

// Sık, kısa ve dile özgü sözcükler (aksansız Türkçe yazım da var: "nasil", "calismiyor"). İki dilde ortak sözcük yok.
const SOZCUK: Record<Dil, string[]> = {
  tr: [
    "ve", "bir", "bu", "şu", "ne", "neden", "niye", "nasıl", "nasil", "nerede", "hangi", "kaç", "kac", "için", "icin",
    "ile", "değil", "degil", "var", "yok", "mi", "mı", "mu", "mü", "mısın", "misin", "makine", "makina", "makineyi",
    "çalışmıyor", "calismiyor", "oluyor", "ediyor", "yapmalıyım", "yapmaliyim", "yapayım", "lütfen", "lutfen",
    "merhaba", "selam", "teşekkürler", "tesekkurler", "sağol", "sagol", "tamam", "evet", "hayır", "hayir", "ama",
    "çok", "cok", "daha", "sonra", "önce", "once", "gibi", "kadar", "bunu", "şunu", "neyi", "nedir", "olur", "olmuyor",
    "miyim", "mıyım", "muyum", "müyüm", "kendim", "nerde", "yakın", "yakin", "servisi", "az", "zor", "eti", "elle", "hava",
  ],
  en: [
    "the", "is", "are", "how", "what", "why", "where", "when", "which", "do", "does", "did", "my", "it", "its", "i",
    "to", "of", "and", "not", "can", "can't", "cannot", "won't", "doesn't", "don't", "isn't", "should", "with", "this",
    "that", "there", "machine", "keeps", "stopped", "hello", "hi", "thanks", "thank", "please", "you", "yes", "no",
  ],
  de: [
    "der", "die", "das", "und", "ist", "nicht", "wie", "was", "warum", "wo", "wann", "welche", "welcher", "kann",
    "ein", "eine", "einen", "mein", "meine", "maschine", "bei", "mit", "auf", "den", "dem", "es", "sich", "wird",
    "läuft", "lauft", "funktioniert", "ich", "muss", "soll", "hallo", "danke", "bitte", "ja", "nein", "aber", "zu",
    "welches", "kommt", "rein", "unten", "vom", "am", "da", "zum", "zur", "falsch", "dreht",
  ],
};

// Türkçe ek kalıpları (aksanlı ya da aksansız): şimdiki zaman, gereklilik, olumsuzluk.
const TR_EK = /\p{L}{2,}(?:iyor|ıyor|uyor|üyor|yor|mıyor|miyor|muyor|müyor|malı|meli|mali|ması|mesi|masi|abilir|ebilir|iyo|ıyo|uyo|üyo)(?:um|ım|im|sun|uz|ız|iz|lar|ler|m)?(?!\p{L})/giu;
const DE_EK = /\b(?:ge\p{L}{3,}t|\p{L}{3,}ung|\p{L}{3,}keit|\p{L}{3,}lich)\b/giu;

const KUCUK: Record<Dil, string> = { tr: "tr-TR", en: "en-US", de: "de-DE" };

/** Dil ve kanıt puanı (sözcük/harf sayısı): çeviri katmanı zayıf kanıtta (1) başka dil olasılığını da sorar (cok-dilli.ts). */
export function soruDiliPuani(metin: string): { dil: Dil | null; puan: number } {
  const puan: Record<Dil, number> = { tr: 0, en: 0, de: 0 };
  for (const d of ["tr", "de"] as const) puan[d] += (metin.match(HARF[d]) ?? []).length * 2;
  for (const d of ["tr", "en", "de"] as const) {
    const sozcukler = metin.toLocaleLowerCase(KUCUK[d]).match(/[\p{L}']+/gu) ?? [];
    const kume = new Set(SOZCUK[d]);
    for (const s of sozcukler) if (kume.has(s)) puan[d] += 1;
  }
  puan.tr += (metin.match(TR_EK) ?? []).length;
  puan.de += (metin.match(DE_EK) ?? []).length * 0.5;
  // Türkçe "ç ö ü" Almancada da (ö ü) var: Türkçe harfsiz ama ç'li metin hafif Türkçe.
  if (/ç/i.test(metin)) puan.tr += 1;

  const sirali = (Object.entries(puan) as [Dil, number][]).sort((a, b) => b[1] - a[1]);
  const [birinci, ikinci] = sirali;
  if (birinci[1] < 1 || birinci[1] - ikinci[1] < 1) return { dil: null, puan: birinci[1] };
  return { dil: birinci[0], puan: birinci[1] };
}

export const soruDili = (metin: string): Dil | null => soruDiliPuani(metin).dil;

// Sorunun dili belli değilse önceki kullanıcı turlarına bakılır; o da belli değilse sayfa dili kalır.
export function cevapDili(req: Pick<ChatRequest, "question" | "history" | "locale">): Dil {
  const soru = soruDili(req.question);
  if (soru) return soru;
  const onceki = (req.history ?? [])
    .filter((t) => t.role === "user")
    .map((t) => t.text)
    .join(" ");
  return (onceki && soruDili(onceki)) || req.locale;
}
