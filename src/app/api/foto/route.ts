// Sahip: A. Fotoğraftan okuma (src/lib/ai/foto.ts). Fotoğraf yalnızca bu istekte bellekte durur: saklanmaz, günlüğe yazılmaz.
import { fotoOku, type BilinenParca } from "@/lib/ai/foto";
import { pickProvider } from "@/lib/ai/provider";
import { yardimciSinir } from "@/lib/ai/yardimci-sinir";
import { AZAMI_FOTO_GOVDE, sinirliGovdeOku } from "@/lib/govde";
import { sayfaDiliMi } from "@/lib/i18n";
import { parseFoto } from "@/lib/validate";
import { modelGetir, ornekModel } from "@/modules/viewer3d/katalog";

const izin = yardimciSinir("foto", 10, 30, 200);

export const maxDuration = 30;

/** Parça listesi yardımcı bilgidir: gecikirse ya da okunamazsa fotoğraf parçasız okunur. */
const PARCA_PAYI_MS = 2500;

/** Ürünün parçaları; sayfa dili olmayan dilde (Lehçe, Rusça) adlar İngilizce. Yayında olmayan satış demosunda örnek model. */
async function parcalar(slug: string | undefined, lang: string): Promise<BilinenParca[]> {
  if (!slug) return [];
  const dil = sayfaDiliMi(lang) ? lang : "en";
  const model = await Promise.race([modelGetir(slug, dil).catch(() => null), new Promise<null>((r) => setTimeout(r, PARCA_PAYI_MS, null))]);
  return (model ?? ornekModel(slug, dil))?.parts.map((p) => ({ tag: p.tag, ad: p.label, no: p.no ?? null })) ?? [];
}

export async function POST(request: Request) {
  const govde = await sinirliGovdeOku(request, AZAMI_FOTO_GOVDE);
  if (govde.tur === "buyuk") return Response.json({ error: "too_large" }, { status: 413 });
  let body: unknown;
  try {
    body = govde.tur === "tamam" ? JSON.parse(govde.metin) : null;
  } catch {
    body = null;
  }
  const istek = parseFoto(body);
  if (!istek) return Response.json({ error: "invalid_request" }, { status: 400 });
  try {
    if (!(await izin(request, istek.sessionId))) return Response.json({ error: "rate_limited" }, { status: 429 });
    const okuma = await fotoOku(istek.gorsel, istek.lang, pickProvider(), await parcalar(istek.productSlug, istek.lang));
    return okuma ? Response.json(okuma) : Response.json({ error: "unavailable" }, { status: 503 });
  } catch (err) {
    console.error("/api/foto hatası:", err instanceof Error ? err.message : err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
