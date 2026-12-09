// Sahip: A. GS1 GTIN (8/12/13/14 hane) doğrulama ve GS1 Digital Link adresi.
// Kalıcı QR adresimiz /p/<slug>; GS1 Digital Link /01/<GTIN14> adresi ona yönlendirir (kasa, depo, ERP okuyucuları için).

/** Yalnızca rakam, 8/12/13/14 hane ve doğru sağlama basamağı. */
export function gtinGecerli(girdi: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(girdi)) return false;
  const r = girdi.split("").map(Number);
  const son = r.pop() as number;
  let toplam = 0;
  r.reverse().forEach((d, i) => (toplam += d * (i % 2 === 0 ? 3 : 1)));
  return (10 - (toplam % 10)) % 10 === son;
}

/** Geçerli GTIN'i 14 haneye soldan sıfırla tamamlar; geçersizse null. */
export function gtin14(girdi: string): string | null {
  const g = girdi.trim().replace(/[\s-]/g, "");
  return gtinGecerli(g) ? g.padStart(14, "0") : null;
}

/** Seri no (AI 21): GS1 en çok 20 karakter; adrese yazılacağı için güvenli karakterlerle sınırlı. */
export function seriGecerli(s: string): boolean {
  return /^[A-Za-z0-9._-]{1,20}$/.test(s);
}

/** https://alan/01/<gtin14>[/21/<seri>] */
export function digitalLinkAdresi(kok: string, gtin: string, seri?: string): string | null {
  const g = gtin14(gtin);
  if (!g) return null;
  if (seri !== undefined && !seriGecerli(seri)) return null;
  return `${kok.replace(/\/+$/, "")}/01/${g}${seri ? `/21/${seri}` : ""}`;
}
