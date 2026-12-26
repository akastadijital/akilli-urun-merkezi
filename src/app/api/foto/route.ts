// Sahip: A. Fotoğraftan okuma (src/lib/ai/foto.ts). Fotoğraf yalnızca bu istekte bellekte durur: saklanmaz, günlüğe yazılmaz.
import { fotoOku, type BilinenParca } from "@/lib/ai/foto";
import { pickProvider } from "@/lib/ai/provider";
import { yardimciSinir } from "@/lib/ai/yardimci-sinir";
import { AZAMI_FOTO_GOVDE, sinirliGovdeOku } from "@/lib/govde";
import { sayfaDiliMi } from "@/lib/i18n";
import { parseFoto } from "@/lib/validate";
import type { ParcaAdayi } from "@/lib/contracts";
import { benzerParcalar, gorunusleriGetir } from "@/modules/parca-tanima/tani";
import { modelGetir, ornekModel } from "@/modules/viewer3d/katalog";

const izin = yardimciSinir("foto", 10, 30, 200);

export const maxDuration = 30;

/** Parça listesi yardımcı bilgidir: gecikirse ya da okunamazsa fotoğraf parçasız okunur. */
const PARCA_PAYI_MS = 2500;
/** Görünüşleri okuma ve karşılaştırma payı; aşılırsa parça eskisi gibi okunur. */
const GORUNUS_PAYI_MS = 1500;
const BENZER_PAYI_MS = 15_000;
const sureyle = <T,>(p: Promise<T>, ms: number, yedek: T): Promise<T> => {
  let z: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<T>((r) => (z = setTimeout(r, ms, yedek)))]).finally(() => clearTimeout(z));
};

/** Ürünün parçaları; sayfa dili olmayan dilde (Lehçe, Rusça) adlar İngilizce. Yayında olmayan satış demosunda örnek model. */
async function parcalar(slug: string | undefined, lang: string): Promise<{ liste: BilinenParca[]; glbUrl: string | null }> {
  if (!slug) return { liste: [], glbUrl: null };
  const dil = sayfaDiliMi(lang) ? lang : "en";
  const model = await Promise.race([modelGetir(slug, dil).catch(() => null), new Promise<null>((r) => setTimeout(r, PARCA_PAYI_MS, null))]);
  const m = model ?? ornekModel(slug, dil);
  return { liste: m?.parts.map((p) => ({ tag: p.tag, ad: p.label, no: p.no ?? null })) ?? [], glbUrl: m?.glbUrl ?? null };
}

/** Fotoğrafa benzeyen parçalar; ürünün görünüşleri hazırlanmadıysa undefined (parça eskisi gibi okunur). Hata okumayı bozmaz. */
async function benzerler(veri: string, glbUrl: string | null, liste: BilinenParca[]): Promise<{ sonuc: Promise<ParcaAdayi[]> } | undefined> {
  if (!glbUrl || liste.length === 0) return undefined;
  const bilinen = new Map(liste.map((p) => [p.tag, p]));
  const g = (await sureyle(gorunusleriGetir(glbUrl).catch(() => []), GORUNUS_PAYI_MS, [])).filter((x) => bilinen.has(x.tag));
  // Yarım hazırlık: hazır olmayan parça hiç önerilmezdi, kullanıcı yanlışa yönelirdi.
  if (g.length < bilinen.size) return undefined;
  const sonuc = benzerParcalar(Buffer.from(veri, "base64"), g).then(
    (r) => r.map((x) => ({ ...bilinen.get(x.tag)!, resim: `data:image/webp;base64,${x.resim}` })),
    (e: unknown) => {
      console.error("parça tanıma hatası:", e instanceof Error ? e.message : e);
      return [];
    },
  );
  return { sonuc: sureyle(sonuc, BENZER_PAYI_MS, []) };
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
    const { liste, glbUrl } = await parcalar(istek.productSlug, istek.lang);
    const saglayici = pickProvider();
    const benzer = saglayici ? await benzerler(istek.gorsel.veri, glbUrl, liste) : undefined;
    const okuma = await fotoOku(istek.gorsel, istek.lang, saglayici, liste, benzer?.sonuc);
    return okuma ? Response.json(okuma) : Response.json({ error: "unavailable" }, { status: 503 });
  } catch (err) {
    console.error("/api/foto hatası:", err instanceof Error ? err.message : err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
