import type { ChatAnswer } from "@/lib/contracts";

// Sohbette kırmızı uyarı şeridi: uyarı cevabın üstünde ayrı gösterilir, cevap metninden çıkarılır.
// Sunucu uyarıyı her zaman `answer`'ın başına da koyar (`ChatAnswer.warning`); `warning` yoksa (eski sunucu) ilk paragraf uyarıdır.

type Cevap = Pick<ChatAnswer, "answer" | "risk" | "warning">;

function ilkParagraf(metin: string): { bas: string; kalan: string } {
  const i = metin.indexOf("\n\n");
  return i < 0
    ? { bas: metin, kalan: "" }
    : { bas: metin.slice(0, i), kalan: metin.slice(i + 2) };
}

/** Şeritte gösterilecek uyarı. Riskli değilse boş. */
export function uyariMetni(a: Cevap): string {
  if (!a.risk) return "";
  if (a.warning) return a.warning;
  return ilkParagraf(a.answer).bas;
}

/** Balonun gövdesi: riskli cevapta baştaki uyarı çıkarılır (şeritte zaten var). Uyarıdan başka metin yoksa boş. */
export function cevapGovdesi(a: Cevap, metin: string = a.answer): string {
  if (!a.risk) return metin;
  const uyari = uyariMetni(a);
  if (uyari && metin.startsWith(uyari))
    return metin.slice(uyari.length).replace(/^\s+/, "");
  // Uyarı başta değilse (beklenmez) metne dokunma: uyarı şeritte, metin olduğu gibi; hiçbir şey kaybolmaz.
  return metin;
}
