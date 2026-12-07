import type { Anahtarlar } from "./anahtarlar";

export type DogrulamaSonucu =
  | { tamam: true }
  | { tamam: false; alan: "supabaseServis" | "githubBelirteci" | "anthropic"; mesaj: string };

type Alan = "supabaseServis" | "githubBelirteci" | "anthropic";

const GITHUB_ADRES = "https://api.github.com/repos/akastadijital/akilli-urun-merkezi/releases?per_page=1";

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
    };
  }

  const adimlar: { alan: Alan; url: string; headers: Record<string, string>; mesaj: string }[] = [
    {
      alan: "supabaseServis",
      url: `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/products?select=id&limit=1`,
      headers: { apikey: a.supabaseServis, Authorization: `Bearer ${a.supabaseServis}` },
      mesaj: "Supabase servis anahtarı geçersiz.",
    },
    {
      alan: "githubBelirteci",
      url: GITHUB_ADRES,
      headers: { Authorization: `Bearer ${a.githubBelirteci}`, Accept: "application/vnd.github+json" },
      mesaj: "GitHub belirteci bu depoyu okuyamıyor (Contents: Read gerekir).",
    },
  ];
  if (a.anthropic) {
    adimlar.push({
      alan: "anthropic",
      url: "https://api.anthropic.com/v1/models",
      headers: { "x-api-key": a.anthropic, "anthropic-version": "2023-06-01" },
      mesaj: "Anthropic anahtarı geçersiz.",
    });
  }

  for (const adim of adimlar) {
    try {
      const r = await getir(adim.url, { method: "GET", headers: adim.headers });
      if (!r.ok) return { tamam: false, alan: adim.alan, mesaj: adim.mesaj };
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      return { tamam: false, alan: adim.alan, mesaj: `Bağlantı kurulamadı: ${m}` };
    }
  }
  return { tamam: true };
}
