// Panel penceresinde gezinme yardımcıları. Ürün/firma/demo sayfaları (müşterinin gördüğü sayfalar) panelin
// menüsünü taşımaz; panelde açıldıklarında sol üste "Panele dön" düğmesi eklenir. Herkese açık site değişmez.

export const PANELE_DON_ID = "aum-panele-don";

/**
 * true: adres panelin yerel sunucusunda (aynı köken). Panel penceresi yalnızca bunları yükler; başka her adres (bağlantı,
 * yeni pencere ya da sunucu yönlendirmesi, ör. /api/export?format=pdf → üreticinin sitesi) sistem tarayıcısında açılır:
 * dış sayfa yetki başlığı eklenen panel penceresinde çalışmasın.
 */
export function yerelAdres(url: string, adres: string): boolean {
  try {
    return new URL(url).origin === new URL(adres).origin;
  } catch {
    return false;
  }
}

/** true: adres yerel sunucuda ve /admin dışında (ör. /p/<ürün>, /c/<firma>, /demo/...). */
export function panelDisiSayfa(url: string, adres: string): boolean {
  let u: URL;
  let kok: URL;
  try {
    u = new URL(url);
    kok = new URL(adres);
  } catch {
    return false;
  }
  if (u.origin !== kok.origin) return false;
  return !(u.pathname === "/admin" || u.pathname.startsWith("/admin/"));
}

/** PDF'e dökülebilecek tek sayfa: panelin yazdırılabilir kılavuz çevirisi. Başka yol (başka köken, `..`, parça) reddedilir. */
export function pdfYolu(yol: unknown): yol is string {
  return typeof yol === "string" && /^\/admin\/firmalar\/[a-z0-9][a-z0-9-]{0,79}\/ceviri\/[a-z0-9][a-z0-9-]{0,79}\/baski\?kaynak=[a-z]{2}&dil=[a-z]{2}$/.test(yol);
}

/** Sayfaya düğmeyi ekler (zaten varsa dokunmaz). Geri gidilecek yer yoksa Firmalar açılır. */
export const PANELE_DON_EKLE = `(() => {
  if (document.getElementById(${JSON.stringify(PANELE_DON_ID)})) return;
  const b = document.createElement("button");
  b.id = ${JSON.stringify(PANELE_DON_ID)};
  b.type = "button";
  b.textContent = "\u2190 Panele dön";
  b.title = "Panele dön (Alt + Sol ok)";
  b.style.cssText = "position:fixed;top:12px;left:12px;z-index:2147483647;padding:10px 16px;border-radius:8px;" +
    "border:1px solid #f59e0b;background:#111827;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer;" +
    "box-shadow:0 2px 10px rgba(0,0,0,.35)";
  b.addEventListener("click", () => {
    if (history.length > 1) history.back();
    else location.assign("/admin/firmalar");
  });
  document.body.appendChild(b);
})()`;

/** Panel sayfasına (istemci tarafı gezinmeyle) dönülünce düğmeyi kaldırır. */
export const PANELE_DON_KALDIR = `document.getElementById(${JSON.stringify(PANELE_DON_ID)})?.remove()`;
