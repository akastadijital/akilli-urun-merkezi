// public/sw.js mantığı: hangi adresler önbelleğe girer, ağ yokken ne döner. Hizmet çalışanı Node'da `require` ile yüklenir
// (ağ ve önbellek enjekte edilir); gerçek tarayıcıda çevrimdışı akış e2e/urun-sayfasi.spec.ts'te.
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sw = createRequire(import.meta.url)("../../../public/sw.js") as {
  olustur: (o: { fetch: (a: unknown, b?: unknown) => Promise<Response>; caches: FakeCaches; kok: string }) => {
    yanitla: (istek: { url: string }, tur: string) => Promise<Response>;
    onbellegeAl: (adresler: string[], sayfa?: string) => Promise<{ sayfa: boolean; kilavuz: boolean; sayi: number }>;
    eskiyiTemizle: () => Promise<void>;
  };
  sinif: (i: Record<string, unknown>, kok: string) => string | null;
  dosyaTuru: (u: URL) => string | null;
  SAYFA_ONBELLEK: string;
  VARLIK_ONBELLEK: string;
  AG_ZAMAN_ASIMI: number;
};

const KOK = "https://servis.example";

class FakeCache {
  m = new Map<string, Response>();
  private anahtar(u: string, ignoreSearch?: boolean) {
    const x = new URL(u);
    return ignoreSearch ? x.origin + x.pathname : x.href;
  }
  async match(u: string, o?: { ignoreSearch?: boolean }) {
    const a = this.anahtar(u, o?.ignoreSearch);
    for (const [k, v] of this.m) if (this.anahtar(k, o?.ignoreSearch) === a) return v.clone();
    return undefined;
  }
  async put(u: string, r: Response) {
    this.m.delete(u);
    this.m.set(u, r.clone());
  }
  async keys() {
    return [...this.m.keys()].map((url) => ({ url }));
  }
  async delete(k: string | { url: string }) {
    return this.m.delete(typeof k === "string" ? k : k.url);
  }
}
class FakeCaches {
  depo = new Map<string, FakeCache>();
  async open(ad: string) {
    if (!this.depo.has(ad)) this.depo.set(ad, new FakeCache());
    return this.depo.get(ad)!;
  }
  async keys() {
    return [...this.depo.keys()];
  }
  async delete(ad: string) {
    return this.depo.delete(ad);
  }
}

const yanit = (govde: string, durum = 200) => new Response(govde, { status: durum, headers: { "content-type": "text/html" } });
const nav = (yol: string) => ({ url: KOK + yol, method: "GET", mode: "navigate", yetkili: false, aralik: false });

describe("sinif: hangi istekler önbellek kuralına girer", () => {
  const s = (yol: string, o: Record<string, unknown> = {}) => sw.sinif({ ...nav(yol), ...o }, KOK);
  it("ürün sayfası (gezinme), kılavuz HTML'i, föy ve derleme dosyaları", () => {
    expect(s("/p/pk-200")).toBe("sayfa");
    expect(s("/p/pk-200/")).toBe("sayfa");
    expect(s("/api/export?slug=pk-200&locale=tr&format=html")).toBe("export");
    expect(s("/api/export?slug=pk-200&locale=de&format=guvenlik")).toBe("export");
    expect(s("/api/export?slug=pk-200&locale=tr&revision=Rev.%201.0&format=html")).toBe("export");
    expect(s("/api/export?slug=pk-200&locale=ar&format=json", { mode: "cors" })).toBe("export");
    expect(s("/_next/static/chunks/abc.js", { mode: "no-cors" })).toBe("varlik");
  });
  it.each([
    ["/admin", {}],
    ["/admin/uyum", {}],
    ["/api/chat", { method: "POST" }],
    ["/api/saglik", { mode: "cors" }],
    ["/api/chat", {}],
    ["/api/track", { method: "POST" }],
    ["/onay/abc123", {}],
    ["/c/ornek-makine", {}],
    ["/api/export?slug=pk-200&locale=tr&format=pdf", {}],
    ["/api/export?slug=pk-200&locale=tr", {}],
    ["/api/export?slug=../x&locale=tr&format=html", {}],
    ["/api/export?slug=pk-200&locale=turkce&format=html", {}],
    ["/p/pk-200", { mode: "cors" }],
    ["/p/pk-200?_rsc=1x", {}],
    ["/p/pk-200", { method: "POST" }],
    ["/p/pk-200", { yetkili: true }],
    ["/api/export?slug=pk-200&locale=tr&format=html", { aralik: true }],
    ["/p/PK-200", {}],
    ["/p/a/b", {}],
  ])("dokunulmaz: %s %j", (yol, o) => {
    expect(s(yol, o)).toBeNull();
  });
  it("başka köken dokunulmaz", () => {
    expect(sw.sinif({ ...nav("/p/pk-200"), url: "https://baska.example/p/pk-200" }, KOK)).toBeNull();
  });
});

describe("yanitla", () => {
  let caches: FakeCaches;
  const kur = (fetchFn: (a: unknown, b?: unknown) => Promise<Response>) => sw.olustur({ fetch: fetchFn, caches, kok: KOK });
  beforeEach(() => {
    caches = new FakeCaches();
  });
  afterEach(() => vi.useRealTimers());

  it("çevrimiçi: ağ cevabı döner, önbelleğe kendiliğinden yazılmaz (yazmayı sayfa ister)", async () => {
    const k = kur(async () => yanit("taze"));
    const r = await k.yanitla(nav("/p/pk-200"), "sayfa");
    expect(await r.text()).toBe("taze");
    expect((await caches.open(sw.SAYFA_ONBELLEK)).m.size).toBe(0);
  });
  it("ağ yok + kayıt var: kayıtlı sayfa döner", async () => {
    await (await caches.open(sw.SAYFA_ONBELLEK)).put(KOK + "/p/pk-200", yanit("kayitli"));
    const k = kur(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await (await k.yanitla(nav("/p/pk-200"), "sayfa")).text()).toBe("kayitli");
  });
  it("sayfa adresine izleme parametresi eklenince de kayıt bulunur; export'ta tam adres gerekir", async () => {
    const c = await caches.open(sw.SAYFA_ONBELLEK);
    await c.put(KOK + "/p/pk-200", yanit("sayfa-kaydi"));
    await c.put(KOK + "/api/export?slug=pk-200&locale=tr&format=html", yanit("kilavuz-kaydi"));
    const k = kur(async () => {
      throw new TypeError("offline");
    });
    expect(await (await k.yanitla(nav("/p/pk-200?utm_source=qr"), "sayfa")).text()).toBe("sayfa-kaydi");
    expect(await (await k.yanitla(nav("/api/export?slug=pk-200&locale=tr&format=html"), "export")).text()).toBe("kilavuz-kaydi");
    const yok = await k.yanitla(nav("/api/export?slug=pk-200&locale=de&format=html"), "export");
    expect(yok.status).toBe(503);
  });
  it("ağ yok: seçilen dilin kaydı; o dil kaydedilmemişse ürünün eldeki kaydı", async () => {
    const c = await caches.open(sw.SAYFA_ONBELLEK);
    await c.put(KOK + "/p/pk-200", yanit("tr-kaydi"));
    await c.put(KOK + "/p/pk-200?dil=fr", yanit("fr-kaydi"));
    const k = kur(async () => {
      throw new TypeError("offline");
    });
    expect(await (await k.yanitla(nav("/p/pk-200?dil=fr&sekme=asistan"), "sayfa")).text()).toBe("fr-kaydi");
    expect(await (await k.yanitla(nav("/p/pk-200?sekme=3d"), "sayfa")).text()).toBe("tr-kaydi");
    expect(await (await k.yanitla(nav("/p/pk-200?dil=es"), "sayfa")).text()).toMatch(/-kaydi$/);
  });
  it("kaydederken sekme ve izleme parametresi atılır, dil kalır", async () => {
    const k = kur(async () => yanit("icerik"));
    await k.onbellegeAl([KOK + "/p/pk-200?dil=ar&sekme=3d&utm_source=qr"]);
    expect((await (await caches.open(sw.SAYFA_ONBELLEK)).keys()).map((x) => x.url)).toEqual([KOK + "/p/pk-200?dil=ar"]);
  });
  it("ağ yok + kayıt yok: yedi dilli 503 çevrimdışı sayfası, indekslenmez, saklanmaz", async () => {
    const k = kur(async () => {
      throw new TypeError("offline");
    });
    const r = await k.yanitla(nav("/p/yeni-urun"), "sayfa");
    expect(r.status).toBe(503);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const g = await r.text();
    expect(g).toContain("Çevrimdışısınız");
    expect(g).toContain("You are offline");
    expect(g).toContain("Sie sind offline");
    for (const d of ["fr", "it", "es"]) expect(g).toContain(`<div lang="${d}"><h2>`);
    expect(g).toContain('<div lang="ar" dir="rtl">');
    expect(g).toContain('name="robots" content="noindex"');
  });
  it("ağ takılırsa (4 sn) ve kayıt varsa kayıt döner; kayıt yoksa ağı bekler", async () => {
    vi.useFakeTimers();
    await (await caches.open(sw.SAYFA_ONBELLEK)).put(KOK + "/p/pk-200", yanit("kayitli"));
    const asili = kur(() => new Promise<Response>(() => {}));
    const p = asili.yanitla(nav("/p/pk-200"), "sayfa");
    await vi.advanceTimersByTimeAsync(sw.AG_ZAMAN_ASIMI + 10);
    expect(await (await p).text()).toBe("kayitli");

    let coz: (r: Response) => void = () => {};
    const yavas = kur(() => new Promise<Response>((c) => (coz = c)));
    const q = yavas.yanitla(nav("/p/baska"), "sayfa");
    await vi.advanceTimersByTimeAsync(sw.AG_ZAMAN_ASIMI * 3);
    coz(yanit("geldi"));
    expect(await (await q).text()).toBe("geldi");
  });
  it("sunucu hatası (5xx, örn. veritabanı zaman aşımında export 503) + kayıt var: kayıtlı kılavuz/sayfa döner", async () => {
    const c = await caches.open(sw.SAYFA_ONBELLEK);
    await c.put(KOK + "/api/export?slug=pk-200&locale=tr&format=guvenlik", yanit("kayitli-foy"));
    await c.put(KOK + "/p/pk-200", yanit("kayitli-sayfa"));
    for (const durum of [500, 502, 503, 504]) {
      const k = kur(async () => yanit('{"error":"unavailable"}', durum));
      expect(await (await k.yanitla(nav("/api/export?slug=pk-200&locale=tr&format=guvenlik"), "export")).text()).toBe("kayitli-foy");
      expect(await (await k.yanitla(nav("/p/pk-200"), "sayfa")).text()).toBe("kayitli-sayfa");
    }
  });
  it("sunucu hatası + kayıt yok: sunucunun cevabı olduğu gibi döner; 4xx (yok, hız sınırı) kayda düşmez", async () => {
    const k503 = kur(async () => yanit("sunucu-hatasi", 503));
    const r = await k503.yanitla(nav("/api/export?slug=pk-200&locale=de&format=html"), "export");
    expect(r.status).toBe(503);
    expect(await r.text()).toBe("sunucu-hatasi");

    await (await caches.open(sw.SAYFA_ONBELLEK)).put(KOK + "/p/kaldirilan", yanit("eski-kayit"));
    for (const durum of [404, 429]) {
      const k = kur(async () => yanit("dort-yuz", durum));
      const y = await k.yanitla(nav("/p/kaldirilan"), "sayfa");
      expect(y.status).toBe(durum);
    }
  });
  it("derleme dosyası: önce önbellek (ikinci istek ağa gitmez); 200 dışı yazılmaz", async () => {
    const f = vi.fn(async () => yanit("js"));
    const k = kur(f);
    const i = { url: KOK + "/_next/static/chunks/a.js" };
    expect(await (await k.yanitla(i, "varlik")).text()).toBe("js");
    expect(await (await k.yanitla(i, "varlik")).text()).toBe("js");
    expect(f).toHaveBeenCalledTimes(1);
    const hatali = kur(async () => yanit("yok", 404));
    await hatali.yanitla({ url: KOK + "/_next/static/chunks/b.js" }, "varlik");
    expect((await caches.open(sw.VARLIK_ONBELLEK)).m.has(KOK + "/_next/static/chunks/b.js")).toBe(false);
  });
});

describe("onbellegeAl: sayfanın istediği adresler doğrulanır", () => {
  let caches: FakeCaches;
  beforeEach(() => {
    caches = new FakeCaches();
  });
  it("geçerli adresler yazılır, geçersizler sessizce atlanır", async () => {
    const istenen: string[] = [];
    const k = sw.olustur({
      fetch: async (a) => {
        istenen.push(String(a));
        return yanit("icerik");
      },
      caches,
      kok: KOK,
    });
    const s = await k.onbellegeAl(
      [
        "/p/pk-200",
        "/api/export?slug=pk-200&locale=tr&format=html",
        "/api/export?slug=pk-200&locale=tr&format=guvenlik",
        "/_next/static/chunks/a.js",
        "/admin/uyum",
        "/api/chat",
        "/api/export?slug=pk-200&locale=tr&format=pdf",
        "https://baska.example/p/pk-200",
        "javascript:alert(1)",
        "/p/pk-200#bolum",
      ],
      "/p/pk-200",
    );
    expect(s.sayfa).toBe(true);
    expect(istenen.some((u) => u.includes("/admin") || u.includes("/api/chat") || u.includes("baska.example") || u.includes("format=pdf"))).toBe(false);
    // /p/pk-200 iki kez istendi (ikincisi #bolum'lu, aynı adres): önbellekte tek kayıt
    expect((await caches.open(sw.SAYFA_ONBELLEK)).m.size).toBe(3);
    expect((await caches.open(sw.VARLIK_ONBELLEK)).m.size).toBe(1);
    expect(istenen.every((u) => !u.includes("#"))).toBe(true);
  });
  it("sayfa ağ hatasında kaydedilmez ve sayfa=false döner (hazır sanılmaz)", async () => {
    const k = sw.olustur({
      fetch: async () => {
        throw new TypeError("offline");
      },
      caches,
      kok: KOK,
    });
    expect(await k.onbellegeAl(["/p/pk-200"], "/p/pk-200")).toEqual({ sayfa: false, kilavuz: true, sayi: 0 });
  });
  it("kılavuz/föy kaydedilemezse kilavuz=false: 'kaydedildi' notu çıkmaz (sahada açılmazdı)", async () => {
    const k = sw.olustur({
      fetch: async (a) => (String(a).includes("format=guvenlik") ? yanit('{"error":"unavailable"}', 503) : yanit("icerik")),
      caches,
      kok: KOK,
    });
    const s = await k.onbellegeAl(
      ["/p/pk-200", "/api/export?slug=pk-200&locale=tr&format=html", "/api/export?slug=pk-200&locale=tr&format=guvenlik"],
      "/p/pk-200",
    );
    expect(s).toMatchObject({ sayfa: true, kilavuz: false });
    const tam = sw.olustur({ fetch: async () => yanit("icerik"), caches, kok: KOK });
    expect(await tam.onbellegeAl(["/p/pk-200", "/api/export?slug=pk-200&locale=tr&format=html"], "/p/pk-200")).toMatchObject({
      sayfa: true,
      kilavuz: true,
    });
  });
  it("kırpma hâlâ kullanılan derleme dosyalarını silmez (kullanılan en yeniye taşınır)", async () => {
    const k = sw.olustur({ fetch: async () => yanit("js"), caches, kok: KOK });
    const sabit = ["/_next/static/css/ana.css", "/_next/static/chunks/cati.js"];
    await k.onbellegeAl(sabit);
    // 13 dağıtım: her birinde 20 yeni parça + aynı sabit dosyalar (toplam > 250)
    for (let d = 0; d < 13; d++) await k.onbellegeAl([...Array.from({ length: 20 }, (_, i) => `/_next/static/chunks/d${d}-${i}.js`), ...sabit]);
    const c = await caches.open(sw.VARLIK_ONBELLEK);
    expect(c.m.size).toBe(250);
    for (const s of sabit) expect(c.m.has(KOK + s)).toBe(true);
  });
  it("200 olmayan cevap (404/500) yazılmaz", async () => {
    const k = sw.olustur({ fetch: async () => yanit("hata", 500), caches, kok: KOK });
    expect((await k.onbellegeAl(["/p/pk-200"], "/p/pk-200")).sayfa).toBe(false);
    expect((await caches.open(sw.SAYFA_ONBELLEK)).m.size).toBe(0);
  });
  it("önbellekte olan derleme dosyası yeniden indirilmez", async () => {
    await (await caches.open(sw.VARLIK_ONBELLEK)).put(KOK + "/_next/static/a.js", yanit("js"));
    const f = vi.fn(async () => yanit("js"));
    const k = sw.olustur({ fetch: f, caches, kok: KOK });
    const s = await k.onbellegeAl(["/_next/static/a.js"]);
    expect(f).not.toHaveBeenCalled();
    expect(s.sayi).toBe(1);
  });
  it("sayfa önbelleği 40 kayıtla sınırlı (en eskiler silinir)", async () => {
    const k = sw.olustur({ fetch: async () => yanit("x"), caches, kok: KOK });
    const adresler = Array.from({ length: 50 }, (_, i) => `/api/export?slug=u${i}&locale=tr&format=html`);
    await k.onbellegeAl(adresler);
    expect((await caches.open(sw.SAYFA_ONBELLEK)).m.size).toBe(40);
  });
  it("tek mesajda en çok 120 adres işlenir", async () => {
    const f = vi.fn(async () => yanit("x"));
    const k = sw.olustur({ fetch: f, caches, kok: KOK });
    await k.onbellegeAl(Array.from({ length: 300 }, (_, i) => `/_next/static/c${i}.js`));
    expect(f).toHaveBeenCalledTimes(120);
  });
});

describe("kayıttan verilen kılavuz/föy işaretlenir", () => {
  const foy = (dil: string) =>
    new Response(`<!doctype html><html lang="${dil}"><head><title>F</title></head><body class="x"><h1>Föy</h1><p>Kılavuz revizyonu: Rev. 1.0</p></body></html>`, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "content-length": "999" },
    });
  const ADRES = "/api/export?slug=pk-200&locale=tr&format=guvenlik";

  it("5xx'te ve ağ yokken kayıtlı föyün başında belgenin dilinde 'güncel olmayabilir' notu; içerik korunur", async () => {
    for (const [dil, beklenen] of [
      ["tr", "güncel revizyon olmayabilir"],
      ["en", "may not be the current revision"],
      ["de", "möglicherweise nicht die aktuelle Revision"],
      ["fr", "la révision en vigueur"],
      ["it", "potrebbe non essere la revisione attuale"],
      ["es", "puede que no sea la revisión vigente"],
      ["ar", "قد لا تكون المراجعة الحالية"],
    ]) {
      const caches = new FakeCaches();
      await (await caches.open(sw.SAYFA_ONBELLEK)).put(KOK + ADRES, foy(dil));
      for (const k of [
        sw.olustur({ fetch: async () => yanit('{"error":"unavailable"}', 503), caches, kok: KOK }),
        sw.olustur({ fetch: async () => { throw new TypeError("offline"); }, caches, kok: KOK }),
      ]) {
        const r = await k.yanitla(nav(ADRES), "export");
        expect(r.status).toBe(200);
        expect(r.headers.get("content-length")).toBeNull();
        const g = await r.text();
        expect(g).toMatch(new RegExp(`<body class="x"><p role="note" data-cihaz-kaydi lang="${dil}"[^>]*>[^<]*${beklenen}`));
        expect(g).toContain("Kılavuz revizyonu: Rev. 1.0</p></body>");
      }
    }
  });

  it("çevrimiçi taze cevap ve kayıtlı ürün sayfası işaretlenmez (sayfanın kendi çubuğu var)", async () => {
    const caches = new FakeCaches();
    await (await caches.open(sw.SAYFA_ONBELLEK)).put(KOK + "/p/pk-200", foy("tr"));
    const taze = sw.olustur({ fetch: async () => foy("tr"), caches, kok: KOK });
    expect(await (await taze.yanitla(nav(ADRES), "export")).text()).not.toContain("data-cihaz-kaydi");
    const yok = sw.olustur({ fetch: async () => { throw new TypeError("offline"); }, caches, kok: KOK });
    expect(await (await yok.yanitla(nav("/p/pk-200"), "sayfa")).text()).not.toContain("data-cihaz-kaydi");
  });
});

describe("eskiyiTemizle", () => {
  it("yalnızca eski sürümlü kendi önbelleklerimizi siler", async () => {
    const caches = new FakeCaches();
    for (const a of ["aum-sayfa-0", "aum-varlik-0", sw.SAYFA_ONBELLEK, sw.VARLIK_ONBELLEK, "baska-uygulama"]) await caches.open(a);
    await sw.olustur({ fetch: async () => yanit(""), caches, kok: KOK }).eskiyiTemizle();
    expect([...caches.depo.keys()].sort()).toEqual([sw.SAYFA_ONBELLEK, sw.VARLIK_ONBELLEK, "baska-uygulama"].sort());
  });
});
