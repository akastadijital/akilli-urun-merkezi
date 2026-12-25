// Sahip: A. "Telefonda göster": toplantıda müşterinin kendi telefonu, aynı Wi-Fi'daki bu bilgisayardan ürün sayfasını açar.
// Panel sunucusu yalnızca 127.0.0.1'i dinler; burada yerel ağa açılan küçük bir vekil var. Vekil yalnızca son kullanıcının
// gördüğü yolları geçirir, panele/onaya/müşteri sayfasına giden hiçbir istek geçmez, QR'daki anahtarı taşımayan istek 403
// alır ve süre dolunca kapanır. Varsayılan kapalıdır.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, request as istek, type IncomingMessage, type OutgoingHttpHeaders, type Server, type ServerResponse } from "node:http";
import type { NetworkInterfaceInfo } from "node:os";
import type { Socket } from "node:net";

export const GOSTERIM_MS = 2 * 60 * 60_000;
const CEREZ = "aum_goster";
/** Fotoğraf sorusu birkaç MB olabilir; fazlası okunmadan kesilir. */
const EN_COK_GOVDE = 12 * 1024 * 1024;

const OKUNAN = [/^\/(?:p|c|demo)\/[^/]/, /^\/gizlilik\/?$/, /^\/api\/(?:export|saglik)$/, /^\/_next\/static(?:\/|$)/, /^\/[^/]+\.(?:ico|png|svg|webmanifest|js)$/, /^\/3d\/[^/]+$/, /^\/model-viewer\//];
const YAZILAN = /^\/api\/(?:chat|foto|track|servis-ozeti|talep)$/;

/** Vekilden geçebilecek istek mi: yalnızca son kullanıcı sayfaları ve uçları. */
export function yolIzinli(yontem: string, hedef: string): boolean {
  let yol: string;
  try {
    const u = new URL(hedef, "http://x");
    if (u.origin !== "http://x") return false;
    yol = decodeURIComponent(u.pathname);
  } catch {
    return false;
  }
  if (/[\\%]|\/\/|(?:^|\/)\.\.?(?:\/|$)/.test(yol) || [...yol].some((k) => k.charCodeAt(0) < 32)) return false;
  if (yontem === "GET" || yontem === "HEAD") return OKUNAN.some((r) => r.test(yol));
  return yontem === "POST" && YAZILAN.test(yol);
}

const OZEL = /^(?:192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/;
const SANAL = /vethernet|virtual|vmware|vbox|docker|wsl|tailscale|zerotier|vpn|tap|tun|loopback/i;

/** Telefonun ulaşabileceği yerel ağ adresi: önce Wi-Fi/erişim noktası, sonra kablo; sanal bağdaştırıcılar en sonda. */
export function yerelIp(arayuzler: NodeJS.Dict<NetworkInterfaceInfo[]>): string | null {
  const adaylar = Object.entries(arayuzler).flatMap(([ad, liste]) =>
    (liste ?? []).filter((a) => a.family === "IPv4" && !a.internal && OZEL.test(a.address)).map((a) => ({ ad, ip: a.address })),
  );
  const puan = (a: { ad: string; ip: string }) =>
    (SANAL.test(a.ad) ? 10 : 0) + (/wi-?fi|wlan|kablosuz|wireless/i.test(a.ad) || a.ip.startsWith("192.168.137.") ? 0 : 1);
  return adaylar.sort((a, b) => puan(a) - puan(b))[0]?.ip ?? null;
}

const esit = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const cerez = (r: IncomingMessage) => new RegExp(`(?:^|;\\s*)${CEREZ}=([\\w-]+)`).exec(r.headers.cookie ?? "")?.[1] ?? "";

export interface Gosterim {
  /** "http://192.168.1.20:51234/g/<anahtar>": sonuna ürün yolu eklenir (/p/…, /demo/…) */
  kok: string;
  bitis: number;
  kapat: () => void;
}

/** Vekili açar. `ip` telefonun ulaşacağı adres, `hedefPort` panelin yerel sunucusu. */
export function gosterimAc(ip: string, hedefPort: number, bitince: () => void = () => {}, sureMs = GOSTERIM_MS): Promise<Gosterim> {
  const anahtar = randomBytes(12).toString("base64url");
  const soketler = new Set<Socket>();
  const yaz = (c: ServerResponse, kod: number, metin: string) => {
    c.writeHead(kod, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    c.end(metin);
  };
  const sunucu: Server = createServer((g, c) => {
    const ham = g.url ?? "/";
    const giris = /^\/g\/([\w-]+)(\/.*)$/.exec(ham);
    if (giris) {
      if (g.method !== "GET" || !esit(giris[1], anahtar) || !yolIzinli("GET", giris[2])) return yaz(c, 403, "Bağlantı geçersiz.");
      c.writeHead(302, { Location: giris[2], "Set-Cookie": `${CEREZ}=${anahtar}; Path=/; HttpOnly; SameSite=Lax`, "Cache-Control": "no-store" });
      return void c.end();
    }
    if (!esit(cerez(g), anahtar)) return yaz(c, 403, "Bu sayfayı açmak için QR kodunu okutun.");
    if (!yolIzinli(g.method ?? "", ham)) return yaz(c, 404, "Bulunamadı.");
    if (Number(g.headers["content-length"] ?? 0) > EN_COK_GOVDE) return yaz(c, 413, "Dosya çok büyük.");
    const basliklar: OutgoingHttpHeaders = { ...g.headers, host: `127.0.0.1:${hedefPort}`, "x-forwarded-for": g.socket.remoteAddress ?? "" };
    // Yetki ve sunucu eylemi başlıkları yerel ağdan asla geçmez; vekil anahtarı da sunucuya gitmez.
    for (const b of ["authorization", "next-action", "cookie", "origin", "x-real-ip", "cf-connecting-ip", "x-vercel-forwarded-for", "x-ai-tani", "forwarded", "x-forwarded-host", "x-forwarded-proto"]) delete basliklar[b];
    const ic = istek({ host: "127.0.0.1", port: hedefPort, method: g.method, path: ham, headers: basliklar }, (y) => {
      const giden = { ...y.headers };
      delete giden["strict-transport-security"];
      if (typeof giden.location === "string") giden.location = giden.location.replace(new RegExp(`^https?://127\\.0\\.0\\.1:${hedefPort}`), "") || "/";
      c.writeHead(y.statusCode ?? 502, giden);
      y.pipe(c);
    });
    let okunan = 0;
    g.on("data", (p: Buffer) => {
      okunan += p.length;
      if (okunan > EN_COK_GOVDE) {
        ic.destroy();
        g.destroy();
      }
    });
    ic.on("error", () => (c.headersSent ? c.destroy() : yaz(c, 502, "Uygulamaya ulaşılamadı.")));
    c.on("close", () => ic.destroy());
    g.pipe(ic);
  });
  // QR okutmamış cihazlar boş bağlantılarla uygulamayı yormasın.
  sunucu.maxConnections = 100;
  sunucu.headersTimeout = 10_000;
  sunucu.on("connection", (s) => {
    soketler.add(s);
    s.on("close", () => soketler.delete(s));
  });
  return new Promise((coz, hata) => {
    sunucu.once("error", hata);
    sunucu.listen(0, ip, () => {
      const adres = sunucu.address();
      if (!adres || typeof adres === "string") return hata(new Error("Port okunamadı"));
      let acik = true;
      const kapat = () => {
        if (!acik) return;
        acik = false;
        clearTimeout(zaman);
        sunucu.close();
        for (const s of soketler) s.destroy();
        bitince();
      };
      const zaman = setTimeout(kapat, sureMs);
      zaman.unref();
      coz({ kok: `http://${ip}:${adres.port}/g/${anahtar}`, bitis: Date.now() + sureMs, kapat });
    });
  });
}
