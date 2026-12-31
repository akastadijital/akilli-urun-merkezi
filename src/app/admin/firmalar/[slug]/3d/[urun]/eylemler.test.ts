import { createHash } from "node:crypto";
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
  taslak: null as { glb_path: string | null; parts: unknown[] | null } | null,
  taslakHatasi: null as { message: string; code: string } | null,
  canliModel: null as string | null,
  rpc: [] as [string, Record<string, unknown>][],
  rpcHatasi: null as { message: string; code: string } | null,
  silinen: [] as string[],
}));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => db.istemci }));

import { modelKaldir, modelOnayla, modelYukle, parcaKaydet, parcalariEkle, tanimaHazirla, taslakSil } from "./eylemler";

function sorgu(tablo: string) {
  const k: Islem = { tablo, islem: "select", suzgec: [] };
  const sonuc = () => {
    if (k.islem === "select" && tablo === "products") return { data: db.urunVar ? { id: "u1" } : null, error: null };
    if (k.islem === "select" && tablo === "parts") return { data: db.etiketler.map((tag) => ({ tag, label: tag, labels: {}, sku: null })), error: null };
    if (k.islem === "select" && tablo === "model_drafts") return { data: db.taslak, error: db.taslakHatasi };
    if (k.islem === "select" && tablo === "assets_3d") return { data: db.canliModel ? [{ glb_url: db.canliModel }] : [], error: null };
    if (k.islem === "insert") return { data: null, error: db.insertHatasi };
    if (k.islem === "update" && tablo === "parts") return { data: db.etiketler.includes(String(k.suzgec.find(([a]) => a === "tag")?.[1])) ? [{}] : [], error: db.insertHatasi };
    if (k.islem === "upsert") return { data: null, error: db.insertHatasi };
    return { data: null, error: null };
  };
  const b: Record<string, unknown> = {
    select: () => b,
    order: () => b,
    limit: () => b,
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
  rpc: async (ad: string, a: Record<string, unknown>) => (db.rpc.push([ad, a]), { data: null, error: db.rpcHatasi }),
  storage: {
    from: (kova: string) => ({
      upload: async (yol: string) => (db.depoHatasi ? { error: db.depoHatasi } : (db.depo.push(`${kova}:${yol}`), { error: null })),
      remove: async (y: string[]) => (db.silinen.push(...y.map((x) => `${kova}:${x}`)), { error: null }),
      download: async (yol: string) => (kova === "kaynak" && yol === TASLAK_YOLU ? { data: new Blob([new Uint8Array(ORNEK)]), error: null } : { data: null, error: { message: "yok" } }),
      getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://cdn.test/storage/v1/object/public/${kova}/${yol}` } }),
    }),
  },
});

const basic = (k: string, p: string) => `Basic ${btoa(`${k}:${p}`)}`;
const TASLAK_YOLU = "ornek-makine/3d/0123456789ab-yeni.glb";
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
  db.taslak = null;
  db.taslakHatasi = null;
  db.canliModel = null;
  db.rpc = [];
  db.rpcHatasi = null;
  db.silinen = [];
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

  it("geçerli GLB: yalnızca özel kovaya ve taslağa yazılır; yayındaki model, ürün işareti ve açık kova değişmez", async () => {
    const r = await modelYukle({ adim: "bos" }, form({ ...temel, model: glb() }));
    expect(r.adim).toBe("tamam");
    if (r.adim !== "tamam") return;
    expect(r.ozet).toMatch(/^5 parça, 12\.916 üçgen/);
    expect(r.eksikParcalar).toEqual([]);
    expect(db.depo).toHaveLength(1);
    expect(db.depo[0]).toMatch(/^kaynak:ornek-makine\/3d\/[0-9a-f]{12}-pk-200-model\.glb$/);
    expect(db.kayitlar.map((k) => `${k.tablo}:${k.islem}`)).toEqual(["model_drafts:upsert"]);
    expect(db.kayitlar[0].deger).toMatchObject({ product_id: "u1", glb_path: db.depo[0].slice(7), glb_sha256: createHash("sha256").update(ORNEK).digest("hex"), size_bytes: ORNEK.length });
  });

  it("onay kuralı veritabanında yoksa (migration) hiçbir şey yüklenmez; eski yoldan yayına dönülmez", async () => {
    db.taslakHatasi = { message: "x", code: "PGRST205" };
    const r = await modelYukle({ adim: "bos" }, form({ ...temel, model: glb() }));
    expect(r.adim === "hata" && r.hatalar[0]).toMatch(/20270109090000_core_3d_onay/);
    expect(await parcalariEkle({ adim: "bos" }, form({ ...temel, tag: "fan", "ad:fan": "Fan" }))).toMatchObject({ neden: expect.stringContaining("20270109090000") });
    expect([db.depo, db.kayitlar]).toEqual([[], []]);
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
    expect(db.kayitlar.map((k) => `${k.tablo}:${k.islem}`)).toEqual(["model_drafts:upsert"]);
    const parts = (db.kayitlar[0].deger as { parts: { tag: string }[] }).parts;
    expect(parts).toHaveLength(6);
    expect(parts.find((p) => p.tag === "isitici")).toEqual({ tag: "isitici", label: "Isıtıcı", labels: {}, sku: null });
    expect((await parcalariEkle({ adim: "bos" }, form({ ...temel, tag: "Kötü Ad", "ad:Kötü Ad": "x" }))).adim).toBe("hata");
    expect((await parcalariEkle({ adim: "bos" }, form({ ...temel, tag: "fan", "ad:fan": "x".repeat(81) }))).adim).toBe("hata");
    expect((await parcalariEkle({ adim: "bos" }, form({ ...temel, tag: "fan", "ad:fan": "" }))).adim).toBe("hata");
  });
});

describe("parça bilgisi eylemi", () => {
  const f = { ...temel, tag: "konveyor", ad: "Konveyör", ad_en: "Conveyor", sku: "200-CB-04", stok: "tedarik", gun: "5" };
  it("stok hemen yazılır; ad, çeviri ve numara yalnızca onay bekleyen taslağa", async () => {
    expect(await parcaKaydet({ adim: "bos" }, form(f))).toEqual({ adim: "tamam", not: expect.stringContaining("üretici onayı") });
    expect(db.kayitlar.map((k) => `${k.tablo}:${k.islem}`)).toEqual(["parts:update", "model_drafts:upsert"]);
    const k = db.kayitlar[0];
    expect(k.suzgec).toEqual([["product_id", "u1"], ["tag", "konveyor"]]);
    expect(k.deger).toEqual({ stock_status: "tedarik", lead_days: 5, stock_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect((db.kayitlar[1].deger as { parts: { tag: string }[] }).parts.find((p) => p.tag === "konveyor")).toEqual({ tag: "konveyor", label: "Konveyör", labels: { en: "Conveyor" }, sku: "200-CB-04" });
  });
  it("yalnız stok değişirse taslak açılmaz; ad eski hâline dönerse taslak silinir", async () => {
    expect(await parcaKaydet({ adim: "bos" }, form({ ...temel, tag: "govde", ad: "govde", stok: "", gun: "" }))).toEqual({ adim: "tamam" });
    expect(db.kayitlar.map((k) => [k.tablo, k.deger])).toEqual([["parts", { stock_status: null, lead_days: null, stock_date: null }]]);
    db.taslak = { glb_path: null, parts: db.etiketler.map((tag) => ({ tag, label: tag === "govde" ? "Kasa" : tag })) };
    await parcaKaydet({ adim: "bos" }, form({ ...temel, tag: "govde", ad: "govde" }));
    expect(`${db.kayitlar.at(-1)!.tablo}:${db.kayitlar.at(-1)!.islem}`).toBe("model_drafts:delete");
    // Yeni model de bekliyorsa taslak durur, yalnız parça değişikliği çıkar. upsert olmaz: veritabanı "yol ya da parça" ister.
    db.taslak = { ...db.taslak, glb_path: "ornek-makine/3d/aaaaaaaaaaaa-m.glb" };
    expect(await parcaKaydet({ adim: "bos" }, form({ ...temel, tag: "govde", ad: "govde" }))).toMatchObject({ adim: "tamam" });
    expect(db.kayitlar.at(-1)).toMatchObject({ tablo: "model_drafts", islem: "update", deger: { parts: null }, suzgec: [["product_id", "u1"]] });
  });
  it("yetkisiz, bozuk girdi, olmayan parça ve eksik migration açıkça reddedilir", async () => {
    baslik.authorization = null;
    expect(await parcaKaydet({ adim: "bos" }, form(f))).toMatchObject({ neden: "Yetkisiz." });
    baslik.authorization = basic("admin", "parola");
    expect(await parcaKaydet({ adim: "bos" }, form({ ...f, sku: "<x>" }))).toMatchObject({ adim: "hata" });
    expect(db.kayitlar).toEqual([]);
    expect(await parcaKaydet({ adim: "bos" }, form({ ...f, tag: "yok_parca" }))).toMatchObject({ neden: expect.stringContaining("bulunamadı") });
    db.insertHatasi = { message: "x" };
    expect(await parcaKaydet({ adim: "bos" }, form(f))).toMatchObject({ neden: "Stok kaydedilemedi." });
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

describe("üretici onayıyla 3D yayını", () => {
  const OZET = "a".repeat(64);
  const onay = { ...temel, ozet: OZET, ad: "Ayşe Kaya", unvan: "Müdür", kanitYolu: "E-posta", kanitTarihi: "2026-12-30", kanit: "Ayşe'nin e-postası, firma klasöründe", olcu: "on" };
  const gonder = (o: Record<string, string> = {}) => modelOnayla({ adim: "bos" }, form({ ...onay, ...o }));
  beforeEach(() => {
    vi.stubEnv("UYGULAMA_ORTAMI", "canli");
    db.taslak = { glb_path: TASLAK_YOLU, parts: null };
  });

  it("yetkisiz istek: veritabanına ve depoya hiç gidilmez", async () => {
    for (const a of [null, basic("admin", "yanlis")]) {
      baslik.authorization = a;
      expect(await gonder()).toEqual({ adim: "hata", neden: "Yetkisiz." });
      expect(await taslakSil({ adim: "bos" }, form(temel))).toEqual({ adim: "hata", neden: "Yetkisiz." });
    }
    expect([db.rpc, db.depo, db.kayitlar]).toEqual([[], [], []]);
  });

  it("eksik ad, unvan, kanıt, işaretlenmemiş ölçü kutusu ve bozuk özet reddedilir", async () => {
    for (const [o, neden] of [
      [{ ad: "" }, /ad/i],
      [{ unvan: "" }, /unvan/i],
      [{ kanitYolu: "" }, /nasıl verildiğini/],
      [{ kanitTarihi: "" }, /tarihi yazın/],
      [{ kanitTarihi: "2999-01-01" }, /ileride olamaz/],
      [{ kanit: "var" }, /nerede durduğunu/],
      [{ olcu: "" }, /gerçek makineyle/],
      [{ ozet: "x" }, /Geçersiz/],
    ] as [Record<string, string>, RegExp][])
      expect(await gonder(o), JSON.stringify(o)).toMatchObject({ adim: "hata", neden: expect.stringMatching(neden) });
    expect([db.rpc, db.depo]).toEqual([[], []]);
  });

  it("başarı: dosya açık kovaya o an kopyalanır, onay gerçek dosyanın özetine ve ölçüsüne bağlanır", async () => {
    expect(await gonder()).toEqual({ adim: "tamam" });
    // İkinci yükleme: günlük temizlik ilk kopyayı kayıttan önce kaldırdıysa dosya yerine gelir (üstüne yazılmaz).
    expect(db.depo).toEqual([`yayin:${TASLAK_YOLU}`, `yayin:${TASLAK_YOLU}`]);
    expect(db.rpc).toEqual([["model_yayinla", {
      firma: "ornek-makine", urun: "pk-200", ozet: OZET, adres: `https://cdn.test/storage/v1/object/public/yayin/${TASLAK_YOLU}`,
      sha: createHash("sha256").update(ORNEK).digest("hex"), boyut: ORNEK.length, olcu: { en: expect.any(Number), boy: expect.any(Number), yukseklik: expect.any(Number) },
      olcu_dogrulandi: true, onaylayan: "Ayşe Kaya, Müdür", kanit: "Kanıt: E-posta, 2026-12-30. Ayşe'nin e-postası, firma klasöründe", urunu_yayinla: false,
    }]]);
    expect(db.silinen).toEqual([]);
    await gonder({ yalniz3d: "on" });
    expect(db.rpc[1][1]).toMatchObject({ urunu_yayinla: true });
  });

  it("veritabanı reddederse nedeni söylenir; açık kovadaki kopya burada silinmez (aynı anda yayınlayan istek kullanıyor olabilir)", async () => {
    db.rpcHatasi = { message: "İçerik onay ekranı açıldıktan sonra değişti", code: "P0001" };
    expect(await gonder()).toEqual({ adim: "hata", neden: "İçerik onay ekranı açıldıktan sonra değişti" });
    expect(db.silinen).toEqual([]);
    db.rpcHatasi = { message: "connection refused to 10.0.0.1", code: "08006" };
    expect(await gonder()).toEqual({ adim: "hata", neden: "Yayınlanamadı." });
    db.rpcHatasi = { message: "x", code: "PGRST202" };
    expect(await gonder()).toMatchObject({ neden: expect.stringContaining("20270109090000_core_3d_onay") });
  });

  it("modelde olmayan parça, okunamayan dosya ve model yokluğu yayınlanmaz", async () => {
    db.taslak = { glb_path: TASLAK_YOLU, parts: [{ tag: "isitici", label: "Isıtıcı" }] };
    expect(await gonder()).toMatchObject({ adim: "hata", neden: expect.stringContaining("isitici") });
    db.taslak = { glb_path: "ornek-makine/3d/ffffffffffff-yok.glb", parts: null };
    expect(await gonder()).toMatchObject({ neden: "3D model dosyası okunamadı." });
    db.taslak = null;
    expect(await gonder()).toMatchObject({ neden: "Önce 3D model yükleyin." });
    expect(db.rpc).toEqual([]);
  });
});
