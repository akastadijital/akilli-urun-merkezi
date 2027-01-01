// Yüzey ucunun kapıları. Modelin kendisi depoda yoktur; burada taklit edilir.
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const model = vi.hoisted(() => ({ var: true, ayir: vi.fn(), izin: true }));
vi.mock("@/modules/yuzey/model", () => ({ GIRDI: 1024, yuzeyModeliVar: () => model.var, yuzeyAyir: model.ayir }));
vi.mock("@/lib/ai/yardimci-sinir", () => ({ yardimciSinir: () => async () => model.izin }));

const jpeg = async (g = 320, y = 240) => (await sharp({ create: { width: g, height: y, channels: 3, background: "#888" } }).jpeg().toBuffer()).toString("base64");
const gonder = (o: object, h: HeadersInit = { "content-type": "application/json" }) => POST(new Request("http://yerel/api/tas-yuzey", { method: "POST", headers: h, body: JSON.stringify(o) }));
const temel = async () => ({ sessionId: "oturum-123456", jpeg: await jpeg(), x: 0.4, y: 0.6 });

describe("POST /api/tas-yuzey", () => {
  beforeEach(() => {
    Object.assign(model, { var: true, izin: true });
    model.ayir.mockReset().mockResolvedValue(new Uint8Array(65536).fill(7));
  });

  it("maskeyi bayt olarak döndürür, saklanmaz", async () => {
    const r = await gonder(await temel());
    expect([r.status, r.headers.get("cache-control"), r.headers.get("content-type")]).toEqual([200, "no-store", "application/octet-stream"]);
    expect(new Uint8Array(await r.arrayBuffer())).toHaveLength(65536);
    const [rgb, x, y] = model.ayir.mock.calls[0];
    expect([rgb.length, x, y]).toEqual([1024 * 1024 * 3, 0.4, 0.6]);
  });
  it.each([["nokta dışarıda", { x: 1.2 }], ["nokta sayı değil", { y: "0.5" }], ["oturum yok", { sessionId: "" }], ["JPEG değil", { jpeg: "iVBORw0KGgo" }], ["bozuk JPEG", { jpeg: "/9j/AAAA" }]])("%s → 400", async (_a, o) => {
    expect((await gonder({ ...(await temel()), ...o })).status).toBe(400);
    expect(model.ayir).not.toHaveBeenCalled();
  });
  it("çok büyük kare çözülmeden reddedilir", async () => expect((await gonder({ ...(await temel()), jpeg: await jpeg(3000, 2000) })).status).toBe(400));
  it("büyük gövde 413, başka tür 415", async () => {
    expect((await gonder({ ...(await temel()), jpeg: `/9j/${"A".repeat(1_600_000)}` })).status).toBe(413);
    expect((await gonder(await temel(), { "content-type": "text/plain" })).status).toBe(415);
  });
  it("model yoksa ya da hata verirse 503, sınırda 429", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    model.ayir.mockRejectedValueOnce(new Error("bozuk"));
    expect((await gonder(await temel())).status).toBe(503);
    expect((await gonder(await temel())).status).toBe(200); // hata kuyruğu kilitlemez
    model.izin = false;
    expect((await gonder(await temel())).status).toBe(429);
    model.var = false;
    expect((await gonder(await temel())).status).toBe(503);
  });
  it("aynı anda gelen 20 istekten en çok 6'sı kabul edilir, sonra yer açılır", async () => {
    model.ayir.mockImplementation(() => new Promise((r) => setTimeout(r, 5, new Uint8Array(65536))));
    const t = await temel();
    const d = (await Promise.all(Array.from({ length: 20 }, () => gonder(t)))).map((r) => r.status);
    expect([d.filter((x) => x === 200).length, d.filter((x) => x === 503).length]).toEqual([6, 14]);
    expect(model.ayir).toHaveBeenCalledTimes(6);
    expect((await gonder(t)).status).toBe(200);
  });
  it("vazgeçen alıcı için hesap yapılmaz", async () => {
    const r = new Request("http://yerel/api/tas-yuzey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(await temel()), signal: AbortSignal.abort() });
    await POST(r).catch(() => {});
    expect(model.ayir).not.toHaveBeenCalled();
  });
});
