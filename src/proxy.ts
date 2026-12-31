// ORTAK dosya: Next.js projede tek bir proxy (eski adıyla middleware) dosyasına izin verir.
// /admin (B) korumasını, /admin dışındaki (herkese açık) sunucu eylemlerinin gövde sınırını ve müşteri alan adını
// (qr.firma.com, src/lib/alan-adi.ts) yapar; başka yol
// eklenecekse matcher'a ekleyip dallandırın.
import { type NextRequest, NextResponse } from "next/server";
import { adminYetkisi } from "./app/admin/yetki";
import { alanAdiFirmasi, FIRMA_BASLIGI, yabanciAlan } from "./lib/alan-adi";
import { allowRequest, createRateLimiter, recentCount } from "./lib/ai/ratelimit";
import { istemciIp } from "./lib/hiz-siniri";

// Kaba kuvvet sınırı: yanlış kimlik bilgisi gönderen istemci (IP) 10 dakikada en çok 10 kez denemeli; sonrası 429.
// Bellek içi (örnek başına). Masaüstü uygulamasında kimlik bilgisi kabuktan otomatik gelir, etkilenmez.
const YANLIS_DENEME = createRateLimiter({ limit: 10, windowMs: 10 * 60_000 });
// İstemci önce platformun yazdığı başlıktan (cf-connecting-ip, x-vercel-forwarded-for, x-real-ip): istemci taklit
// edemez. Yalnızca x-forwarded-for'a bakılsaydı her denemede başlığı değiştiren kaba kuvvet sınırı aşardı.
const istemciAnahtari = (r: NextRequest) => {
  const ip = istemciIp(r.headers);
  return ip === "bilinmiyor" ? "yerel" : ip;
};

/**
 * Sunucu eylemi gövde sınırı (next.config.ts) panelin PDF yüklemesi için 60 MB ve geneldir. /admin dışında herkese
 * açık tek eylem üretici onay formu (`/onay/<jeton>`: ad, unvan, not ≤ 2000 karakter); 64 KB bol. Büyük gövde,
 * ayrıştırılmadan önce Content-Length ile reddedilir; uzunluğu bildirmeyen (chunked) eylem isteği kabul edilmez
 * (tarayıcı eylem isteğinde uzunluğu her zaman bildirir).
 */
export const AZAMI_ACIK_EYLEM = 64 * 1024;

function adminYolu(yol: string): boolean {
  return yol === "/admin" || yol.startsWith("/admin/");
}

/**
 * Next'in olası sunucu eylemi saydığı istek (server-action-request-meta): `Next-Action` başlıklı POST ya da başlıksız
 * multipart/urlencoded POST (betiksiz form). Başlıksız multipart gövde, eylem kimliği denetlenmeden önce 60 MB'a kadar
 * belleğe okunur; yalnızca başlığa bakılsaydı sınır başlık gönderilmeden atlatılırdı. Rota işleyicileri (/api) eylem
 * değildir, kendi sınırları vardır.
 */
function olasiEylem(request: NextRequest): boolean {
  if (request.method !== "POST") return false;
  const yol = request.nextUrl.pathname;
  if (adminYolu(yol) || yol === "/api" || yol.startsWith("/api/")) return false;
  if (request.headers.has("next-action")) return true;
  const tur = (request.headers.get("content-type") ?? "").toLowerCase();
  return tur.startsWith("multipart/form-data") || tur.startsWith("application/x-www-form-urlencoded");
}

const COK_DENEME = () =>
  new NextResponse("Çok fazla deneme", { status: 429, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
const YETKI_GEREKLI = () =>
  new NextResponse("Yetki gerekli", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="admin", charset="UTF-8"', "Cache-Control": "no-store" },
  });

/**
 * Parola kilidi: kilitli istemci doğru parolayı da denese 429 alır (kaba kuvvet sonuç vermesin); yanlış kimlik bilgisi
 * sayılır ve 401. Başlıksız ilk istek (tarayıcı henüz parola sormadı) sayılmaz. null = geç.
 */
function parolaKilidi(
  request: NextRequest,
  sonuc = adminYetkisi(request.headers.get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA),
): NextResponse | null {
  const anahtar = istemciAnahtari(request);
  if (recentCount(YANLIS_DENEME, anahtar) >= YANLIS_DENEME.limit) return COK_DENEME();
  if (sonuc !== "red") return null;
  if (request.headers.get("authorization")) allowRequest(YANLIS_DENEME, anahtar);
  return YETKI_GEREKLI();
}

/**
 * Müşterinin alan adında yalnızca o firma vardır: kök adres firma sayfası; panel, demo, taş showroom'u ve başka firmanın sayfası yok.
 * Panel eylemi bu adresten hiç çalışmaz: kimlik bilgisi sayılıp denetlendikten sonra uygulamaya geçirilmez.
 */
async function alanAdiKapisi(request: NextRequest, alan: string): Promise<NextResponse> {
  const firma = await alanAdiFirmasi(alan);
  if (!firma) return kapi(request);
  const yol = request.nextUrl.pathname;
  if (adminYolu(yol) || yol.startsWith("/demo/") || yol.startsWith("/tas/") || (yol.startsWith("/c/") && yol.replace(/\/$/, "") !== `/c/${firma}`))
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const engel = acikEylemKapisi(request);
  if (engel) return engel;
  const basliklar = new Headers(request.headers);
  basliklar.delete("authorization");
  // Ürünün bu firmanın olup olmadığına sayfa bakar (ürünü zaten okuyor).
  basliklar.set(FIRMA_BASLIGI, firma);
  if (yol === "/") {
    const hedef = request.nextUrl.clone();
    hedef.pathname = `/c/${firma}`;
    return NextResponse.rewrite(hedef, { request: { headers: basliklar } });
  }
  return NextResponse.next({ request: { headers: basliklar } });
}

export function proxy(request: NextRequest): NextResponse | Promise<NextResponse> {
  const alan = yabanciAlan(request.headers.get("host"));
  return alan ? alanAdiKapisi(request, alan) : kapi(request);
}

/** /admin dışındaki eylem isteğinin gövde sınırı ve parola kilidi. null = geç (eylem değilse de). */
function acikEylemKapisi(request: NextRequest): NextResponse | null {
  if (!olasiEylem(request)) return null;
  const ham = request.headers.get("content-length");
  const n = ham === null ? Number.NaN : Number(ham);
  if (!Number.isFinite(n)) return new NextResponse(null, { status: 411, headers: { "Cache-Control": "no-store" } });
  if (n > AZAMI_ACIK_EYLEM) return new NextResponse(null, { status: 413, headers: { "Cache-Control": "no-store" } });
  // Next eylemi yoldan değil kimliğinden bulur: panel eylemi /admin dışındaki bir yola da gönderilebilir ve eylem
  // kendi Basic Auth denetimini yapar. Kimlik bilgisi taşıyan bu istekler de kaba kuvvet kilidine tabi olsun.
  return request.headers.get("authorization") ? parolaKilidi(request) : null;
}

export function kapi(request: NextRequest): NextResponse {
  const engel = acikEylemKapisi(request);
  if (engel) return engel;
  if (adminYolu(request.nextUrl.pathname)) {
    const sonuc = adminYetkisi(
      request.headers.get("authorization"),
      process.env.ADMIN_KULLANICI,
      process.env.ADMIN_PAROLA,
    );
    // Parola tanımlı değilse panelin varlığı bile belli olmasın.
    if (sonuc === "kapali") return new NextResponse(null, { status: 404 });
    const kilit = parolaKilidi(request, sonuc);
    if (kilit) return kilit;
    const yanit = NextResponse.next();
    yanit.headers.set("Cache-Control", "no-store");
    yanit.headers.set("X-Robots-Tag", "noindex, nofollow");
    return yanit;
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    // Müşteri alan adı (qr.firma.com): sayfa istekleri. Sitenin kendi adresinde yalnızca başlık karşılaştırılır.
    "/",
    "/p/:path*",
    "/c/:path*",
    "/demo/:path*",
    "/tas/:path*",
    // Herkese açık sunucu eylemi istekleri (gövde sınırı); sayfa ve statik dosya istekleri proxy'den geçmez.
    { source: "/((?!admin(?:/|$)|_next/static|_next/image).*)", has: [{ type: "header", key: "next-action" }] },
    // Başlıksız form gövdesi de Next'te olası eylemdir (olasiEylem): aynı sınır. Next de türü küçük harfle
    // karşılaştırır (startsWith), büyük harfli tür eylem sayılmaz.
    {
      source: "/((?!admin(?:/|$)|api/|_next/static|_next/image).*)",
      has: [{ type: "header", key: "content-type", value: "(multipart/form-data|application/x-www-form-urlencoded).*" }],
    },
  ],
};
