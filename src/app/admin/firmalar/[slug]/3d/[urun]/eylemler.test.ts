import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const baslik = vi.hoisted(() => ({ authorization: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(baslik.authorization ? { authorization: baslik.authorization } : {}),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

// Sahte Supabase: her sorgu zinciri kaydedilir; sonuç tablo + işleme göre verilir.
type Islem = { tablo: string; islem: string; deger?: unknown; suzgec: [string, unknown][] };
const db = vi.hoisted(() => ({
  istemci: null as unknown,
  urunVar: true,
  etiketler: ["basinc_sensoru", "kontrol_paneli", "acil_stop", "konveyor", "govde"],
  kayitlar: [] as Islem[],
  depo: [] as string[],
  depoHatasi: null as { message: string } | null,
  insertHatasi: null as { message: string } | null,
}));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => db.istemci }));

import { modelKaldir, modelYukle, parcaKaydet, parcalariEkle, tanimaHazirla } from "./eylemler";

function sorgu(tablo: string) {
  const k: Islem = { tablo, islem: "select", suzgec: [] };
  const sonuc = () => {
    if (k.islem === "select" && tablo === "products") return { data: db.urunVar ? { id: "u1" } : null, error: null };
    if (k.islem === "select" && tablo === "parts") return { data: db.etiketler.map((tag) => ({ tag })), error: null };
    if (k.islem === "insert") return { data: null, error: db.insertHatasi };
    if (k.islem === "update" && tablo === "parts") return { data: db.etiketler.includes(String(k.suzgec.find(([a]) => a === "tag")?.[1])) ? [{}] : [], error: db.insertHatasi };
    if (k.islem === "upsert") return { data: (k.deger as unknown[]).map(() => ({})), error: null };
    return { data: null, error: null };
  };
  const b: Record<string, unknown> = {
    select: () => b,
    eq: (a: string, v: unknown) => (k.suzgec.push([a, v]), b),
    insert: (v: unknown) => ((k.islem = "insert"), (k.deger = v), db.kayitlar.push(k), b),
    update: (v: unknown) => ((k.islem = "update"), (k.deger = v), db.kayitlar.push(k), b),
    upsert: (v: unknown) => ((k.islem = "upsert"), (k.deger = v), db.kayitlar.push(k), b),
    delete: () => ((k.islem = "delete"), db.kayitlar.push(k), b),
    maybeSingle: async () => sonuc(),
    then: (ok: (x: unknown) => unknown) => Promise.resolve(sonuc()).then(ok),
  };
  return b;
}
const sahteIstemci = () => ({
  from: sorgu,
  storage: {
    from: (kova: string) => ({
      upload: async (yol: string) => (db.depoHatasi ? { error: db.depoHatasi } : (db.depo.push(`${kova}:${yol}`), { error: null })),
      remove: async () => ({ error: null }),
      getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://cdn.test/storage/v1/object/public/${kova}/${yol}` } }),
    }),
  },
});

const basic = (k: string, p: string) => `Basic ${btoa(`${k}:${p}`)}`;
const ORNEK = readFileSync("public/3d/ornek-pk-200.glb");
const glb = (b: Uint8Array = ORNEK, ad = "PK-200 Model.glb") => new File([new Uint8Array(b)], ad, { type: "model/gltf-binary" });
const form = (o: Record<string, string | File | string[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  return fd;
};
const temel = { firma: "ornek-makine", urun: "pk-200" };

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  baslik.authorization = basic("admin", "parola");
  db.istemci = sahteIstemci();
  db.urunVar = true;
  db.etiketler = ["basinc_sensoru", "kontrol_paneli", "acil_stop", "konveyor", "govde"];
  db.kayitlar = [];
  db.depo = [];
  db.depoHatasi = null;
  db.insertHatasi = null;
});
afterEach(() => vi.unstubAllEnvs());

describe("3D model yükleme eylemi", () => {
  it("yetkisiz, geçersiz adres, başka firmanın ürünü: hiçbir şey yazılmaz", async () => {
    baslik.authorization = basic("admin", "yanlis");
    expect((await modelYukle({ adim: "bos" }, form({ ...temel, model: glb() }))).adim).toBe("hata");
    baslik.authorization = basic("admin", "parola");
    expect((await modelYukle({ adim: "bos" }, form({ firma: "../x", urun: "pk-200", model: glb() }))).adim).toBe("hata");
    db.urunVar = false;
    const r = await modelYukle({ adim: "bos" }, form({ ...temel, model: glb() }));
    expect(r).toMatchObject({ adim: "hata", hatalar: ["Ürün bulunamadı."] });
    expect(db.depo).toEqual([]);
    expect(db.kayitlar).toEqual([]);
  });

  it("geçerli GLB: iki kovaya yazılır, assets_3d kaydı ve ürün işareti aynı adres", async () => {
    const r = await modelYukle({ adim: "bos" }, form({ ...temel, model: glb() }));
    expect(r.adim).toBe("tamam");
    if (r.adim !== "tamam") return;
    expect(r.ozet).toMatch(/^5 parça, 12\.916 üçgen/);
    expect(r.eksikParcalar).toEqual([]);
    expect(db.depo).toHaveLength(2);
    expect(db.depo[0]).toMatch(/^kaynak:ornek-makine\/3d\/[0-9a-f]{12}-pk-200-model\.glb$/);
    expect(db.depo[1].replace("yayin:", "")).toBe(db.depo[0].replace("kaynak:", ""));
    const ins = db.kayitlar.find((k) => k.tablo === "assets_3d" && k.islem === "insert")!;
    expect(ins.deger).toEqual({ product_id: "u1", glb_url: r.adres, size_bytes: ORNEK.length });
    const upd = db.kayitlar.find((k) => k.tablo === "products" && k.islem === "update")!;
    expect(upd.deger).toEqual({ model_3d_url: r.adres });
    expect(upd.suzgec).toEqual([["id", "u1"]]);
  });

  it("denetimden geçmeyen GLB depoya hiç yazılmaz: eksik parça, bozuk dosya, .glb olmayan, 5 MB üstü", async () => {
    db.etiketler = [...db.etiketler, "isitici"];
    const r = await modelYukle({ adim: "bos" }, form({ ...temel, model: glb() }));
    expect(r.adim === "hata" && r.hatalar.join(" ")).toMatch(/isitici/);
    db.etiketler = [];
    for (const d of [glb(ORNEK.subarray(0, 100)), glb(ORNEK, "model.gltf"), glb(new Uint8Array(5 * 1024 * 1024 + 1))]) {
      expect((await modelYukle({ adim: "bos" }, form({ ...temel, model: d }))).adim).toBe("hata");
    }
    expect(db.depo).toEqual([]);
    expect(db.kayitlar.filter((k) => k.islem !== "select")).toEqual([]);
  });

  it("parça listesi boşsa model yüklenir ve modeldeki parçalar eklenmek üzere listelenir", async () => {
    db.etiketler = [];
    const r = await modelYukle({ adim: "bos" }, form({ ...temel, model: glb() }));
    expect(r.adim === "tamam" && r.eksikParcalar.sort()).toEqual(["acil_stop", "basinc_sensoru", "govde", "kontrol_paneli", "konveyor"]);
  });

  it("depo GLB türünü reddederse migration'ı söyler, kayıt yazılmaz", async () => {
    db.depoHatasi = { message: "mime type model/gltf-binary is not supported" };
    const r = await modelYukle({ adim: "bos" }, form({ ...temel, model: glb() }));
    expect(r.adim === "hata" && r.hatalar[0]).toMatch(/20261220090000_core_3d_model/);
    expect(db.kayitlar.filter((k) => k.islem !== "select")).toEqual([]);
  });

  it("kaldır: ürün işareti boşalır, model kayıtları silinir", async () => {
    expect(await modelKaldir({ adim: "bos" }, form(temel))).toEqual({ adim: "bos" });
    expect(db.kayitlar.map((k) => `${k.tablo}:${k.islem}`)).toEqual(["products:update", "assets_3d:delete"]);
    expect(db.kayitlar[0].deger).toEqual({ model_3d_url: null });
  });
});

describe("modeldeki parçaları listeye ekleme", () => {
  it("adı yazılanlar eklenir, boş ad atlanır; geçersiz etiket ve uzun ad reddedilir", async () => {
    const r = await parcalariEkle(
      { adim: "bos" },
      form({ ...temel, tag: ["isitici", "fan"], "ad:isitici": " Isıtıcı ", "ad:fan": "" }),
    );
    expect(r).toEqual({ adim: "tamam", eklenen: 1 });
    expect(db.kayitlar.find((k) => k.islem === "upsert")!.deger).toEqual([{ product_id: "u1", tag: "isitici", label: "Isıtıcı" }]);
    expect((await parcalariEkle({ adim: "bos" }, form({ ...temel, tag: "Kötü Ad", "ad:Kötü Ad": "x" }))).adim).toBe("hata");
    expect((await parcalariEkle({ adim: "bos" }, form({ ...temel, tag: "fan", "ad:fan": "x".repeat(81) }))).adim).toBe("hata");
    expect((await parcalariEkle({ adim: "bos" }, form({ ...temel, tag: "fan", "ad:fan": "" }))).adim).toBe("hata");
  });
});

describe("parça bilgisi eylemi", () => {
  const f = { ...temel, tag: "konveyor", ad: "Konveyör", ad_en: "Conveyor", sku: "200-CB-04", stok: "tedarik", gun: "5" };
  it("yalnızca bu ürünün bu parçası güncellenir; stok bugünün tarihini alır", async () => {
    expect(await parcaKaydet({ adim: "bos" }, form(f))).toEqual({ adim: "tamam" });
    expect(db.kayitlar).toHaveLength(1);
    const k = db.kayitlar[0];
    expect(k).toMatchObject({ tablo: "parts", islem: "update", suzgec: [["product_id", "u1"], ["tag", "konveyor"]] });
    expect(k.deger).toMatchObject({ label: "Konveyör", labels: { en: "Conveyor" }, sku: "200-CB-04", stock_status: "tedarik", lead_days: 5 });
    expect((k.deger as { stock_date: string }).stock_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await parcaKaydet({ adim: "bos" }, form({ ...f, stok: "", gun: "" }));
    expect(db.kayitlar[1].deger).toMatchObject({ stock_status: null, lead_days: null, stock_date: null });
  });
  it("yetkisiz, bozuk girdi, olmayan parça ve eksik migration açıkça reddedilir", async () => {
    baslik.authorization = null;
    expect(await parcaKaydet({ adim: "bos" }, form(f))).toMatchObject({ neden: "Yetkisiz." });
    baslik.authorization = basic("admin", "parola");
    expect(await parcaKaydet({ adim: "bos" }, form({ ...f, sku: "<x>" }))).toMatchObject({ adim: "hata" });
    expect(db.kayitlar).toEqual([]);
    expect(await parcaKaydet({ adim: "bos" }, form({ ...f, tag: "yok_parca" }))).toMatchObject({ neden: expect.stringContaining("bulunamadı") });
    db.insertHatasi = { message: "x", code: "PGRST204" } as never;
    expect(await parcaKaydet({ adim: "bos" }, form(f))).toMatchObject({ neden: expect.stringContaining("core_parca_bilgisi") });
  });
});

describe("tanimaHazirla", () => {
  it("yetkisiz, geçersiz ya da model dosyası olmayan kurulumda hiçbir şey yazmaz", async () => {
    vi.stubEnv("PARCA_MODEL_YOLU", "yok/parca-tanima.onnx");
    baslik.authorization = null;
    expect(await tanimaHazirla("ornek-makine", "pk-200", "govde")).toEqual({ adim: "hata", neden: "Yetkisiz." });
    baslik.authorization = basic("panel", "gizli");
    vi.stubEnv("ADMIN_KULLANICI", "panel");
    vi.stubEnv("ADMIN_PAROLA", "gizli");
    expect(await tanimaHazirla("../x", "pk-200", "govde")).toMatchObject({ neden: "Geçersiz istek." });
    expect(await tanimaHazirla("ornek-makine", "pk-200", "Gövde")).toMatchObject({ neden: "Geçersiz istek." });
    expect(await tanimaHazirla("ornek-makine", "pk-200", "govde")).toMatchObject({ neden: expect.stringContaining("modeli bu kurulumda yok") });
    expect(db.kayitlar).toEqual([]);
  });
});
