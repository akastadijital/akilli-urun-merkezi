import { prerender } from "react-dom/static.edge";
import { expect, it, vi } from "vitest";

const plaka = (code: string, stock: number) => ({ code, stock, lot: code.toUpperCase(), name_tr: `Taş ${code}`, name_en: null, kind: "mermer", finish: "cilali", width_cm: 300, height_cm: 190, thickness_mm: 20, status: "published" });
vi.mock("@/app/(site)/site", () => ({ SITE_URL: "https://ornek.test", MARKA: "X" }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({ notFound: () => null }));
vi.mock("./veri", () => ({
  tasFirmasi: async () => ({ tamam: true, veri: { id: "f", slug: "tas-a", name: "Taş A", published: true, stone_slabs: [plaka("p1", 3), plaka("p2", 1), { ...plaka("p3", 9), status: "draft" }] } }),
}));
import Sayfa from "./[firma]/etiketler/page";

const ciz = async (q: Record<string, string>) => {
  const el = await Sayfa({ params: Promise.resolve({ firma: "tas-a" }), searchParams: Promise.resolve(q) } as never);
  return new Response((await prerender(el)).prelude).text();
};
const sayi = (h: string, r: RegExp) => (h.match(r) ?? []).length;

it("stoktaki plaka sayısı kadar etiket basılır; adet adresten değişir, metin adedi söyler", async () => {
  const h = await ciz({});
  expect(sayi(h, /<svg/g)).toBe(4);
  expect(h).toMatch(/4(<!-- -->)? etiket, (<!-- -->)?1/);
  const az = await ciz({ a_p1: "10", a_p2: "0" });
  expect(sayi(az, /<svg/g)).toBe(10);
  expect(az).toMatch(/10(<!-- -->)? etiket, (<!-- -->)?2/);
  expect(h).not.toContain("Taş p3");
});
it("aynı lotun bütün etiketleri aynı QR çizimini gösterir", async () => {
  const h = await ciz({});
  expect(sayi(h, /id="qr-p1"/g)).toBe(1);
  expect(sayi(h, /href="#qr-p1"/g)).toBe(2);
  expect(sayi(h, /id="qr-p2"/g)).toBe(1);
});
