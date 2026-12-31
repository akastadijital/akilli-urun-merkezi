// Sahip: B. /admin için HTTP Basic Auth denetimi (src/proxy.ts kullanır).
// ADMIN_KULLANICI ve ADMIN_PAROLA tanımlı değilse panel tamamen kapalıdır (404): varsayılan güvenli.

export type YetkiSonucu = "kapali" | "izin" | "red";

/** Uzunluğu ve içeriği sızdırmadan karşılaştırır (zamanlama saldırısına karşı). */
function esit(a: string, b: string): boolean {
  const n = Math.max(a.length, b.length);
  let fark = a.length ^ b.length;
  for (let i = 0; i < n; i++) fark |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return fark === 0;
}

export function adminYetkisi(
  authorization: string | null,
  kullanici: string | undefined,
  parola: string | undefined,
): YetkiSonucu {
  if (!kullanici || !parola) return "kapali";
  if (!authorization?.startsWith("Basic ")) return "red";
  let cozulen: string;
  try {
    cozulen = new TextDecoder().decode(Uint8Array.from(atob(authorization.slice(6).trim()), (c) => c.charCodeAt(0)));
  } catch {
    return "red";
  }
  const ayrac = cozulen.indexOf(":");
  if (ayrac < 0) return "red";
  // İkisi de her zaman karşılaştırılır; kısa devre yok.
  const k = esit(cozulen.slice(0, ayrac), kullanici);
  const p = esit(cozulen.slice(ayrac + 1), parola);
  return k && p ? "izin" : "red";
}

/** Panel rotası yetkiyi kendisi de denetler (proxy atlansa bile). null = izinli; değilse dönülecek yanıt. */
export function rotaEngeli(istek: Request): Response | null {
  const yetki = adminYetkisi(istek.headers.get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki === "izin") return null;
  const basliklar: Record<string, string> = { "Cache-Control": "no-store" };
  if (yetki === "red") basliklar["WWW-Authenticate"] = 'Basic realm="admin", charset="UTF-8"';
  return new Response(null, { status: yetki === "kapali" ? 404 : 401, headers: basliklar });
}
