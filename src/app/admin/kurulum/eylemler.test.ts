import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Sunucu eylemleri /admin proxy'sinden bağımsız olarak da Basic Auth ister (derinlemesine savunma).
const baslik = vi.hoisted(() => ({ authorization: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(baslik.authorization ? { authorization: baslik.authorization } : {}),
}));
vi.mock("next/navigation", () => ({
  redirect: (yol: string) => {
    throw new Error(`redirect:${yol}`);
  },
}));
const servis = vi.hoisted(() => ({ servisVar: vi.fn(() => false) }));
vi.mock("@/modules/kurulum/cekirdek", async (orijinal) => ({
  ...(await orijinal<typeof import("@/modules/kurulum/cekirdek")>()),
  servisVar: servis.servisVar,
}));

import * as eylemler from "./eylemler";

const YETKISIZ = { hatalar: {}, genel: "Yetkisiz." };
const basic = (k: string, p: string) => `Basic ${btoa(`${k}:${p}`)}`;
const tumu = Object.entries(eylemler).filter(([, f]) => typeof f === "function") as [
  string,
  (o: unknown, fd: FormData) => Promise<unknown>,
][];

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  servis.servisVar.mockClear();
  baslik.authorization = null;
});
afterEach(() => vi.unstubAllEnvs());

describe("sunucu eylemleri: yetki", () => {
  it("dışa açılan eylemlerin hepsi denetlenir", () => {
    expect(tumu.map(([ad]) => ad).sort()).toEqual(
      ["eksikUyariEkle", "eksikUyariOner", "firmaKaydet", "kilavuzKaydet", "kontrolKaydet", "onayBaglantisiOlustur", "onizlemeGec", "paketAktar", "pdfdenIsle", "urunEklemeBaslat", "urunleriKaydet", "yayinla", "yeniRevizyonAc", "yeniRevizyonVazgec"].sort(),
    );
  });
  it.each([
    ["başlık yok", null],
    ["yanlış parola", basic("admin", "yanlis")],
  ])("%s: hiçbir iş yapılmadan 'Yetkisiz.'", async (_ad, auth) => {
    baslik.authorization = auth;
    for (const [, f] of tumu) expect(await f({ hatalar: {} }, new FormData())).toEqual(YETKISIZ);
    expect(servis.servisVar).not.toHaveBeenCalled();
  });
  it("parola tanımlı değilse (panel kapalı) de reddeder", async () => {
    vi.stubEnv("ADMIN_PAROLA", "");
    baslik.authorization = basic("admin", "");
    for (const [, f] of tumu) expect(await f({ hatalar: {} }, new FormData())).toEqual(YETKISIZ);
  });
  it("doğru kimlikle eyleme geçer", async () => {
    baslik.authorization = basic("admin", "parola");
    for (const [, f] of tumu) expect(await f({ hatalar: {} }, new FormData())).toEqual({ hatalar: {}, genel: "Sunucu anahtarı yok; kayıt yapılamaz." });
    expect(servis.servisVar).toHaveBeenCalledTimes(tumu.length);
  });
});
