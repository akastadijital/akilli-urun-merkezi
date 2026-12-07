// ORTAK dosya: Next.js projede tek bir proxy (eski adıyla middleware) dosyasına izin verir.
// Şu an yalnızca /admin (B) korumasını yapar; başka yol eklenecekse matcher'a ekleyip dallandırın.
import { type NextRequest, NextResponse } from "next/server";
import { adminYetkisi } from "./app/admin/yetki";

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/admin" || request.nextUrl.pathname.startsWith("/admin/")) {
    const sonuc = adminYetkisi(
      request.headers.get("authorization"),
      process.env.ADMIN_KULLANICI,
      process.env.ADMIN_PAROLA,
    );
    // Parola tanımlı değilse panelin varlığı bile belli olmasın.
    if (sonuc === "kapali") return new NextResponse(null, { status: 404 });
    if (sonuc === "red") {
      return new NextResponse("Yetki gerekli", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="admin", charset="UTF-8"', "Cache-Control": "no-store" },
      });
    }
    const yanit = NextResponse.next();
    yanit.headers.set("Cache-Control", "no-store");
    yanit.headers.set("X-Robots-Tag", "noindex, nofollow");
    return yanit;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
