import type { Anahtarlar } from "./anahtarlar";

export type DogrulamaSonucu =
  | { tamam: true }
  | {
      tamam: false;
      alan: "supabaseServis" | "githubBelirteci" | "anthropic";
      mesaj: string;
      /** gecersiz: anahtar reddedildi (401/403, GitHub 404, anon). ag: doğrulanamadı (ağ, sunucu, yapılandırma). */
      tur: "gecersiz" | "ag";
    };

export type AcilisKarari = "baslat" | "kurulum" | "uyariylaBaslat";

/** Açılışta kayıtlı anahtar denetimi: geçersizse kurulum ekranı, doğrulanamadıysa (çevrimdışı) uyarıyla devam. */
export function acilisKarari(s: DogrulamaSonucu): AcilisKarari {
  if (s.tamam) return "baslat";
  return s.tur === "gecersiz" ? "kurulum" : "uyariylaBaslat";
}

type Alan = "supabaseServis" | "githubBelirteci" | "anthropic";

/** Yayınlanabilir (anon) anahtar mı? sb_publishable_… ya da role'ü service_role olmayan JWT. */
function yayinlanabilirMi(anahtar: string): boolean {
  if (anahtar.startsWith("sb_publishable_")) return true;
  const parcalar = anahtar.split(".");
  if (parcalar.length !== 3) return false;
  try {
    const yuk = JSON.parse(Buffer.from(parcalar[1], "base64url").toString("utf8"));
    if (!yuk || typeof yuk !== "object" || !("role" in yuk)) return false;
    return yuk.role !== "service_role";
  } catch {
    return false;
  }
}

const GITHUB_DEPO = "https://api.github.com/repos/akastadijital/akilli-urun-merkezi";
const GITHUB_ADRES = `${GITHUB_DEPO}/releases?per_page=1`;
const GITHUB_PR_ADRES = `${GITHUB_DEPO}/pulls?per_page=1`;

/** Sırayla Supabase, GitHub, (varsa) Anthropic; ilk hatada durur. Anahtar değerleri mesaja yazılmaz. */
export async function anahtarDogrula(
  a: Anahtarlar,
  supabaseUrl: string,
  getir: typeof fetch = fetch,
): Promise<DogrulamaSonucu> {
  if (!supabaseUrl) {
    return {
      tamam: false,
      alan: "supabaseServis",
      mesaj: "Supabase adresi bu sürümün derlemesinde yok; yeni sürümü bekleyin.",
      tur: "ag",
    };
  }

  if (yayinlanabilirMi(a.supabaseServis)) {
    return {
      tamam: false,
      alan: "supabaseServis",
      mesaj: "Bu yayınlanabilir (anon) anahtar; servis (secret) anahtarı gerekir.",
      tur: "gecersiz",
    };
  }

  // "geçersiz": anahtarın reddedildiği kodlar → mesaj. Diğer 2xx dışı yanıtlar sunucu sorunudur.
  const supabaseGecersiz = "Supabase servis anahtarı geçersiz.";
  const githubIcerik = "GitHub belirteci bu depoyu okuyamıyor (Contents: Read gerekir).";
  const githubPr = "GitHub belirteci PR'ları okuyamıyor (Pull requests: Read gerekir).";
  const githubBasliklari = { Authorization: `Bearer ${a.githubBelirteci}`, Accept: "application/vnd.github+json" };
  const adimlar: { alan: Alan; url: string; headers: Record<string, string>; gecersiz: Record<number, string> }[] = [
    {
      alan: "supabaseServis",
      url: `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/products?select=id&limit=1`,
      headers: { apikey: a.supabaseServis, Authorization: `Bearer ${a.supabaseServis}` },
      gecersiz: { 401: supabaseGecersiz, 403: supabaseGecersiz },
    },
    {
      alan: "githubBelirteci",
      url: GITHUB_ADRES,
      headers: githubBasliklari,
      gecersiz: { 401: "GitHub belirteci geçersiz ya da süresi dolmuş.", 403: githubIcerik, 404: githubIcerik },
    },
    {
      alan: "githubBelirteci",
      url: GITHUB_PR_ADRES,
      headers: githubBasliklari,
      gecersiz: { 403: githubPr, 404: githubPr },
    },
  ];
  if (a.anthropic) {
    adimlar.push({
      alan: "anthropic",
      url: "https://api.anthropic.com/v1/models",
      headers: { "x-api-key": a.anthropic, "anthropic-version": "2023-06-01" },
      gecersiz: { 401: "Anthropic anahtarı geçersiz.", 403: "Anthropic anahtarı geçersiz." },
    });
  }

  for (const adim of adimlar) {
    try {
      const r = await getir(adim.url, {
        method: "GET",
        headers: adim.headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) {
        const mesaj = adim.gecersiz[r.status];
        if (mesaj) return { tamam: false, alan: adim.alan, mesaj, tur: "gecersiz" };
        return { tamam: false, alan: adim.alan, mesaj: `Sunucu yanıt vermedi (HTTP ${r.status}).`, tur: "ag" };
      }
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      return { tamam: false, alan: adim.alan, mesaj: `Bağlantı kurulamadı: ${m}`, tur: "ag" };
    }
  }
  return { tamam: true };
}
