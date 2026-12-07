// GitHub REST okuyucusu: birleşen/açık PR'lar, docs dosyaları, migration listesi. Yalnızca sunucuda çalışır.
import { type DurumOzeti } from "./durum";

export interface PrSatiri {
  numara: number;
  baslik: string;
  yazar: string;
  kulvar: "A" | "B" | "ortak";
  tarih: string;
  url: string;
  ci: "basarili" | "basarisiz" | "suruyor" | "yok";
}

export type { DurumOzeti };

/** GitHub'a erişim hatası; `message` doğrudan panelde gösterilir. */
export class GithubHatasi extends Error {}

const metin = (v: unknown) => (typeof v === "string" ? v : "");

/** Ham GitHub pulls öğesi → satır. Birleşmişse tarih merged_at, değilse created_at. ci burada "yok". */
export function prSatiri(ham: unknown): PrSatiri {
  const h = (ham ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const dal = metin(h.head?.ref);
  const kulvar = dal.startsWith("a/") ? "A" : dal.startsWith("b/") ? "B" : "ortak";
  return {
    numara: Number(h.number) || 0,
    baslik: metin(h.title),
    yazar: metin(h.user?.login),
    kulvar,
    tarih: metin(h.merged_at) || metin(h.created_at),
    url: metin(h.html_url),
    ci: "yok",
  };
}

function ciDurumu(calismalar: unknown): PrSatiri["ci"] {
  const liste = Array.isArray(calismalar) ? (calismalar as Record<string, unknown>[]) : [];
  if (liste.length === 0) return "yok";
  if (liste.some((c) => ["failure", "cancelled", "timed_out"].includes(String(c.conclusion)))) return "basarisiz";
  if (liste.some((c) => c.status !== "completed")) return "suruyor";
  if (liste.every((c) => ["success", "skipped", "neutral"].includes(String(c.conclusion)))) return "basarili";
  return "yok";
}

export async function githubOku(depo: string, belirtec: string, getir: typeof fetch = fetch) {
  const temel = `https://api.github.com/repos/${depo}`;
  const cagir = async (yol: string, accept = "application/vnd.github+json") => {
    let yanit: Response;
    try {
      yanit = await getir(`${temel}${yol}`, {
        headers: { Authorization: `Bearer ${belirtec}`, "X-GitHub-Api-Version": "2022-11-28", Accept: accept },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new GithubHatasi("GitHub'a ulaşılamadı");
    }
    const hizSiniri =
      yanit.status === 429 || (yanit.status === 403 && yanit.headers.get("x-ratelimit-remaining") === "0");
    if (hizSiniri) throw new GithubHatasi("GitHub hız sınırı; birkaç dakika sonra yenileyin");
    if (yanit.status === 403 || yanit.status === 404)
      throw new GithubHatasi("GitHub belirtecinin izni yetmiyor (Contents, Pull requests ve Actions: Read gerekir)");
    if (yanit.status === 401) throw new GithubHatasi("GitHub belirteci geçersiz ya da süresi dolmuş");
    if (!yanit.ok) throw new GithubHatasi("GitHub'a ulaşılamadı");
    return yanit;
  };

  const [kapali, acikHam, durumMd, kararlarMd, dosyalar] = await Promise.all([
    cagir("/pulls?state=closed&per_page=30&sort=updated&direction=desc").then((r) => r.json()),
    cagir("/pulls?state=open").then((r) => r.json()),
    cagir("/contents/docs/durum.md", "application/vnd.github.raw").then((r) => r.text()),
    cagir("/contents/docs/kararlar.md", "application/vnd.github.raw").then((r) => r.text()),
    cagir("/contents/supabase/migrations").then((r) => r.json()),
  ]);

  const birlesen = (Array.isArray(kapali) ? kapali : [])
    .filter((p) => p && typeof p === "object" && (p as { merged_at?: unknown }).merged_at)
    .map(prSatiri);

  const acik = await Promise.all(
    (Array.isArray(acikHam) ? acikHam : []).map(async (p) => {
      const satir = prSatiri(p);
      const sha = metin((p as { head?: { sha?: unknown } })?.head?.sha);
      if (!sha) return satir;
      try {
        const k = await (await cagir(`/commits/${sha}/check-runs`)).json();
        return { ...satir, ci: ciDurumu((k as { check_runs?: unknown })?.check_runs) };
      } catch {
        // Fine-grained belirteçte "Checks" izni yok: Actions: Read ile iş akışı koşularından okunur.
        try {
          const a = await (await cagir(`/actions/runs?head_sha=${sha}&per_page=20`)).json();
          return { ...satir, ci: ciDurumu((a as { workflow_runs?: unknown })?.workflow_runs) };
        } catch {
          return satir; // CI okunamadıysa "yok"
        }
      }
    }),
  );

  const migrationDosyalari = (Array.isArray(dosyalar) ? dosyalar : [])
    .map((d) => metin((d as { name?: unknown })?.name))
    .filter((ad) => ad.endsWith(".sql"));

  return { birlesen, acik, durumMd, kararlarMd, migrationDosyalari };
}
