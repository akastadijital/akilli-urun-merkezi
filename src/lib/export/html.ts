// Sahip: A. Yayınlanmış, onaylı kılavuzun tek dosyalık HTML dışa aktarması (indirilir, yazdırılır, PDF'e çevrilir).
// Dış kaynak yok (CSS satır içi, betik yok): dosya kopyalanıp saklanabilir. Tüm metin kaçışlanır.
import { CEVIRI_IBARESI } from "@/lib/ceviri/terimler";
import { yon } from "@/lib/i18n";
import { DEVAM } from "@/lib/manual/okuyucu";
import type { SayfaDili } from "@/lib/types";

export interface ExportChunk {
  pageStart: number;
  sectionTitle: string;
  isRisk: boolean;
  content: string;
}

export interface ExportManual {
  productName: string;
  model: string;
  companyName: string;
  locale: SayfaDili;
  revision: string;
  publishedAt: string | null;
  pdfUrl: string | null;
  /** Teslim paketinde: HTML ile aynı klasördeki PDF dosyasının adı (adres yerine) */
  pdfDosya?: string | null;
  /** Boş: henüz onaylanmamış (çevirinin onaya giden PDF'i; panel) */
  approvedBy: string;
  approvedAt: string | null;
  /** true: bu revizyon yerini yenisine bırakmış; dosyada açıkça yazar */
  superseded?: boolean;
  chunks: ExportChunk[];
  errorCodes: { code: string; meaning: string | null; page: number | null; cause?: string | null; remedy?: string | null }[];
  /** Bu kılavuz çeviriyse kaynağı: "Orijinal talimatların çevirisi (TR, Rev. 1.0)" yazar (2023/1230 Ek III 1.7.4) */
  source?: { locale: string; revision: string } | null;
}

const L: Record<
  SayfaDili,
  { superseded: string; manual: string; revision: string; published: string; approved: string; page: string; risk: string; codes: string; code: string; meaning: string; empty: string; cause: string; remedy: string; pageNote: string }
> = {
  tr: {
    superseded: "Bu revizyon geçersizdir; güncel kılavuz için ürün sayfasındaki en son revizyonu kullanın.",
    manual: "Kullanım kılavuzu",
    revision: "Revizyon",
    published: "Yayın tarihi",
    approved: "Üretici onayı",
    page: "Sayfa",
    risk: "RİSK: Yetkili teknisyen olmadan işlem yapmayın.",
    codes: "Hata kodları",
    code: "Kod",
    meaning: "Anlamı",
    empty: "Bu kılavuzda parça yok.",
    cause: "Olası neden",
    remedy: "Çözüm",
    pageNote: "Sayfa numaraları özgün kılavuza aittir",
  },
  en: {
    superseded: "This revision has been superseded; use the latest revision on the product page.",
    manual: "Operating instructions",
    revision: "Revision",
    published: "Published",
    approved: "Manufacturer approval",
    page: "Page",
    risk: "RISK: Do not proceed without a qualified technician.",
    codes: "Error codes",
    code: "Code",
    meaning: "Meaning",
    empty: "This manual has no sections.",
    cause: "Possible cause",
    remedy: "Remedy",
    pageNote: "Page numbers refer to the original manual",
  },
  de: {
    superseded: "Diese Revision ist ersetzt worden; verwenden Sie die aktuelle Revision auf der Produktseite.",
    manual: "Betriebsanleitung",
    revision: "Revision",
    published: "Veröffentlicht",
    approved: "Herstellerfreigabe",
    page: "Seite",
    risk: "RISIKO: Nicht ohne Fachkraft fortfahren.",
    codes: "Fehlercodes",
    code: "Code",
    meaning: "Bedeutung",
    empty: "Diese Anleitung enthält keine Abschnitte.",
    cause: "Mögliche Ursache",
    remedy: "Abhilfe",
    pageNote: "Die Seitenzahlen beziehen sich auf die Originalbetriebsanleitung",
  },
  fr: {
    superseded: "Cette révision n’est plus valable ; utilisez la dernière révision sur la page du produit.",
    manual: "Notice d’instructions",
    revision: "Révision",
    published: "Date de publication",
    approved: "Approbation du fabricant",
    page: "Page",
    risk: "RISQUE : n’intervenez pas sans technicien qualifié.",
    codes: "Codes d’erreur",
    code: "Code",
    meaning: "Signification",
    empty: "Cette notice ne contient aucun chapitre.",
    cause: "Cause possible",
    remedy: "Solution",
    pageNote: "Les numéros de page renvoient à la notice originale",
  },
  it: {
    superseded: "Questa revisione non è più valida; usare l’ultima revisione nella pagina del prodotto.",
    manual: "Istruzioni per l’uso",
    revision: "Revisione",
    published: "Data di pubblicazione",
    approved: "Approvazione del fabbricante",
    page: "Pagina",
    risk: "RISCHIO: non procedere senza un tecnico qualificato.",
    codes: "Codici di errore",
    code: "Codice",
    meaning: "Significato",
    empty: "Questo manuale non contiene sezioni.",
    cause: "Possibile causa",
    remedy: "Rimedio",
    pageNote: "I numeri di pagina si riferiscono alle istruzioni originali",
  },
  es: {
    superseded: "Esta revisión ya no es válida; use la última revisión de la página del producto.",
    manual: "Manual de instrucciones",
    revision: "Revisión",
    published: "Fecha de publicación",
    approved: "Aprobación del fabricante",
    page: "Página",
    risk: "RIESGO: no continúe sin un técnico cualificado.",
    codes: "Códigos de error",
    code: "Código",
    meaning: "Significado",
    empty: "Este manual no contiene apartados.",
    cause: "Causa posible",
    remedy: "Solución",
    pageNote: "Los números de página corresponden al manual original",
  },
  ar: {
    superseded: "هذه المراجعة لم تعد سارية؛ استخدم أحدث مراجعة في صفحة المنتج.",
    manual: "دليل التشغيل",
    revision: "المراجعة",
    published: "تاريخ النشر",
    approved: "اعتماد الشركة المصنّعة",
    page: "صفحة",
    risk: "مخاطر: لا تنفّذ أي عمل من دون فني مؤهل.",
    codes: "رموز الخطأ",
    code: "الرمز",
    meaning: "المعنى",
    empty: "لا يحتوي هذا الدليل على أقسام.",
    cause: "السبب المحتمل",
    remedy: "الحل",
    pageNote: "أرقام الصفحات تشير إلى الدليل الأصلي",
  },
};

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Yalnızca http(s) bağlantısı; "#" ve diğer şemalar (javascript: vb.) bağlantı sayılmaz. */
export function safeHttpUrl(u: string | null): string | null {
  if (!u) return null;
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : null;
  } catch {
    return null;
  }
}

export function exportFileName(slug: string, m: Pick<ExportManual, "locale" | "revision">): string {
  const rev = m.revision.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "rev";
  return `${slug}-${m.locale}-${rev}.html`;
}

export function renderManualHtml(m: ExportManual): string {
  const t = L[m.locale];
  const pdf = m.pdfDosya && /^[\w.-]+\.pdf$/.test(m.pdfDosya) ? m.pdfDosya : safeHttpUrl(m.pdfUrl);
  const sections = m.chunks
    .map((c, i) => {
      // İşlemenin böldüğü bölüm ("Temizlik (part 2)") tek başlık altında akar; sayfası değiştiyse yazılır.
      const baslik = c.sectionTitle.replace(DEVAM, "");
      const onceki = m.chunks[i - 1];
      const devam = baslik !== c.sectionTitle && onceki?.sectionTitle.replace(DEVAM, "") === baslik;
      const ust = devam
        ? onceki.pageStart === c.pageStart ? "" : `<p class="devam">${esc(t.page)} ${c.pageStart}</p>\n`
        : `<h2>${esc(baslik || "—")} <small>${esc(t.page)} ${c.pageStart}</small></h2>\n`;
      const paras = c.content
        .split(/\n{2,}/)
        .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
        .join("\n");
      const warn = c.isRisk ? `<p class="uyari" role="alert">${esc(t.risk)}</p>\n` : "";
      return `<section class="${c.isRisk ? "risk" : ""}">\n${ust}${warn}${paras}\n</section>`;
    })
    .join("\n");
  const rows = m.errorCodes
    .map((e) => `<tr><td>${esc(e.code)}</td><td>${[esc(e.meaning ?? ""), e.cause && `${esc(t.cause)}: ${esc(e.cause)}`, e.remedy && `${esc(t.remedy)}: ${esc(e.remedy)}`].filter(Boolean).join("<br>").replace(/\n/g, "<br>")}</td><td>${e.page ?? ""}</td></tr>`)
    .join("\n");
  const codes = m.errorCodes.length
    ? `<section><h2>${esc(t.codes)}</h2><table><thead><tr><th>${esc(t.code)}</th><th>${esc(t.meaning)}</th><th>${esc(t.page)}</th></tr></thead><tbody>\n${rows}\n</tbody></table></section>`
    : "";
  const meta =
    `${esc(t.manual)} · ${esc(t.revision)}: ${esc(m.revision)}` +
    (m.publishedAt ? ` · ${esc(t.published)}: ${esc(m.publishedAt)}` : "") +
    (m.approvedBy ? ` · ${esc(t.approved)}: ${esc(m.approvedBy)}` : "") +
    (m.approvedAt ? ` (${esc(m.approvedAt.slice(0, 10))})` : "") +
    (pdf ? ` · <a href="${esc(pdf)}">PDF</a>` : "");
  return `<!doctype html>
<html lang="${m.locale}" dir="${yon(m.locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.productName)} ${esc(m.model)} — ${esc(t.manual)} (${esc(m.revision)})</title>
<style>
body{font:16px/1.55 system-ui,sans-serif;max-width:48rem;margin:0 auto;padding:1rem;color:#111;overflow-wrap:anywhere}
h1{font-size:1.6rem;margin:.2rem 0}h2{font-size:1.15rem;margin:1.6rem 0 .4rem}h2 small{font-weight:400;color:#555;font-size:.8rem}
.devam{color:#555;font-size:.8rem}
.meta{color:#444;font-size:.9rem;border-bottom:1px solid #ccc;padding-bottom:.8rem}
section.risk{border-inline-start:4px solid #b00020;padding-inline-start:.8rem;background:#fff5f5}
.uyari{color:#b00020;font-weight:700}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:.3rem .5rem;text-align:start}
@page{size:A4;margin:16mm 16mm 18mm}
@media print{body{max-width:none;padding:0;font-size:11pt}h2{break-after:avoid}.uyari{break-after:avoid}p{orphans:3;widows:3}tr{break-inside:avoid}}
</style>
</head>
<body>
<header>
<p>${esc(m.companyName)}</p>
<h1>${esc(m.productName)} ${esc(m.model)}</h1>
${m.source ? `<p><strong>${esc(CEVIRI_IBARESI[m.locale])}</strong> (${esc(m.source.locale.toUpperCase())}, ${esc(m.source.revision)}). ${esc(t.pageNote)}.</p>
` : ""}<p class="meta">${meta}</p>
${m.superseded ? `<p class="uyari" role="alert">${esc(t.superseded)}</p>
` : ""}</header>
<main>
${sections || `<p>${esc(t.empty)}</p>`}
${codes}
</main>
</body>
</html>
`;
}
