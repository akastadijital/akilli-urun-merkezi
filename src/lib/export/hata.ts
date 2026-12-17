// Sahip: A. /api/export hata cevabı. Ürün sayfasındaki bağlantılar (PDF, güvenlik föyü, HTML indir) tarayıcıda açılır:
// hata olunca son kullanıcı ham JSON ({"error":"unavailable"}) görmesin; kendi dilinde kısa sayfa ve ürün sayfasına dönüş.
// Tarayıcı dışı istemci (fetch, hizmet çalışanı, test) JSON almaya devam eder. Kişisel veri yok; sayfa dizinlenmez.
import type { Locale } from "@/lib/types";

export type ExportHataKodu = "not_found" | "pdf_not_available" | "rate_limited" | "unavailable";

type Metin = { baslik: string; metin: string; geri: string };

// Her hata sayfasında kılavuza erişim yok: acil durumda ilk iş makineyi durdurmaktır, servisi aramak değil (çeviri denetimi).
const METIN: Record<Locale, { yok: Metin; sinir: Metin; gecici: Metin; acil: string }> = {
  tr: {
    yok: {
      baslik: "Kılavuz dosyası bulunamadı",
      metin: "Ürün sayfasına dönüp tekrar deneyin. Sorun sürerse yetkili servise başvurun.",
      geri: "Ürün sayfasına dön",
    },
    sinir: {
      baslik: "Çok fazla istek",
      metin: "Birkaç dakika sonra tekrar deneyin. Bu sırada makinede basılı kılavuz varsa onu kullanabilirsiniz.",
      geri: "Ürün sayfasına dön",
    },
    gecici: {
      baslik: "Kılavuz şu an açılamıyor",
      metin:
        "Teknik bir sorun var. Biraz sonra tekrar deneyin; bu sırada makinede basılı kılavuz varsa onu kullanabilirsiniz. Sorun sürerse yetkili servise başvurun.",
      geri: "Ürün sayfasına dön",
    },
    acil: "Acil bir tehlike varsa makineyi acil durdurma butonuyla durdurun.",
  },
  en: {
    yok: {
      baslik: "Manual file not found",
      metin: "Go back to the product page and try again. If the problem continues, contact an authorized service.",
      geri: "Back to the product page",
    },
    sinir: {
      baslik: "Too many requests",
      metin: "Please try again in a few minutes. Meanwhile, if a printed manual is available on the machine, you can use it.",
      geri: "Back to the product page",
    },
    gecici: {
      baslik: "The manual cannot be opened right now",
      metin:
        "There is a technical problem. Please try again a little later; meanwhile, if a printed manual is available on the machine, you can use it. If the problem continues, contact an authorized service.",
      geri: "Back to the product page",
    },
    acil: "If there is immediate danger, stop the machine with the emergency stop button.",
  },
  de: {
    yok: {
      baslik: "Datei der Betriebsanleitung nicht gefunden",
      metin: "Kehren Sie zur Produktseite zurück und versuchen Sie es erneut. Wenn das Problem weiterhin besteht, wenden Sie sich an den autorisierten Service.",
      geri: "Zurück zur Produktseite",
    },
    sinir: {
      baslik: "Zu viele Anfragen",
      metin:
        "Bitte versuchen Sie es in einigen Minuten erneut. Falls an der Maschine eine gedruckte Betriebsanleitung vorhanden ist, können Sie in der Zwischenzeit diese verwenden.",
      geri: "Zurück zur Produktseite",
    },
    gecici: {
      baslik: "Die Betriebsanleitung kann gerade nicht geöffnet werden",
      metin:
        "Es gibt ein technisches Problem. Bitte versuchen Sie es etwas später erneut; falls an der Maschine eine gedruckte Betriebsanleitung vorhanden ist, können Sie in der Zwischenzeit diese verwenden. Wenn das Problem weiterhin besteht, wenden Sie sich an den autorisierten Service.",
      geri: "Zurück zur Produktseite",
    },
    acil: "Bei unmittelbarer Gefahr stoppen Sie die Maschine mit dem Not-Halt-Taster.",
  },
};

const tur = (kod: ExportHataKodu) => (kod === "rate_limited" ? "sinir" : kod === "unavailable" ? "gecici" : "yok");

/** Tarayıcıda gezinme mi (adres çubuğu/bağlantı)? Accept başlığında text/html yoksa (fetch varsayılanı) JSON. */
export const tarayicidan = (request: Request) => (request.headers.get("accept") ?? "").includes("text/html");

/** Hata durumuna göre başlıklar: hiçbir hata önbelleğe alınmaz; 503 ve 429'da Retry-After. */
export function hataBasliklari(durum: number): Record<string, string> {
  const ek: Record<string, string> = { "Cache-Control": "no-store" };
  if (durum === 503) ek["Retry-After"] = "30";
  if (durum === 429) ek["Retry-After"] = "600";
  return ek;
}

/**
 * Betiksiz, dizinlenmeyen tek dosyalık kısa hata sayfası. Metinler güvenilir sabitlerdir (kullanıcı girdisi değil);
 * `paragraflar` HTML olarak yazılır.
 */
export function hataSayfasi(durum: number, lang: string, baslik: string, paragraflar: string[]): Response {
  const html =
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${baslik}</title></head>` +
    `<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;line-height:1.5;overflow-wrap:anywhere">` +
    `<h1 style="font-size:1.4rem">${baslik}</h1>${paragraflar.map((x) => `<p>${x}</p>`).join("")}</body></html>`;
  return new Response(html, {
    status: durum,
    headers: {
      ...hataBasliklari(durum),
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}

/**
 * Hata cevabı: tarayıcıya dilinde HTML, diğerlerine JSON. `slug` doğrulanmış olmalı (yalnızca [a-z0-9-]).
 * 503 ve 429'da Retry-After; hiçbir hata önbelleğe alınmaz.
 */
export function exportHatasi(request: Request, durum: number, kod: ExportHataKodu, locale: Locale, slug: string): Response {
  if (!tarayicidan(request)) return Response.json({ error: kod }, { status: durum, headers: hataBasliklari(durum) });
  const m = METIN[locale][tur(kod)];
  return hataSayfasi(durum, locale, m.baslik, [m.metin, `<strong>${METIN[locale].acil}</strong>`, `<a href="/p/${slug}">${m.geri}</a>`]);
}

/**
 * Ürün sayfasına yönlendiren uçlar (GS1 Digital Link) veritabanına ulaşamayınca: gövdesiz 500 yerine 503 ve kılavuz
 * metniyle aynı "şu an açılamıyor" sayfası (ürün bilinmediği için geri bağlantısız). Tarayıcı dışındakine JSON.
 */
export function geciciHata(request: Request, locale: Locale): Response {
  if (!tarayicidan(request)) return Response.json({ error: "unavailable" }, { status: 503, headers: hataBasliklari(503) });
  const m = METIN[locale].gecici;
  return hataSayfasi(503, locale, m.baslik, [m.metin, `<strong>${METIN[locale].acil}</strong>`]);
}
