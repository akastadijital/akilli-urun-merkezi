import { afterEach, beforeEach, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ yetki: null as string | null, yazilan: [] as [string, string, unknown][], suzgec: [] as [string, unknown][], satir: [{ id: "b1" }] as unknown[], hata: null as null | { code: string } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(s.yetki ? { authorization: s.yetki } : {}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: () => ({
    from: (t: string) => {
      const z = {
        select: () => z,
        eq: (k: string, v: unknown) => (s.suzgec.push([k, v]), z),
        maybeSingle: async () => ({ data: { id: "f1" }, error: null }),
        update: (v: unknown) => (s.yazilan.push([t, "update", v]), z),
        insert: (v: unknown) => (s.yazilan.push([t, "insert", v]), z),
        upsert: (v: unknown) => (s.yazilan.push([t, "upsert", v]), z),
        delete: () => (s.yazilan.push([t, "delete", null]), z),
        then: (ok: (x: unknown) => unknown) => Promise.resolve({ data: s.satir, error: s.hata }).then(ok),
      };
      return z;
    },
  }),
}));
import { bayiKaydet, satisAdresiKaydet } from "./bayi-eylemleri";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ firma: "f", ...o })) f.set(k, v);
  return f;
};
const BOS = { adim: "bos" } as const;
const yeni = { ad: " Berlin GmbH ", kod: "berlin", whatsapp: "+49 151 0000 0000", eposta: "", dil: "de" };

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  Object.assign(s, { yetki: `Basic ${btoa("admin:parola")}`, yazilan: [], suzgec: [], satir: [{ id: "b1" }], hata: null });
});
afterEach(() => vi.unstubAllEnvs());

it("yeni bayi sade numarayla yazılır; iletişimsiz, bozuk kodlu, yetkisiz istek yazılmaz", async () => {
  expect(await bayiKaydet(BOS, fd(yeni))).toMatchObject({ adim: "tamam" });
  expect(s.yazilan).toEqual([["dealers", "insert", { name: "Berlin GmbH", whatsapp: "4915100000000", email: null, locale: "de", code: "berlin", company_id: "f1" }]]);
  for (const kotu of [{ whatsapp: "" }, { kod: "Berlin Nord" }, { ad: " " }, { dil: "xx" }, { eposta: "x" }]) expect(await bayiKaydet(BOS, fd({ ...yeni, ...kotu })), JSON.stringify(kotu)).toMatchObject({ adim: "hata" });
  s.yetki = null;
  expect(await bayiKaydet(BOS, fd(yeni))).toEqual({ adim: "hata", neden: "Yetkisiz." });
  expect(await satisAdresiKaydet(BOS, fd({ eposta: "a@b.example" }))).toEqual({ adim: "hata", neden: "Yetkisiz." });
  expect(s.yazilan).toHaveLength(1);
});
it("düzenlemede kod yazılmaz, yalnızca bu firmanın bayisi değişir", async () => {
  expect(await bayiKaydet(BOS, fd({ ...yeni, id: "b1", kod: "baska" }))).toMatchObject({ adim: "tamam" });
  expect(s.yazilan[0][2]).toEqual({ name: "Berlin GmbH", whatsapp: "4915100000000", email: null, locale: "de", active: false });
  expect(s.suzgec).toContainEqual(["company_id", "f1"]);
  s.satir = [];
  expect(await bayiKaydet(BOS, fd({ ...yeni, id: "yok" }))).toMatchObject({ adim: "hata" });
});
it("satış adresi yazılır, boşaltılınca silinir", async () => {
  expect(await satisAdresiKaydet(BOS, fd({ eposta: "Satis@Firma.example" }))).toMatchObject({ adim: "tamam" });
  expect(await satisAdresiKaydet(BOS, fd({ eposta: "" }))).toMatchObject({ adim: "tamam" });
  expect(await satisAdresiKaydet(BOS, fd({ eposta: "x" }))).toMatchObject({ adim: "hata" });
  expect(s.yazilan).toEqual([["lead_contacts", "upsert", { company_id: "f1", email: "satis@firma.example" }], ["lead_contacts", "delete", null]]);
});
