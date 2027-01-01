// Sahip: A. Taş showroom'u, "kendi mekânında gör": alıcının fotoğrafında dokunduğu yüzeyin maskesi. Fotoğraf yalnızca bu istekte
// bellekte durur: saklanmaz, günlüğe yazılmaz, başka hizmete gitmez. Taşı telefon çizer. Showroom kodunu almaz (yalitim.test.ts).
import sharp from "sharp";
import { yardimciSinir } from "@/lib/ai/yardimci-sinir";
import { sinirliGovdeOku } from "@/lib/govde";
import { GIRDI, yuzeyAyir, yuzeyModeliVar } from "@/modules/yuzey/model";

const izin = yardimciSinir("yuzey", 60, 120, 2000);
/** Telefon fotoğrafı 1024 px JPEG'e küçültür (~250 KB) */
const AZAMI_GOVDE = 1_500_000;
/** İşlem bellek ve işlemci ister: sırayla yapılır, kuyruk dolunca alıcı elle çizmeye yönlenir. */
const AZAMI_KUYRUK = 6;
let bekleyen = 0;
let sira: Promise<unknown> = Promise.resolve();

export const maxDuration = 30;

const hata = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
const oran = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1;

const dolu = () => bekleyen >= AZAMI_KUYRUK;

export async function POST(istek: Request) {
  if (dolu()) return hata(503, "busy");
  if (istek.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return hata(415, "unsupported");
  const govde = await sinirliGovdeOku(istek, AZAMI_GOVDE);
  if (govde.tur !== "tamam") return govde.tur === "buyuk" ? hata(413, "too_large") : hata(400, "invalid_request");
  let b: Record<string, unknown>;
  try {
    b = Object(JSON.parse(govde.metin));
  } catch {
    return hata(400, "invalid_request");
  }
  const { sessionId, jpeg, x, y } = b;
  // "/9j/" JPEG imzasıdır: başka biçim çözücüye hiç verilmez.
  if (typeof sessionId !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(sessionId) || typeof jpeg !== "string" || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(jpeg) || !oran(x) || !oran(y))
    return hata(400, "invalid_request");
  if (!yuzeyModeliVar()) return hata(503, "unavailable");
  if (!(await izin(istek, sessionId))) return hata(429, "rate_limited");
  // Yer, denetimle aynı anda ayrılır (arada bekleme yok): aynı anda gelen istekler de sayılır. Gövde okunduktan sonra: yavaş
  // gönderen bağlantı yer tutmaz.
  if (dolu()) return hata(503, "busy");
  bekleyen++;
  try {
    return await ayir(istek, jpeg, x, y);
  } finally {
    bekleyen--;
  }
}

async function ayir(istek: Request, jpeg: string, x: number, y: number): Promise<Response> {
  let rgb: Buffer;
  try {
    rgb = await sharp(Buffer.from(jpeg, "base64"), { limitInputPixels: 2048 * 2048 }).resize(GIRDI, GIRDI, { fit: "fill" }).toColourspace("srgb").removeAlpha().raw().toBuffer();
    if (rgb.length !== GIRDI * GIRDI * 3) throw new Error("kanal");
  } catch {
    return hata(400, "invalid_image");
  }
  try {
    // Alıcı vazgeçtiyse sırası gelince hesap yapılmaz.
    const is = sira.then(() => (istek.signal.aborted ? null : yuzeyAyir(rgb, x, y)));
    sira = is.catch(() => {});
    const maske = await is;
    if (!maske) return hata(499, "aborted");
    return new Response(maske, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[tas-yuzey]", e instanceof Error ? e.message : e);
    return hata(503, "unavailable");
  }
}
