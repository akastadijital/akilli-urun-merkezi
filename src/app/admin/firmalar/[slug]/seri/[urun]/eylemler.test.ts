import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const baslik = vi.hoisted(() => ({ authorization: null as string | null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(baslik.authorization ? { authorization: baslik.authorization } : {}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

type Hata = { code?: string; message: string } | null;
const db = vi.hoisted(() => ({
  istemci: null as unknown,
  urun: true,
  kilavuz: true,
  kayit: true,
  zatenVar: 0,
  yazmaHatasi: null as Hata,
  yazilan: [] as Record<string, unknown>[],
  silinen: 0,
  suzgec: [] as string[],
}));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => db.istemci }));

import { seriKaydet, seriSil } from "./eylemler";

function sorgu(tablo: string) {
  let islem = "select";
  const b: Record<string, unknown> = {
    select: () => b,
    eq: (a: string, v: unknown) => (db.suzgec.push(`${tablo}.${a}=${String(v)}`), b),
    in: (a: string, v: string[]) => (db.suzgec.push(`${tablo}.${a} in ${v.join(",")}`), b),
    upsert: (v: Record<string, unknown>[]) => ((islem = "upsert"), db.yazilan.push(...v), b),
    delete: () => ((islem = "delete"), db.silinen++, b),
    maybeSingle: async () => ({ data: { products: db.urun, manuals: db.kilavuz, deliveries: db.kayit }[tablo] ? { id: "u1" } : null, error: null }),
    then: (ok: (x: unknown) => unknown) =>
      Promise.resolve({ data: islem === "upsert" ? db.yazilan.slice(db.zatenVar).map(() => ({ id: "x" })) : null, error: db.yazmaHatasi }).then(ok),
  };
  return b;
}

const K = "11111111-1111-4111-8111-111111111111";
const form = (o: Record<string, string> = {}) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ firma: "ornek-makine", urun: "pk-200", kilavuz: K, id: K, tarih: "2026-01-15", seriler: "PK-1\tAlfa\nPK-2", ...o })) fd.set(k, v);
  return fd;
};
const kaydet = (o?: Record<string, string>) => seriKaydet({ adim: "bos" }, form(o));

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  baslik.authorization = `Basic ${btoa("admin:parola")}`;
  Object.assign(db, { istemci: { from: sorgu }, urun: true, kilavuz: true, kayit: true, zatenVar: 0, yazmaHatasi: null, yazilan: [], silinen: 0, suzgec: [] });
});
afterEach(() => vi.unstubAllEnvs());

describe("seriKaydet", () => {
  it("liste kılavuz, tarih ve müşteriyle yazılır; yalnızca bu ürünün yayınlanmış kılavuzu", async () => {
    expect(await kaydet({ musteri: " Beta  Ltd " })).toEqual({ adim: "tamam", metin: "2 makine kaydedildi." });
    expect(db.yazilan).toEqual([
      { manual_id: K, serial: "PK-1", customer: "Alfa", delivered_on: "2026-01-15" },
      { manual_id: K, serial: "PK-2", customer: "Beta Ltd", delivered_on: "2026-01-15" },
    ]);
    expect(db.suzgec).toContain("manuals.product_id=u1");
    expect(db.suzgec).toContain("manuals.status in published,superseded");
  });

  it("zaten kayıtlı makine sayılır, değiştirilmez", async () => {
    db.zatenVar = 1;
    expect(await kaydet()).toEqual({ adim: "tamam", metin: "1 makine kaydedildi. 1 makinede bu revizyon zaten kayıtlıydı; değiştirilmedi." });
  });

  it.each([
    [{ kilavuz: "tr" }, /kılavuzu seçin/],
    [{ tarih: "2026-02-31" }, /geçersiz/],
    [{ tarih: "2026-13-01" }, /geçersiz/],
    [{ tarih: "0026-01-01" }, /geçersiz/],
    [{ tarih: "2999-01-01" }, /ileri bir gün/],
    [{ seriler: " \n " }, /En az bir seri/],
    [{ seriler: "A\n\tB" }, /Satır 2/],
    [{ firma: "../x" }, /Geçersiz istek/],
  ])("bozuk giriş reddedilir, hiçbir şey yazılmaz: %j", async (o, neden) => {
    const s = await kaydet(o);
    expect(s.adim === "hata" && s.nedenler.join()).toMatch(neden);
    expect(db.yazilan).toEqual([]);
  });

  it("yetkisiz istek, başka ürünün kılavuzu ve uygulanmamış migration", async () => {
    db.kilavuz = false;
    expect(await kaydet()).toMatchObject({ nedenler: ["Bu kılavuz bu ürünün yayınlanmış kılavuzu değil."] });
    baslik.authorization = null;
    expect(await kaydet()).toMatchObject({ nedenler: ["Yetkisiz."] });
    expect(db.yazilan).toEqual([]);
    baslik.authorization = `Basic ${btoa("admin:parola")}`;
    db.kilavuz = true;
    db.yazmaHatasi = { code: "PGRST205", message: "yok" };
    expect(await kaydet()).toMatchObject({ nedenler: ["Migration uygulanmamış: 20270102090000_core_teslim_kaydi"] });
  });
});

describe("seriSil", () => {
  it("yalnızca bu ürünün kaydı silinir", async () => {
    expect(await seriSil({ adim: "bos" }, form())).toEqual({ adim: "tamam", metin: "Silindi." });
    expect(db.suzgec).toContain("deliveries.manuals.product_id=u1");
    db.kayit = false;
    expect(await seriSil({ adim: "bos" }, form())).toMatchObject({ nedenler: ["Kayıt bulunamadı."] });
    expect(db.silinen).toBe(1);
  });
});
