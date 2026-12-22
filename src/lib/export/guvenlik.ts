// Sahip: A. Güvenlik föyü (2023/1230): onaylı kılavuzun riskli işaretli bölümlerinden baskıya hazır, tek dosyalık föy.
// Makinenin yanına asılır / basılı verilir; tam kılavuzun yerine geçmez, ona QR adresiyle bağlanır.
// Metin ÜRETİLMEZ ve KISALTILMAZ: yalnızca onaylı parçaların kendi metni (risk bilgisi kesilmez). Betik yok, dış kaynak yok.
import { esc, safeHttpUrl, type ExportManual } from "./html";
import { yon } from "@/lib/i18n";
import { DEVAM } from "@/lib/manual/okuyucu";
import type { SayfaDili } from "@/lib/types";

const T: Record<
  SayfaDili,
  {
    title: string;
    general: string;
    revision: string;
    approved: string;
    page: string;
    none: string;
    notReplace: string;
    full: string;
    superseded: string;
  }
> = {
  tr: {
    title: "Temel güvenlik bilgileri",
    general:
      "Bakım, temizlik veya arıza gidermeden önce makineyi durdurun ve enerjisini kilitleyin (LOTO). Elektrik, basınç, sıcak yüzey, hareketli parça ve emniyet donanımı işlerini yalnızca yetkili teknisyen yapar. Emniyet donanımlarını asla devre dışı bırakmayın.",
    revision: "Kılavuz revizyonu",
    approved: "Üretici onayı",
    page: "Kılavuz sayfası",
    none: "Kılavuzda risk olarak işaretlenmiş bölüm yok. Tam kılavuzdaki uyarılara uyun.",
    notReplace: "Bu föy kılavuzun yerine geçmez; kılavuzdaki riskli bölümlerin onaylı metnini içerir.",
    full: "Tam kılavuz, güncel revizyon ve servis asistanı",
    superseded: "Bu föy geçersiz bir revizyona aittir; güncel föyü ürün sayfasından alın.",
  },
  en: {
    title: "Essential safety information",
    general:
      "Before maintenance, cleaning or troubleshooting, stop the machine and lock out its energy (LOTO). Work on electricity, pressure, hot surfaces, moving parts and safety devices must only be done by a qualified technician. Never disable safety devices.",
    revision: "Manual revision",
    approved: "Manufacturer approval",
    page: "Manual page",
    none: "No section of the manual is marked as a risk. Follow the warnings in the full manual.",
    notReplace: "This sheet does not replace the manual; it contains the approved text of the manual's risk sections.",
    full: "Full manual, current revision and service assistant",
    superseded: "This sheet belongs to a superseded revision; get the current sheet from the product page.",
  },
  de: {
    title: "Grundlegende Sicherheitsinformationen",
    general:
      "Vor Wartung, Reinigung oder Störungsbehebung die Maschine stoppen und die Energie sperren (LOTO). Arbeiten an Elektrik, Druck, heißen Oberflächen, beweglichen Teilen und Sicherheitseinrichtungen nur durch eine Fachkraft. Sicherheitseinrichtungen niemals deaktivieren.",
    revision: "Revision der Anleitung",
    approved: "Herstellerfreigabe",
    page: "Seite der Anleitung",
    none: "In der Anleitung ist kein Abschnitt als Risiko gekennzeichnet. Beachten Sie die Warnhinweise der vollständigen Anleitung.",
    notReplace: "Dieses Blatt ersetzt nicht die Betriebsanleitung; es enthält den freigegebenen Text ihrer Risikoabschnitte.",
    full: "Vollständige Anleitung, aktuelle Revision und Service-Assistent",
    superseded: "Dieses Blatt gehört zu einer ersetzten Revision; das aktuelle Blatt finden Sie auf der Produktseite.",
  },
  fr: {
    title: "Informations de sécurité essentielles",
    general:
      "Avant toute maintenance, tout nettoyage ou tout dépannage, arrêtez la machine et consignez ses énergies (LOTO). Les interventions sur l’électricité, la pression, les surfaces chaudes, les pièces en mouvement et les dispositifs de sécurité sont réservées à un technicien qualifié. Ne neutralisez jamais les dispositifs de sécurité.",
    revision: "Révision de la notice",
    approved: "Approbation du fabricant",
    page: "Page de la notice",
    none: "Aucun chapitre de la notice n’est signalé comme risque. Respectez les avertissements de la notice complète.",
    notReplace: "Cette fiche ne remplace pas la notice ; elle contient le texte approuvé de ses chapitres à risque.",
    full: "Notice complète, révision en vigueur et assistant de service",
    superseded: "Cette fiche appartient à une révision qui n’est plus valable ; prenez la fiche à jour sur la page du produit.",
  },
  it: {
    title: "Informazioni essenziali di sicurezza",
    general:
      "Prima di manutenzione, pulizia o ricerca guasti, arrestare la macchina e bloccarne le fonti di energia (LOTO). Gli interventi su elettricità, pressione, superfici calde, parti in movimento e dispositivi di sicurezza sono riservati a un tecnico qualificato. Non disattivare mai i dispositivi di sicurezza.",
    revision: "Revisione del manuale",
    approved: "Approvazione del fabbricante",
    page: "Pagina del manuale",
    none: "Nessuna sezione del manuale è contrassegnata come rischio. Rispettare le avvertenze del manuale completo.",
    notReplace: "Questa scheda non sostituisce il manuale; contiene il testo approvato delle sue sezioni a rischio.",
    full: "Manuale completo, revisione attuale e assistente di servizio",
    superseded: "Questa scheda appartiene a una revisione non più valida; prendere la scheda attuale dalla pagina del prodotto.",
  },
  es: {
    title: "Información de seguridad esencial",
    general:
      "Antes del mantenimiento, la limpieza o la solución de averías, pare la máquina y bloquee sus fuentes de energía (LOTO). Los trabajos en electricidad, presión, superficies calientes, piezas en movimiento y dispositivos de seguridad solo debe realizarlos un técnico cualificado. No anule nunca los dispositivos de seguridad.",
    revision: "Revisión del manual",
    approved: "Aprobación del fabricante",
    page: "Página del manual",
    none: "Ningún apartado del manual está marcado como riesgo. Respete las advertencias del manual completo.",
    notReplace: "Esta hoja no sustituye al manual; contiene el texto aprobado de sus apartados de riesgo.",
    full: "Manual completo, revisión vigente y asistente de servicio",
    superseded: "Esta hoja pertenece a una revisión que ya no es válida; obtenga la hoja actual en la página del producto.",
  },
  ar: {
    title: "معلومات السلامة الأساسية",
    general:
      "قبل الصيانة أو التنظيف أو إصلاح الأعطال، أوقف الآلة واعزل مصادر طاقتها مع القفل (LOTO). يجب ألا يقوم بأعمال الكهرباء والضغط والأسطح الساخنة والأجزاء المتحركة وتجهيزات السلامة إلا فني مؤهل. لا تعطّل تجهيزات السلامة أبدًا.",
    revision: "مراجعة الدليل",
    approved: "اعتماد الشركة المصنّعة",
    page: "صفحة الدليل",
    none: "لا يوجد في الدليل قسم مصنّف كخطر. التزم بتحذيرات الدليل الكامل.",
    notReplace: "هذه الورقة لا تحل محل الدليل؛ فهي تحتوي على النص المعتمد لأقسام الخطر فيه.",
    full: "الدليل الكامل والمراجعة الحالية ومساعد الخدمة",
    superseded: "هذه الورقة تخص مراجعة لم تعد سارية؛ احصل على الورقة الحالية من صفحة المنتج.",
  },
};

/** İsteğin kökü; yerel/geri döngü adresiyse null. */
export function kaliciKok(u: URL): string | null {
  const h = u.hostname.toLowerCase();
  const yerel = h === "localhost" || h.endsWith(".localhost") || h === "[::1]" || h === "::1" || /^127\./.test(h) || h === "0.0.0.0";
  return yerel ? null : u.origin;
}

/** Föyde kaç riskli bölüm var (uyum denetimi ve testler için). */
export function riskliBolumSayisi(m: Pick<ExportManual, "chunks">): number {
  return m.chunks.filter((c) => c.isRisk).length;
}

/**
 * @param productUrl Ürünün kalıcı adresi (`/p/<slug>`, mutlak). http(s) değilse yazılmaz.
 */
export function renderSafetySheetHtml(m: ExportManual, productUrl: string | null): string {
  const t = T[m.locale];
  const url = safeHttpUrl(productUrl);
  // Parçalar store'dan sayfa + özgün sırayla gelir; devam parçası bölümün adını taşır, işlemenin "(part 2)" işareti basılmaz.
  const risky = m.chunks.filter((c) => c.isRisk);
  const items = risky
    .map((c) => {
      const paras = c.content
        .split(/\n{2,}/)
        .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
        .join("\n");
      return `<section>\n<h2>⚠ ${esc(c.sectionTitle.replace(DEVAM, "") || "—")} <small>${esc(t.page)} ${c.pageStart}</small></h2>\n${paras}\n</section>`;
    })
    .join("\n");
  const meta =
    `${esc(t.revision)}: ${esc(m.revision)}` +
    ` · ${esc(t.approved)}: ${esc(m.approvedBy)}` +
    (m.approvedAt ? ` (${esc(m.approvedAt.slice(0, 10))})` : "");
  return `<!doctype html>
<html lang="${m.locale}" dir="${yon(m.locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.productName)} ${esc(m.model)} — ${esc(t.title)} (${esc(m.revision)})</title>
<style>
@page{size:A4;margin:12mm}
body{font:14px/1.45 system-ui,sans-serif;max-width:48rem;margin:0 auto;padding:1rem;color:#111;overflow-wrap:anywhere}
header{border:3px solid #b00020;padding:.6rem .8rem;margin-bottom:.8rem}
h1{font-size:1.35rem;margin:.1rem 0;color:#b00020}h2{font-size:1rem;margin:.9rem 0 .2rem}h2 small{font-weight:400;color:#555;font-size:.75rem}
.genel{font-weight:600}.meta{color:#444;font-size:.8rem}.alt{border-top:1px solid #ccc;margin-top:1rem;padding-top:.5rem;font-size:.8rem;color:#333}
.uyari{color:#b00020;font-weight:700}p{margin:.2rem 0}
@media print{body{max-width:none;padding:0;font-size:10.5pt}section{break-inside:avoid}}
</style>
</head>
<body>
<header>
<p class="meta">${esc(m.companyName)} · ${esc(m.productName)} ${esc(m.model)}</p>
<h1>⚠ ${esc(t.title)}</h1>
<p class="genel">${esc(t.general)}</p>
<p class="meta">${meta}</p>
${m.superseded ? `<p class="uyari" role="alert">${esc(t.superseded)}</p>\n` : ""}</header>
<main>
${items || `<p>${esc(t.none)}</p>`}
</main>
<footer class="alt">
<p>${esc(t.notReplace)}</p>
${url ? `<p>${esc(t.full)}: <strong>${esc(url)}</strong></p>` : ""}
</footer>
</body>
</html>
`;
}
