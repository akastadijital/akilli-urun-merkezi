import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, it } from "vitest";
import { onaysizGlbleriSil } from "./glb-temizlik";

const SIMDI = Date.parse("2026-12-31T12:00:00Z");
const ad = (c: string) => `${c.repeat(12)}-m.glb`;

function sahte(o: { kullanilan?: Record<string, string>; hataliTablo?: string } = {}) {
  const depo: Record<string, { name: string; created_at: string }[]> = {
    yayin: [
      { name: ad("a"), created_at: "2026-12-01T00:00:00Z" },
      { name: ad("b"), created_at: "2026-12-01T00:00:00Z" }, // aslı özel kovada yok
      { name: ad("c"), created_at: "2026-12-31T11:00:00Z" }, // yeni
      { name: "elle.glb", created_at: "2026-12-01T00:00:00Z" }, // bizim ad biçimimiz değil
    ],
    kaynak: [ad("a"), ad("c"), "elle.glb"].map((name) => ({ name, created_at: "2026-12-01T00:00:00Z" })),
  };
  const silinen: string[] = [];
  const sb = {
    storage: {
      from: (kova: string) => ({
        getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://x.co/yayin/${yol}` } }),
        list: async (k: string) => ({ data: k === "" ? [{ name: "firma", id: null }] : depo[kova].map((x) => ({ ...x, id: x.name })), error: null }),
        remove: async (y: string[]) => (silinen.push(...y.map((x) => `${kova}/${x}`)), { data: [], error: null }),
      }),
    },
    from: (tablo: string) => {
      const sonuc = (adres: string) => ({
        limit: async () => (o.hataliTablo === tablo ? { data: null, error: { code: "PGRST205" } } : { data: adres.includes(o.kullanilan?.[tablo] ?? "yok") ? [{}] : [], error: null }),
      });
      return { select: () => ({ eq: (_: string, v: string) => sonuc(v), contains: (_: string, v: string) => sonuc(v) }) };
    },
  };
  return { sb: sb as unknown as SupabaseClient, silinen };
}

it("yalnızca onayda geçmeyen, bir günden eski ve aslı özel kovada duran dosya açık kovadan kalkar", async () => {
  const x = sahte();
  expect(await onaysizGlbleriSil(x.sb, SIMDI)).toBe(1);
  expect(x.silinen).toEqual([`yayin/firma/3d/${ad("a")}`]);
});
it.each(["assets_3d", "products", "model_approvals", "model_unapproved"])("%s kaydında geçen dosya durur", async (t) => {
  const x = sahte({ kullanilan: { [t]: ad("a") } });
  expect(await onaysizGlbleriSil(x.sb, SIMDI)).toBe(0);
  expect(x.silinen).toEqual([]);
});
it("onay tablosu okunamazsa hiçbir şey silinmez", async () => {
  const x = sahte({ hataliTablo: "model_approvals" });
  await expect(onaysizGlbleriSil(x.sb, SIMDI)).rejects.toMatchObject({ code: "PGRST205" });
  expect(x.silinen).toEqual([]);
});
