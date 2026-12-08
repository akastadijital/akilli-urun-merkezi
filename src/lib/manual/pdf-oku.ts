// Sahip: A. PDF baytlarından sayfa başına metin (unpdf: sunucusuz pdf.js; yerel ikili dosya/kanvas gerekmez).
// Yalnızca sunucuda çağrılır (Next sunucu eylemi ya da CLI). Taranmış PDF'te metin boş döner; karar isle.ts'de.
import { extractText, getDocumentProxy } from "unpdf";

export const PDF_SAYFA_SINIRI = 600; // bundan uzun kılavuz bu yolla işlenmez (bellek/süre); /kilavuz-isle kullanılır
export const PDF_ZAMAN_ASIMI_MS = 90_000;

export type PdfOkuma = { tamam: true; sayfalar: string[] } | { tamam: false; neden: string };

export async function pdfSayfalari(bayt: Uint8Array): Promise<PdfOkuma> {
  // %PDF- imzası: uzantı/MIME'e güvenilmez, içerik denetlenir.
  const imza = new TextDecoder("latin1").decode(bayt.subarray(0, 1024));
  if (!imza.includes("%PDF-")) return { tamam: false, neden: "Dosya geçerli bir PDF değil." };
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bayt));
    if (pdf.numPages > PDF_SAYFA_SINIRI) {
      return {
        tamam: false,
        neden: `PDF ${pdf.numPages} sayfa; bu yol en çok ${PDF_SAYFA_SINIRI} sayfayı işler. /kilavuz-isle kullanın.`,
      };
    }
    const okuma = extractText(pdf);
    let zamanlayici: ReturnType<typeof setTimeout> | undefined;
    const sure = new Promise<never>((_, red) => {
      zamanlayici = setTimeout(() => red(new Error("zaman aşımı")), PDF_ZAMAN_ASIMI_MS);
    });
    try {
      const { text } = await Promise.race([okuma, sure]);
      return { tamam: true, sayfalar: text };
    } finally {
      clearTimeout(zamanlayici);
    }
  } catch (e) {
    const sifreli = e instanceof Error && /password/i.test(`${e.name} ${e.message}`);
    return {
      tamam: false,
      neden: sifreli
        ? "PDF parolalı; parolasız bir kopya yükleyin."
        : "PDF okunamadı (bozuk ya da desteklenmeyen dosya).",
    };
  } finally {
    await pdf?.loadingTask.destroy().catch(() => undefined);
  }
}
