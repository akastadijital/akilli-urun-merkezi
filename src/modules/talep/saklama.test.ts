import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import { eskiIstekleriSil, sahipsizEkleriSil } from "./saklama";

const YOL = "a/istek/T-ACXK22.pdf";
function sahte(o: { depo?: string[]; silmeHatasi?: boolean; etkisiz?: boolean; listeHatasi?: boolean; migrationYok?: boolean } = {}) {
  const depo = new Set(o.depo ?? [YOL]);
  const olay: string[] = [];
  const sb = {
    rpc: async (f: string, a?: { p_no: string }) => {
      if (o.migrationYok) return { data: null, error: { code: "PGRST202" } };
      if (f === "suresi_gecen_istekler") return { data: [{ no: "T-ACXK22", file_path: YOL }], error: null };
      olay.push(`kayıt ${a!.p_no}`);
      return { data: true, error: null };
    },
    storage: {
      from: (kova: string) => ({
        remove: async ([yol]: string[]) => {
          olay.push(`dosya ${kova}/${yol}`);
          if (o.silmeHatasi) return { data: null, error: { message: "x" } };
          if (!o.etkisiz) depo.delete(yol);
          return { data: [], error: null };
        },
        list: async (klasor: string, s: { search: string }) =>
          o.listeHatasi
            ? { data: null, error: { message: "x" } }
            : { data: [...depo].filter((y) => y.startsWith(`${klasor}/`) && y.includes(s.search)).map((y) => ({ name: y.split("/").pop() })), error: null },
      }),
    },
  };
  return { sb: sb as unknown as SupabaseClient, olay, depo };
}
afterEach(() => vi.unstubAllEnvs());

it("önce dosya, sonra kayıt silinir; hiç yüklenmemiş dosyanın kaydı da silinir", async () => {
  const x = sahte();
  expect(await eskiIstekleriSil(x.sb)).toEqual({ silinen: 1, kalan: 0 });
  expect(x.olay).toEqual([`dosya kaynak/${YOL}`, "kayıt T-ACXK22"]);
  expect(await eskiIstekleriSil(sahte({ depo: [] }).sb)).toEqual({ silinen: 1, kalan: 0 });
});

it.each([{ silmeHatasi: true }, { etkisiz: true }, { listeHatasi: true }])("dosyanın gittiği görülmezse kayıt durur: %j", async (o) => {
  const x = sahte(o);
  expect(await eskiIstekleriSil(x.sb)).toEqual({ silinen: 0, kalan: 1 });
  expect(x.olay).toEqual([`dosya kaynak/${YOL}`]);
});

it("migration uygulanmamışsa dosyaya dokunulmaz", async () => {
  const x = sahte({ migrationYok: true });
  await expect(eskiIstekleriSil(x.sb)).rejects.toMatchObject({ code: "PGRST202" });
  expect([...x.depo]).toEqual([YOL]);
});

it("kaydı olmayan istek eki yedi gün sonra silinir; kayıtlı, yeni ve başka dosyalara dokunulmaz; kayıt okunamazsa silinmez", async () => {
  const simdi = Date.parse("2026-12-31T00:00:00Z");
  const eski = "2026-12-01T00:00:00Z";
  const dosyalar: Record<string, { name: string; id: string | null; created_at?: string }[]> = {
    "": [{ name: "a", id: null }, { name: "b", id: null }, { name: "x.pdf", id: "1", created_at: eski }],
    "a/istek": [
      { name: "T-ACXK22.pdf", id: "1", created_at: eski },
      { name: "T-YETMXX.pdf", id: "2", created_at: eski },
      { name: "T-YENYYY.pdf", id: "3", created_at: "2026-12-30T00:00:00Z" },
      { name: "baska.pdf", id: "4", created_at: eski },
    ],
  };
  const silinen: string[] = [];
  const sb = (hata: unknown) =>
    ({
      from: () => ({ select: () => ({ in: async (_: string, l: string[]) => ({ data: hata ? null : l.filter((x) => x.includes("ACXK22")).map((file_path) => ({ file_path })), error: hata }) }) }),
      storage: { from: () => ({ list: async (o: string) => ({ data: dosyalar[o] ?? [], error: null }), remove: async (l: string[]) => (silinen.push(...l), { data: [], error: null }) }) },
    }) as unknown as SupabaseClient;
  await expect(sahipsizEkleriSil(sb({ message: "x" }), simdi)).rejects.toBeTruthy();
  expect(silinen).toEqual([]);
  expect(await sahipsizEkleriSil(sb(null), simdi)).toBe(1);
  expect(silinen).toEqual(["a/istek/T-YETMXX.pdf"]);
});

it("sunucu açılışında yalnızca üretimde ve Node'da zamanlanır", async () => {
  const saat = vi.spyOn(globalThis, "setTimeout").mockReturnValue({ unref: () => undefined } as unknown as ReturnType<typeof setTimeout>);
  const { register } = await import("../../instrumentation");
  vi.stubEnv("NEXT_RUNTIME", "edge");
  vi.stubEnv("NODE_ENV", "production");
  await register();
  expect(saat).not.toHaveBeenCalled();
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  await register();
  expect(saat).toHaveBeenCalledTimes(1);
  saat.mockRestore();
});
