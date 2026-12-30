// Sahip: A. Teslim paketi (saf): firmanın yayındaki bütün kılavuzları, sunucu gerektirmeyen bir site olarak. Müşteri hizmeti
// bıraksa da zip'i kendi alan adına koyar ve basılı QR'lar (/p/<ürün>, /c/<firma>) aynı adreste açılmaya devam eder.
import { esc, renderManualHtml, safeHttpUrl, type ExportManual } from "@/lib/export/html";
import { renderSafetySheetHtml } from "@/lib/export/guvenlik";
import { dict, dilAdi, sayfaDilleri, yon } from "@/lib/i18n";

export interface TeslimKilavuzu {
  m: ExportManual;
  /** Kendi depomuzdaki PDF; null: dosya yok (adres varsa o yazılır) */
  pdf: Uint8Array | null;
}
export interface TeslimUrunu {
  slug: string;
  ad: string;
  model: string;
  kilavuzlar: TeslimKilavuzu[];
  model3d: Uint8Array | null;
  /** Uyum dosyası (HTML); yoksa pakete girmez */
  uyum?: string;
  /** Kalıcı adres yoksa null: açılmayan QR müşterinin eline geçmez. */
  qr: Uint8Array | null;
}
export interface TeslimFirmasi {
  slug: string;
  ad: string;
  whatsapp: string | null;
  eposta: string | null;
  /** QR'ların taşıdığı kök adres; yoksa null */
  kok: string | null;
}

const STIL =
  "body{font:16px/1.55 system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:1rem;color:#111;overflow-wrap:anywhere}h1{font-size:1.5rem;margin:.2rem 0 1rem}h2{font-size:1.1rem;margin:1.5rem 0 .3rem}ul{list-style:none;padding:0;margin:0}li{border-top:1px solid #ddd}li a{display:flex;align-items:center;min-height:44px;color:#0b4f8a}.alt{color:#555;font-size:.85rem}";
const sayfa = (dil: string, baslik: string, govde: string) =>
  `<!doctype html>\n<html lang="${dil}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(baslik)}</title>\n<style>${STIL}</style>\n</head>\n<body>\n${govde}\n</body>\n</html>\n`;

const parca = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "x";

/** Dosya adı → içerik. Yayında olmayan ya da onaysız kılavuz bu işleve hiç gelmez (createSupabaseExportStore). */
export function teslimDosyalari(f: TeslimFirmasi, urunler: TeslimUrunu[], tarih: string): Record<string, Uint8Array> {
  const d: Record<string, Uint8Array> = {};
  const yaz = (yol: string, icerik: string | Uint8Array) => {
    if (d[yol]) throw new Error(`iki dosya aynı adı alıyor: ${yol}`);
    d[yol] = typeof icerik === "string" ? new TextEncoder().encode(icerik) : icerik;
  };
  const iletisim = [
    f.whatsapp && `<li><a href="https://wa.me/${f.whatsapp.replace(/\D/g, "")}">WhatsApp +${esc(f.whatsapp.replace(/\D/g, ""))}</a></li>`,
    f.eposta && `<li><a href="mailto:${esc(encodeURI(f.eposta))}">${esc(f.eposta)}</a></li>`,
  ].filter(Boolean).join("\n");

  for (const u of urunler) {
    const kok = `p/${u.slug}`;
    const satirlar = (guncel: boolean) =>
      [...u.kilavuzlar]
        .filter((k) => !k.m.superseded === guncel)
        .sort((a, b) => sayfaDilleri.indexOf(a.m.locale) - sayfaDilleri.indexOf(b.m.locale) || (b.m.publishedAt ?? "").localeCompare(a.m.publishedAt ?? ""));
    const bolum = ({ m, pdf }: TeslimKilavuzu): string => {
      const t = dict[m.locale];
      let on = m.superseded ? `onceki-${parca(m.revision)}-` : "";
      // "Rev. 1" ile "Rev 1" aynı dosya adına düşer; ikincisi ezilmez.
      for (let n = 2; d[`${kok}/${on}${m.locale}.html`]; n++) on = `onceki-${parca(m.revision)}-${n}-`;
      const pdfAdi = pdf ? `${on}${m.locale}.pdf` : null;
      yaz(`${kok}/${on}${m.locale}.html`, renderManualHtml({ ...m, pdfDosya: pdfAdi }));
      if (pdf && pdfAdi) yaz(`${kok}/${pdfAdi}`, pdf);
      const pdfAdres = pdfAdi ?? safeHttpUrl(m.pdfUrl);
      const foy = !m.superseded && m.chunks.some((c) => c.isRisk) ? `${m.locale}-guvenlik.html` : null;
      if (foy) yaz(`${kok}/${foy}`, renderSafetySheetHtml(m, f.kok ? `${f.kok}/p/${u.slug}` : null));
      return `<section lang="${m.locale}" dir="${yon(m.locale)}">\n<h2>${esc(dilAdi(m.locale, m.locale))} <span class="alt">${esc(m.revision)}</span></h2>\n<ul>\n<li><a href="${on}${m.locale}.html">${esc(t.manual)}</a></li>\n${pdfAdres ? `<li><a href="${esc(pdfAdres)}">${esc(t.manual)} (PDF)</a></li>\n` : ""}${foy ? `<li><a href="${foy}">${esc(t.safetySheet)}</a></li>\n` : ""}</ul>\n</section>`;
    };
    const guncel = satirlar(true).map(bolum).join("\n");
    const eski = satirlar(false).map(bolum).join("\n");
    const ilk = satirlar(true)[0]?.m.locale ?? "en";
    yaz(
      `${kok}/index.html`,
      sayfa(ilk, `${u.ad} ${u.model}`, `<p><a href="../../c/${f.slug}/index.html">${esc(f.ad)}</a></p>\n<h1>${esc(u.ad)} ${esc(u.model)}</h1>\n${guncel}\n${eski ? `<details>\n<summary>${esc(dict[ilk].previousRevisions)}</summary>\n${eski}\n</details>\n` : ""}${iletisim ? `<ul style="margin-top:2rem">\n${iletisim}\n</ul>` : ""}`),
    );
    if (u.qr) yaz(`qr/${u.slug}.png`, u.qr);
    if (u.uyum) yaz(`uyum/${u.slug}.html`, u.uyum);
    if (u.model3d) yaz(`3d/${u.slug}.glb`, u.model3d);
  }
  const liste = (on: string) =>
    sayfa("tr", f.ad, `<h1>${esc(f.ad)}</h1>\n<ul>\n${urunler.map((u) => `<li><a href="${on}p/${u.slug}/index.html">${esc(u.ad)} ${esc(u.model)}</a></li>`).join("\n")}\n</ul>\n${iletisim ? `<ul style="margin-top:2rem">\n${iletisim}\n</ul>` : ""}`);
  yaz("index.html", liste(""));
  yaz(`c/${f.slug}/index.html`, liste("../../"));
  yaz(
    "OKU-BENI.txt",
    [
      `${f.ad}: ürün kılavuzları teslim paketi (${tarih})`,
      "",
      "İçindekiler",
      "  index.html           ürün listesi",
      "  p/<ürün>/            ürünün kılavuzları (HTML, PDF), güvenlik föyü ve önceki revizyonları",
      "  c/<firma>/           firma QR'ının açtığı liste",
      ...(f.kok ? ["  qr/                  ürün QR etiketleri (PNG)"] : []),
      "  3d/                  3D modeller (GLB)",
      ...(urunler.some((u) => u.uyum) ? ["  uyum/                2023/1230 uyum dosyaları (sizin kaydınız için; web sunucusuna koymayın)"] : []),
      "",
      "Kendi sunucunuza koymak",
      "  uyum/ dışındaki klasör ve dosyaları web sunucusunun köküne kopyalayın. Veritabanı ya da program gerekmez.",
      f.kok
        ? `  Basılı QR'lar ${f.kok}/p/<ürün> adresini açar. Etiketler yalnızca bu alan adı yeni sunucuya yönlendirilirse çalışmaya devam eder.`
        : "  Kalıcı adres henüz tanımlı olmadığı için QR etiketleri bu pakette yok.",
      "",
      "Yapay zekâ asistanı, 3D görüntüleyici ve ölçüm sunucu hizmetidir; bu pakette yoktur.",
      "",
    ].join("\r\n"),
  );
  return d;
}
