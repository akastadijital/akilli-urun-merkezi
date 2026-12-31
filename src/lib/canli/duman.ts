// Sahip: A. Canlıya çıkış duman testi (docs/oneriler/2026-12-11-canliya-cikis.md adım 6): yayındaki siteye
// HTTP istekleriyle bakar, hiçbir şey yazmaz. LLM çağırmaz; isteğe bağlı sohbet denetimi yalnızca "merhaba" sorar
// (sabit cevap, LLM'e gitmez). Komut: `npm run canli -- duman <adres>` (scripts/canli/duman.ts).

export type Seviye = "tamam" | "uyari" | "hata";
export interface Sonuc {
  ad: string;
  seviye: Seviye;
  ayrinti: string;
}
export interface DumanSecenek {
  /** Yayında olması gereken gerçek ürün adresi (/p/<urun>). Yoksa ürün denetimi atlanır. */
  urun?: string;
  /** Canlı ortam: SITE_URL, HTTPS ve /admin koruması zorunlu; örnek veri (pk-200) görünmemeli. */
  canli?: boolean;
  /** /api/chat'e "merhaba" sor (LLM'e gitmez; sunucu anahtarı ve hız sınırı yolunu sınar). */
  sohbet?: boolean;
}
type Getir = (url: string, init?: RequestInit) => Promise<Response>;

const ORNEK_URUN = "pk-200";
const noindexVar = (html: string, r: Response) =>
  /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html) || /noindex/i.test(r.headers.get("x-robots-tag") ?? "");

/** Rastgele, geçerli biçimde (validate.ts SESSION) oturum kimliği; kişisel veri değil. */
const oturum = () => `duman-${Math.random().toString(36).slice(2, 12)}`;

export async function dumanTesti(adres: string, secenek: DumanSecenek = {}, getir: Getir = fetch): Promise<Sonuc[]> {
  const kok = new URL(adres);
  const url = (yol: string) => new URL(yol, kok).toString();
  const sonuc: Sonuc[] = [];
  const ekle = (ad: string, seviye: Seviye, ayrinti: string) => sonuc.push({ ad, seviye, ayrinti });
  const kati: Seviye = secenek.canli ? "hata" : "uyari";
  const istek = async (yol: string, init?: RequestInit) => {
    try {
      const r = await getir(url(yol), { redirect: "manual", ...init });
      return { r, metin: await r.text() };
    } catch (e) {
      ekle(yol, "hata", `ulaşılamadı: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  };

  // 1. Sunucu yoklaması (çevrimdışı kılavuz da bunu kullanır)
  const s = await istek("/api/saglik");
  if (s) ekle("/api/saglik", s.r.status === 204 ? "tamam" : "hata", `durum ${s.r.status} (beklenen 204)`);

  // 2. Ana sayfa + güvenlik başlıkları
  const ana = await istek("/");
  if (ana) {
    ekle("/", ana.r.status === 200 ? "tamam" : "hata", `durum ${ana.r.status}`);
    const h = ana.r.headers;
    const csp = h.get("content-security-policy") ?? "";
    ekle("CSP başlığı", /script-src\s[^;]*'self'/.test(csp) && /frame-ancestors\s+'none'/.test(csp) ? "tamam" : "hata", csp ? "script-src 'self' + frame-ancestors 'none' beklenir" : "yok");
    const eksik = [
      h.get("x-frame-options")?.toUpperCase() === "DENY" ? null : "X-Frame-Options: DENY",
      h.get("x-content-type-options")?.toLowerCase() === "nosniff" ? null : "X-Content-Type-Options: nosniff",
      h.get("referrer-policy") ? null : "Referrer-Policy",
    ].filter(Boolean);
    ekle("Güvenlik başlıkları", eksik.length ? "hata" : "tamam", eksik.length ? `eksik: ${eksik.join(", ")}` : "tamam");
    if (kok.protocol === "https:") {
      ekle("HSTS", /max-age=\d{7,}/.test(h.get("strict-transport-security") ?? "") ? "tamam" : "hata", h.get("strict-transport-security") ?? "yok");
    } else {
      ekle("HTTPS", kati, "adres https değil: çevrimdışı kılavuz (hizmet çalışanı) ve HSTS çalışmaz");
    }
  }

  // 3. Yayındaki ürün sayfası (kalıcı QR adresi)
  if (secenek.urun) {
    const u = await istek(`/p/${encodeURIComponent(secenek.urun)}`);
    if (u) {
      const ok = u.r.status === 200 && !noindexVar(u.metin, u.r);
      ekle(`/p/${secenek.urun}`, ok ? "tamam" : "hata", ok ? "200, dizinlenebilir" : `durum ${u.r.status}${noindexVar(u.metin, u.r) ? ", noindex (bulunamadı ya da yayında değil)" : ""}`);
    }
  } else {
    ekle("Ürün sayfası", "uyari", "denetlenmedi: --urun <adres> verin");
  }

  // 4. Olmayan ürün: dizinlenmemeli (durum kodu 200 olabilir: bilinen soft 404, durum.md)
  const yok = await istek(`/p/olmayan-${oturum()}`);
  if (yok) ekle("Olmayan ürün", noindexVar(yok.metin, yok.r) ? "tamam" : "hata", `durum ${yok.r.status}, noindex ${noindexVar(yok.metin, yok.r) ? "var" : "YOK"}`);

  // 5. Canlıda örnek veri olmamalı (seed canlıya uygulanmaz)
  if (secenek.canli) {
    const o = await istek(`/p/${ORNEK_URUN}`);
    if (o) {
      const gorunuyor = o.r.status === 200 && !noindexVar(o.metin, o.r);
      ekle("Örnek veri yok", gorunuyor ? "hata" : "tamam", gorunuyor ? `/p/${ORNEK_URUN} yayında: seed ya da örnek veri (Supabase adresi boş?) canlıda` : `/p/${ORNEK_URUN} yok`);
    }
  }

  // 6. Panel: parolasız istek 401 (404 = panel kapalı, ADMIN_* tanımsız)
  const a = await istek("/admin");
  if (a) {
    const st = a.r.status;
    ekle("/admin koruması", st === 401 ? "tamam" : st === 404 ? kati : "hata", st === 401 ? "401" : st === 404 ? "404: panel kapalı (ADMIN_KULLANICI/ADMIN_PAROLA tanımsız)" : `durum ${st}: parolasız açılıyor olabilir`);
  }

  // Gizlilik sayfası verilerden sorumlu işleticiyi göstermeli (src/app/(site)/site.ts ISLETICI)
  const g = await istek("/gizlilik");
  if (g) {
    if (g.r.status !== 200) ekle("/gizlilik", "hata", `durum ${g.r.status}`);
    else if (g.metin.includes('data-isletici="var"')) ekle("Gizlilik: işletici", "tamam", "ad ve iletişim yazıyor");
    else ekle("Gizlilik: işletici", kati, "işletici adı ve iletişimi yok (src/app/(site)/site.ts ISLETICI)");
  }

  // 7. robots + site haritası: kalıcı adres (SITE_URL) bu siteyi göstermeli
  const rb = await istek("/robots.txt");
  if (rb) ekle("/robots.txt", rb.r.status === 200 ? "tamam" : "hata", `durum ${rb.r.status}`);
  const sm = await istek("/sitemap.xml");
  if (sm) {
    const loclar = [...sm.metin.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    if (sm.r.status !== 200) ekle("SITE_URL", "hata", `/sitemap.xml durum ${sm.r.status}`);
    else if (!loclar.length) ekle("SITE_URL", kati, "site haritası boş: SITE_URL tanımsız (QR'lar göreli adres taşır)");
    else {
      const yabanci = loclar.filter((l) => {
        try {
          return new URL(l).host !== kok.host;
        } catch {
          return true;
        }
      });
      ekle("SITE_URL", yabanci.length ? "hata" : "tamam", yabanci.length ? `site haritası başka adresi gösteriyor: ${yabanci[0]}` : `site haritası ${kok.host}`);
    }
  }

  // Tanıtım sitesinin örneği: veritabanından bağımsız, her ortamda açılmalı (site düğmesi ve QR'ı buraya gider)
  const or = await istek("/demo/ornek-makine/pk-200");
  if (or) ekle("Örnek demo", or.r.status === 200 && or.metin.includes("PK-200") ? "tamam" : "hata", `durum ${or.r.status}`);

  // 8. İsteğe bağlı sohbet: sabit cevap ("merhaba"), LLM'e gitmez
  if (secenek.sohbet) {
    if (!secenek.urun) ekle("Sohbet", "uyari", "denetlenmedi: --urun gerekli");
    else {
      const c = await istek("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productSlug: secenek.urun, locale: "tr", sessionId: oturum(), question: "merhaba" }),
      });
      if (c) {
        let j: { handoff?: boolean; error?: string } = {};
        try {
          j = JSON.parse(c.metin);
        } catch {
          /* aşağıda hata */
        }
        const ok = c.r.status === 200 && j.handoff === false;
        ekle("Sohbet", ok ? "tamam" : "hata", ok ? "merhaba → sabit cevap" : `durum ${c.r.status}${j.error ? `, ${j.error}` : ""}${j.handoff ? ", servise aktardı (sunucu anahtarı yok ya da ürün yayında değil)" : ""}`);
      }
    }
  }
  return sonuc;
}

export const dumanGecti = (s: Sonuc[]) => s.every((x) => x.seviye !== "hata");
