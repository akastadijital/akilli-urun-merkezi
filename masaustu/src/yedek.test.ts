import { mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SAKLANAN, yedekAl, yedekGerekli } from "./yedek";

const ZIP = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(40), Buffer.from([0x50, 0x4b, 5, 6]), Buffer.alloc(18)]);
const cevap = (govde: Buffer, durum = 200, ek: Record<string, string> = {}) => vi.fn(async () => new Response(new Uint8Array(govde), { status: durum, headers: ek })) as unknown as typeof fetch;
const SAAT = 60 * 60 * 1000;
let klasor: string;
beforeEach(async () => void (klasor = await mkdtemp(join(tmpdir(), "yedek-"))));
afterEach(() => rm(klasor, { recursive: true, force: true }));
const al = (getir: typeof fetch, simdi = new Date(2026, 11, 24, 9, 5, 7)) => yedekAl({ adres: "http://127.0.0.1:1", yetki: "Basic x", klasor, simdi, getir });

it("yetkiyle indirir, yazar; eksik dosya sayısını söyler", async () => {
  const getir = cevap(ZIP, 200, { "X-Atlanan-Dosya": "2", "X-Atlanan-Neden": encodeURIComponent("2 dosya depodan okunamadı (a, b)") });
  const r = await al(getir);
  expect(r).toMatchObject({ eksikDosya: 2, neden: "2 dosya depodan okunamadı (a, b)" });
  expect(await readdir(klasor)).toEqual(["urun-merkezi-yedek-2026-12-24-090507-eksik.zip"]);
  expect(getir).toHaveBeenCalledWith("http://127.0.0.1:1/admin/veri/indir", expect.objectContaining({ headers: { Authorization: "Basic x" } }));
});

it("hata cevabı ya da yarım dosya yedek sayılmaz, eskiler silinmez", async () => {
  for (let i = 10; i < 10 + SAKLANAN + 3; i++) await writeFile(join(klasor, `urun-merkezi-yedek-2026-11-${i}-090000.zip`), "x");
  const once = await readdir(klasor);
  await expect(al(cevap(Buffer.from("Yedek alınamadı"), 502))).rejects.toThrow("502");
  await expect(al(cevap(ZIP.subarray(0, 30)))).rejects.toThrow("eksik");
  await expect(al(cevap(Buffer.from("<html>giriş</html>".repeat(5))))).rejects.toThrow("eksik");
  expect(await readdir(klasor)).toEqual(once);
});

it(`en yeni ${SAKLANAN} yedek kalır; başka dosyaya dokunulmaz`, async () => {
  for (let i = 10; i < 10 + SAKLANAN; i++) await writeFile(join(klasor, `urun-merkezi-yedek-2026-11-${i}-090000.zip`), "x");
  await writeFile(join(klasor, "elle-saklanan.zip"), "x");
  await al(cevap(ZIP));
  const kalan = await readdir(klasor);
  expect(kalan).toContain("elle-saklanan.zip");
  expect(kalan).toContain("urun-merkezi-yedek-2026-12-24-090507.zip");
  expect(kalan).not.toContain("urun-merkezi-yedek-2026-11-10-090000.zip");
  expect(kalan).toHaveLength(SAKLANAN + 1);
});

it("eksik yedekler tam yedekleri düşürmez; saat geri alınmışsa yeni yedek silinmez", async () => {
  for (let i = 10; i < 10 + SAKLANAN; i++) await writeFile(join(klasor, `urun-merkezi-yedek-2026-11-${i}-090000.zip`), "x");
  for (let g = 1; g <= SAKLANAN + 2; g++) await al(vi.fn(async () => new Response(new Uint8Array(ZIP), { headers: { "X-Atlanan-Dosya": "1" } })) as unknown as typeof fetch, new Date(2026, 11, g));
  let kalan = await readdir(klasor);
  expect(kalan.filter((a) => a.endsWith("-eksik.zip"))).toHaveLength(SAKLANAN);
  expect(kalan).toHaveLength(2 * SAKLANAN);
  await al(cevap(ZIP), new Date(2020, 0, 1));
  kalan = await readdir(klasor);
  expect(kalan).toContain("urun-merkezi-yedek-2020-01-01-000000.zip");
});

it("eski sürümün yazdığı dosyasız eş, asıl yedekle birlikte silinir", async () => {
  await al(cevap(ZIP), new Date(2026, 9, 1));
  await writeFile(join(klasor, "urun-merkezi-yedek-2026-10-01-000000-dosyasiz.zip"), "x");
  for (let g = 1; g <= SAKLANAN; g++) await al(vi.fn(async () => new Response(new Uint8Array(ZIP))) as unknown as typeof fetch, new Date(2026, 10, g));
  expect((await readdir(klasor)).filter((a) => a.includes("2026-10"))).toEqual([]);
});

it("60 günden eski yedek, tam yedek alınınca silinir; eksik yedek onu düşürmez", async () => {
  await writeFile(join(klasor, "urun-merkezi-yedek-2026-10-01-090000.zip"), "x");
  await writeFile(join(klasor, "urun-merkezi-yedek-2026-11-20-090000.zip"), "x");
  await al(cevap(ZIP, 200, { "X-Atlanan-Dosya": "1" }));
  expect(await readdir(klasor)).toHaveLength(3);
  await al(cevap(ZIP), new Date(2026, 11, 24, 10));
  expect((await readdir(klasor)).filter((a) => !a.includes("2026-12"))).toEqual(["urun-merkezi-yedek-2026-11-20-090000.zip"]);
});

it("günde bir: klasör yoksa ya da son yedek 20 saatten eskiyse gerekir", async () => {
  expect(await yedekGerekli(join(klasor, "yok"))).toBe(true);
  const { yol } = await al(cevap(ZIP));
  const simdi = Date.now();
  const yas = async (ms: number) => {
    await utimes(yol, new Date(simdi - ms), new Date(simdi - ms));
    return yedekGerekli(klasor, simdi);
  };
  expect(await yas(SAAT)).toBe(false);
  expect(await yas(21 * SAAT)).toBe(true);
  expect(await yas(-5 * SAAT)).toBe(true);
});
