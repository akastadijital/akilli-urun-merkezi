import { afterEach, beforeEach, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ rpc: vi.fn(), var: true }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => (s.var ? { rpc: s.rpc } : null) }));
import { jetonOzeti, jetonUret } from "@/modules/onay/jeton";
import { erisim, musteriEsle, ORNEK_JETON, type HamFirma } from "./veri";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.example");
  Object.assign(s, { var: true });
  s.rpc.mockReset().mockResolvedValue({ data: "firma-a", error: null });
});
afterEach(() => vi.unstubAllEnvs());

it("erişim: ham jeton veritabanına gitmez, yalnızca özeti; firma veritabanından gelir", async () => {
  const { jeton } = jetonUret();
  expect(await erisim(jeton)).toEqual({ durum: "tamam", firma: "firma-a" });
  expect(s.rpc).toHaveBeenCalledExactlyOnceWith("musteri_baglantisi_oku", { jeton_ozeti: jetonOzeti(jeton) });
});
it("erişim: biçimsiz jeton sorulmaz; bilinmeyen jeton yok; arıza yok sayılmaz", async () => {
  expect(await erisim("kisa")).toEqual({ durum: "yok" });
  expect(s.rpc).not.toHaveBeenCalled();
  s.rpc.mockResolvedValue({ data: null, error: null });
  expect(await erisim(jetonUret().jeton)).toEqual({ durum: "yok" });
  s.rpc.mockResolvedValue({ data: null, error: { code: "x" } });
  expect(await erisim(jetonUret().jeton)).toEqual({ durum: "hata" });
  s.rpc.mockRejectedValue(new Error("ağ"));
  expect(await erisim(jetonUret().jeton)).toEqual({ durum: "hata" });
  s.var = false;
  expect(await erisim(jetonUret().jeton)).toEqual({ durum: "hata" });
});
it("örnek jeton veritabanı varken hiçbir şey açmaz", async () => {
  s.rpc.mockResolvedValue({ data: null, error: null });
  expect(await erisim(ORNEK_JETON)).toEqual({ durum: "yok" });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  expect(await erisim(ORNEK_JETON)).toMatchObject({ durum: "tamam" });
});

const urun = (slug: string, status: string, ek: Partial<HamFirma["products"][number]> = {}) => ({ slug, name: slug, model: null, status, demo_until: null, manuals: [], ...ek });
it("satış demosu ve arşiv gösterilmez; yayındaki önce; onaylayan son onaydan; doğrulanmamış alan adı yazılmaz", () => {
  const v = musteriEsle({
    name: "F",
    custom_domain: "qr.f.example",
    domain_verified_at: null,
    products: [
      urun("a-taslak", "draft"),
      urun("demo", "draft", { demo_until: "2027-01-01" }),
      urun("arsiv", "archived"),
      urun("z-yayin", "published", {
        manuals: [
          { locale: "tr", revision: "1", status: "superseded", created_at: "2026-01-01", approvals: [] },
          { locale: "de", revision: "3", status: "draft", created_at: "2026-03-01", approvals: [] },
          { locale: "tr", revision: "2", status: "published", created_at: "2026-02-01", approvals: [{ approved_by: "eski", approved_at: "2026-02-01" }, { approved_by: "yeni", approved_at: "2026-02-02" }] },
        ],
      }),
    ],
  });
  expect(v.alanAdi).toBeNull();
  expect(v.urunler.map((u) => u.slug)).toEqual(["z-yayin", "a-taslak"]);
  expect(v.urunler[0].kilavuzlar.map((k) => [k.revizyon, k.durum, k.onay?.kim ?? null])).toEqual([["2", "yayında", "yeni"], ["3", "hazırlanıyor", null], ["1", "önceki revizyon", null]]);
});
