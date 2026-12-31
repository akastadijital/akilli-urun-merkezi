// Panel çeviri akışı baştan sona, bellek içi veritabanı ve sahte LLM ile: çevir → kontrol → düzelt → taslak → onay.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LlmProvider } from "@/lib/ai/provider";

const s = vi.hoisted(() => ({
  yetki: null as string | null,
  tablolar: {} as Record<string, Record<string, unknown>[]>,
  rpc: [] as { ad: string; arg: Record<string, unknown> }[],
  depo: [] as string[],
  llm: null as unknown,
  anahtar: true,
  istek: { durum: "yok", red: null } as Record<string, unknown>,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(s.yetki ? { authorization: s.yetki } : {}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/ai/provider", async (asil) => ({ ...(await asil<object>()), pickProvider: () => s.llm }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => (s.anahtar ? istemci : null) }));

type Satir = Record<string, unknown>;
function sorgu(tablo: string) {
  const suz: [string, unknown][] = [];
  const sira: string[] = [];
  let aralik: [number, number] | null = null;
  let is: "oku" | "sil" | "yaz" = "oku";
  let yaz: () => void = () => undefined;
  const uyan = () => (s.tablolar[tablo] ?? []).filter((r) => suz.every(([k, v]) => (k === "companies.slug" ? (r.companies as Satir).slug : r[k]) === v));
  const calistir = () => {
    if (is === "yaz") return yaz(), { data: null, error: null };
    const r = uyan();
    if (is === "sil") return (s.tablolar[tablo] = s.tablolar[tablo].filter((x) => !r.includes(x))), { data: null, error: null };
    const d = [...r].sort((a, b) => sira.reduce((f, k) => f || (Number(a[k]) - Number(b[k]) || String(a[k]).localeCompare(String(b[k]))), 0));
    return { data: aralik ? d.slice(aralik[0], aralik[1] + 1) : d, error: null };
  };
  const b = {
    select: () => b,
    eq: (k: string, v: unknown) => (suz.push([k, v]), b),
    order: (k: string) => (sira.push(k), b),
    range: (x: number, y: number) => ((aralik = [x, y]), b),
    delete: () => ((is = "sil"), b),
    upsert: (satirlar: Satir[], o: { onConflict: string; ignoreDuplicates?: boolean }) => {
      is = "yaz";
      yaz = () => {
        for (const x of satirlar) {
          const eski = s.tablolar[tablo].find((r) => o.onConflict.split(",").every((k) => r[k] === x[k]));
          if (!eski) s.tablolar[tablo].push({ id: `t${s.tablolar[tablo].length}`, ...x });
          else if (!o.ignoreDuplicates) Object.assign(eski, x);
        }
      };
      return b;
    },
    maybeSingle: async () => ({ data: uyan()[0] ?? null, error: null }),
    then: (ok: (x: unknown) => unknown) => Promise.resolve(calistir()).then(ok),
  };
  return b;
}
const istemci = {
  from: sorgu,
  rpc: async (ad: string, arg: Record<string, unknown>) => {
    s.rpc.push({ ad, arg });
    if (ad === "kilavuz_aktar") {
      const p = arg.paket as { kilavuz: Record<string, string>; parcalar: Satir[]; hataKodlari: Satir[] };
      const id = `m-${p.kilavuz.dil}-${p.kilavuz.revizyon}`;
      s.tablolar.manuals = s.tablolar.manuals.filter((m) => m.id !== id);
      s.tablolar.manuals.push({ id, product_id: "u1", locale: p.kilavuz.dil, revision: p.kilavuz.revizyon, status: "draft", pdf_url: p.kilavuz.pdfUrl, source_locale: p.kilavuz.kaynakDil, source_revision: p.kilavuz.kaynakRevizyon });
      s.tablolar.manual_chunks = s.tablolar.manual_chunks.filter((c) => c.manual_id !== id);
      p.parcalar.forEach((c, i) => s.tablolar.manual_chunks.push({ id: `${id}-${i}`, manual_id: id, section_title: c.baslik, page_start: c.sayfaBaslangic, page_end: c.sayfaBitis, part_tag: c.parcaEtiketi, is_risk: c.risk, content: c.metin, ord: 100 + i }));
      s.tablolar.error_codes = s.tablolar.error_codes.filter((c) => c.manual_id !== id);
      p.hataKodlari.forEach((c, i) => s.tablolar.error_codes.push({ id: `${id}-k${i}`, manual_id: id, code: c.kod, meaning: c.anlam, cause: c.olasiNeden ?? null, solution_steps: c.cozumAdimlari ?? null, page: c.sayfa }));
      return { data: { parca: p.parcalar.length, hata_kodu: p.hataKodlari.length }, error: null };
    }
    if (ad === "onay_istegi_durumu") return { data: s.istek, error: null };
    return { data: ad === "onay_istegi_olustur" ? { id: "i", bitis: "2027-01-05" } : null, error: null };
  },
  storage: {
    from: (kova: string) => ({
      upload: async (yol: string) => (s.depo.push(`${kova}:${yol}`), { error: null }),
      getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://cdn.test/storage/v1/object/public/${kova}/${yol}` } }),
    }),
  },
};

const KANIT = { kanitYolu: "E-posta", kanitTarihi: "2026-12-01", kanit: "Ada'nın onay e-postası" };
import { ceviriIlerlet, ceviriOnayBaglantisi, ceviriYayinla, ogeKaydet, taslakHazirla, terimKaydet, yenidenCevir } from "./eylemler";

/** "FR …"; `bozuk` sözcüğünü taşıyan cümlede sayıyı değiştirir. */
const llm = (bozuk: string | null): LlmProvider => ({
  name: "sahte",
  async complete(i) {
    if (i.system.startsWith("You are the safety reviewer"))
      return JSON.stringify({ items: [...i.user.matchAll(/^\d+\. SOURCE/gm)].map((_, n) => ({ n: n + 1, same: true, difference: "" })) });
    if (i.system.startsWith("You are a terminologist")) return JSON.stringify({ terms: [{ source: "belt", target: "belt" }] });
    const c = [...i.user.split("\n\nA previous")[0].matchAll(/^\d+\. (.*)$/gm)].map((x) => x[1]);
    return JSON.stringify({ items: c.map((x, n) => ({ n: n + 1, text: `FR ${bozuk && x.includes(bozuk) ? x.replace(/6/, "60") : x}` })) });
  },
});
const A = { firma: "f", urun: "u", kaynak: "en", dil: "fr" };
const fd = (ek: Record<string, string | File> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...A, ...ek })) f.append(k, v);
  return f;
};
const pdf = () => new File([new TextEncoder().encode("%PDF-1.7\n...\n%%EOF")], "ceviri.pdf", { type: "application/pdf" });
const BOS = { hatalar: {} };
const ogeler = () => s.tablolar.translation_items;

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  vi.stubEnv("UYGULAMA_ORTAMI", "test");
  s.yetki = `Basic ${btoa("admin:parola")}`;
  s.anahtar = true;
  s.rpc = [];
  s.depo = [];
  s.llm = llm(null);
  s.tablolar = {
    products: [{ id: "u1", slug: "u", name: "Ürün", model: "M-1", serial_range: null, companies: { slug: "f", name: "Firma" } }],
    manuals: [
      { id: "m1", product_id: "u1", locale: "en", revision: "R1", status: "published", pdf_url: "https://x/a.pdf", source_locale: null, source_revision: null },
      { id: "m2", product_id: "u1", locale: "de", revision: "R1", status: "published", pdf_url: "https://x/b.pdf", source_locale: null, source_revision: null },
    ],
    manual_chunks: [
      { id: "c1", manual_id: "m1", section_title: "Cleaning", page_start: 3, page_end: 3, part_tag: null, is_risk: false, content: "Clean the belt.", ord: 1 },
      { id: "c2", manual_id: "m1", section_title: "Pressure", page_start: 5, page_end: 6, part_tag: "valf", is_risk: true, content: "Set the pressure to 6 bar.", ord: 2 },
    ],
    error_codes: [{ id: "e1", manual_id: "m1", code: "E-12", meaning: "Belt jam", cause: null, solution_steps: "Clear the belt.", page: 9 }],
    translation_items: [],
    translation_terms: [],
  };
});

describe("yetki ve sınırlar", () => {
  it("yetkisiz, anahtarsız ve bozuk istek hiçbir şey yazmaz", async () => {
    s.yetki = null;
    expect(await ceviriIlerlet(A)).toEqual({ tamam: false, neden: "Yetkisiz." });
    expect((await ceviriYayinla(BOS, fd())).genel).toBe("Yetkisiz.");
    s.yetki = `Basic ${btoa("admin:parola")}`;
    expect(await ceviriIlerlet({ ...A, dil: "pt" })).toMatchObject({ tamam: false });
    expect(await ceviriIlerlet({ ...A, firma: "baska" })).toEqual({ tamam: false, neden: "Ürün bulunamadı." });
    s.anahtar = false;
    expect(await ceviriIlerlet(A)).toMatchObject({ tamam: false, neden: expect.stringMatching(/anahtarı yok/) });
    s.anahtar = true;
    expect(ogeler()).toEqual([]);
  });
  it("üreticinin kendi kılavuzu olan dile ve yayında olmayan kaynaktan çeviri yapılmaz", async () => {
    expect(await ceviriIlerlet({ ...A, dil: "de" })).toMatchObject({ tamam: false, neden: expect.stringMatching(/kendi kılavuzu/) });
    expect(await ceviriIlerlet({ ...A, kaynak: "tr" })).toMatchObject({ tamam: false, neden: expect.stringMatching(/yayında değil/) });
    // Üreticinin kılavuzu henüz taslaksa da.
    s.tablolar.manuals[1].status = "draft";
    expect(await ceviriIlerlet({ ...A, dil: "de" })).toMatchObject({ tamam: false, neden: expect.stringMatching(/kendi kılavuzu/) });
  });
  it("yapay zekâ düşerse yarım iş yazılmaz; anahtar yoksa söylenir", async () => {
    s.llm = { name: "x", complete: async () => { throw new Error("503"); } };
    expect(await ceviriIlerlet(A)).toMatchObject({ tamam: false, neden: expect.stringMatching(/ulaşılamadı/) });
    s.llm = null;
    expect(await ceviriIlerlet(A)).toMatchObject({ tamam: false, neden: expect.stringMatching(/anahtarı yok/) });
    expect(ogeler()).toEqual([]);
  });
});

describe("çeviri akışı", () => {
  it("ikinci denetimin reddettiği cümle tek tıkla kabul edilmez; bilerek kabul edilirse izi kalır", async () => {
    const asil = llm(null);
    s.llm = { name: "sahte", complete: async (i: Parameters<LlmProvider["complete"]>[0]) => (await asil.complete(i)).replaceAll('"same":true,"difference":""', '"same":false,"difference":"open instead of close"') };
    expect(await ceviriIlerlet(A)).toMatchObject({ hazir: 0, kontrol: 3 });
    const m = { baslik: "FR Cleaning", metin: "FR Clean the belt.", neden: null, cozum: null };
    expect(await ogeKaydet(A, "c1", m, false)).toMatchObject({ tamam: false, kusurlar: [expect.stringMatching(/open instead of close/), expect.stringMatching(/FR Clean the belt/)] });
    expect(ogeler().find((o) => o.chunk_id === "c1")!.status).toBe("review");
    expect(await ogeKaydet(A, "c1", { ...m, baslik: "Nettoyage" }, true)).toEqual({ tamam: true });
    expect(ogeler().find((o) => o.chunk_id === "c1")).toMatchObject({ status: "human", notes: [{ kaynak: "Clean the belt.", ceviri: "FR Clean the belt." }] });
    // Kabul edilmiş cümle yeniden sorulmaz; düzeltilince iz de gider.
    expect(await ogeKaydet(A, "c1", { ...m, baslik: "Nettoyage", metin: "Nettoyez la courroie." }, false)).toEqual({ tamam: true });
    expect(ogeler().find((o) => o.chunk_id === "c1")!.notes).toEqual([]);
  });

  it("kontrol bekleyen bölümle taslak hazırlanamaz; düzeltilince taslak kaynağın riski ve sayfasıyla kurulur, onayla yayınlanır", async () => {
    s.llm = llm("pressure to 6");
    expect(await ceviriIlerlet(A)).toEqual({ tamam: true, toplam: 3, hazir: 2, kontrol: 1, kalan: 0 });
    expect((await taslakHazirla(BOS, fd({ pdf: pdf() }))).genel).toMatch(/kontrol bekleyen/);

    const m = { baslik: "Pression", metin: "Réglez la pression à 60 bar.", neden: null, cozum: null };
    expect(await ogeKaydet(A, "c2", m, false)).toMatchObject({ tamam: false, kusurlar: [expect.stringMatching(/sayı/)] });
    expect(await ogeKaydet(A, "c2", { ...m, metin: " " }, true)).toMatchObject({ tamam: false });
    expect(await ogeKaydet(A, "c2", { ...m, metin: "Réglez la pression à 6 bar." }, false)).toEqual({ tamam: true });

    expect((await taslakHazirla(BOS, fd())).hatalar.pdf).toBeTruthy();
    expect(await taslakHazirla(BOS, fd({ pdf: pdf() }))).toEqual({ hatalar: {} });
    const paket = s.rpc.find((r) => r.ad === "kilavuz_aktar")!.arg.paket as { kilavuz: Satir; parcalar: Satir[]; hataKodlari: Satir[] };
    expect(paket.kilavuz).toMatchObject({ dil: "fr", revizyon: "R1", kaynakDil: "en", kaynakRevizyon: "R1" });
    expect(paket.parcalar[1]).toEqual({ baslik: "Pression", sayfaBaslangic: 5, sayfaBitis: 6, metin: "Réglez la pression à 6 bar.", parcaEtiketi: "valf", risk: true });
    expect(paket.hataKodlari).toEqual([{ kod: "E-12", anlam: "FR Belt jam", cozumAdimlari: "FR Clear the belt.", sayfa: 9 }]);
    // Onaysız PDF açık kovaya yazılmaz.
    expect(s.depo).toEqual([expect.stringMatching(/^kaynak:f\//)]);

    expect((await ceviriOnayBaglantisi(BOS, fd())).baglanti).toMatch(/\/onay\//);
    expect((await ceviriYayinla(BOS, fd())).hatalar).toMatchObject({ ad: expect.any(String), unvan: expect.any(String) });
    // Ad ve unvan yetmez: onay bağlantısı kullanılmadıysa kanıt zorunlu ve onay kaydına yazılır.
    const once = s.rpc.length;
    expect((await ceviriYayinla(BOS, fd({ ad: "Ada", unvan: "Müdür" }))).hatalar).toMatchObject({ kanit: expect.any(String), kanitYolu: expect.any(String), kanitTarihi: expect.any(String) });
    expect(s.rpc.length).toBe(once);
    // Üretici bu içeriği reddettiyse (ya da migration'sız ortamda son karar redse) yayın fonksiyonu hiç çağrılmaz.
    for (const i of [{ durum: "open", red: { not: "Bölüm 3" } }, { durum: "rejected", not: "Bölüm 3" }]) {
      s.istek = i;
      expect((await ceviriYayinla(BOS, fd({ ad: "Ada", unvan: "Müdür", ...KANIT }))).genel).toMatch(/reddetti.*Bölüm 3/);
    }
    expect(s.rpc.some((r) => r.ad === "kilavuz_yayinla")).toBe(false);
    s.istek = { durum: "rejected", red: null };
    expect(await ceviriYayinla(BOS, fd({ ad: "Ada", unvan: "Müdür", ...KANIT }))).toEqual({ hatalar: {} });
    expect(s.rpc.at(-1)).toMatchObject({
      ad: "kilavuz_yayinla",
      arg: { dil: "fr", revizyon: "R1", onaylayan: "TEST — üretici onayı değildir: Ada, Müdür", not_: "Kanıt: E-posta, 2026-12-01. Ada'nın onay e-postası" },
    });
  });

  it("terim listesi çeviriden önce bir kez çıkarılır; karşılığı değişince yalnızca o terimi geçen makine çevirileri yenilenir", async () => {
    const asil = llm(null);
    const cagri: string[] = [];
    s.llm = { name: "sahte", complete: async (i: Parameters<LlmProvider["complete"]>[0]) => (cagri.push(i.system), asil.complete(i)) };
    expect((await terimKaydet(A, [])).tamam).toBe(false);
    expect(await ceviriIlerlet(A)).toMatchObject({ hazir: 3, kontrol: 0 });
    expect(cagri[0]).toMatch(/^You are a terminologist/);
    expect(cagri[1]).toMatch(/Ürün \(M-1\)[\s\S]*belt = belt/);
    expect(s.tablolar.translation_terms).toMatchObject([{ manual_id: "m1", locale: "fr", terms: [{ kaynak: "belt", hedef: "belt" }] }]);
    expect(await terimKaydet(A, [{ kaynak: "belt", hedef: " " }])).toMatchObject({ tamam: false });
    expect(await terimKaydet(A, [{ kaynak: "belt", hedef: "belt" }])).toEqual({ tamam: true, yeniden: 0, elle: 0 });
    await ogeKaydet(A, "c1", { baslik: "Nettoyage", metin: "Nettoyez la courroie.", neden: null, cozum: null }, false);
    // c1 insanın (dokunulmaz), c2'de terim geçmez, e1 yeniden çevrilir; listede olmayan terim eklenmez.
    expect(await terimKaydet(A, [{ kaynak: "belt", hedef: "courroie" }, { kaynak: "yok", hedef: "x" }])).toEqual({ tamam: true, yeniden: 1, elle: 1 });
    expect(ogeler().map((o) => o.chunk_id ?? o.error_code_id).sort()).toEqual(["c1", "c2"]);
    expect(s.tablolar.translation_terms[0].terms).toEqual([{ kaynak: "belt", hedef: "courroie" }]);
    // Sahte çevirmen "belt" yazar: yeni terime uymadığı için kontrole düşer, liste yeniden çıkarılmaz.
    expect(await ceviriIlerlet(A)).toMatchObject({ hazir: 2, kontrol: 1 });
    expect(cagri.filter((c) => c.startsWith("You are a terminologist"))).toHaveLength(1);
    s.yetki = null;
    expect(await terimKaydet(A, [])).toEqual({ tamam: false, neden: "Yetkisiz." });
  });

  it("taslaktan sonra değişen çeviri onaya gidemez; taslak yenilenince gider", async () => {
    await ceviriIlerlet(A);
    expect((await ceviriYayinla(BOS, fd({ ad: "Ada", unvan: "Müdür" }))).genel).toMatch(/taslağı hazırlayın/);
    await taslakHazirla(BOS, fd({ pdf: pdf() }));
    await ogeKaydet(A, "c1", { baslik: "Nettoyage", metin: "Nettoyez la courroie.", neden: null, cozum: null }, false);
    expect((await ceviriYayinla(BOS, fd({ ad: "Ada", unvan: "Müdür" }))).genel).toMatch(/taslaktan sonra değişti/);
    expect((await ceviriOnayBaglantisi(BOS, fd())).genel).toMatch(/taslaktan sonra değişti/);
    await taslakHazirla(BOS, fd({ pdf: pdf() }));
    expect((await ceviriOnayBaglantisi(BOS, fd())).genel).toBeUndefined();
  });

  it("yayındaki çevirinin düzeltmesi yeni revizyondur", async () => {
    await ceviriIlerlet(A);
    await taslakHazirla(BOS, fd({ pdf: pdf() }));
    s.tablolar.manuals.find((m) => m.locale === "fr")!.status = "published";
    await taslakHazirla(BOS, fd({ pdf: pdf() }));
    expect(s.tablolar.manuals.filter((m) => m.locale === "fr").map((m) => m.revision)).toEqual(["R1", "R1-T2"]);
  });

  it("yeniden çevir: kontrol bekleyenleri siler, insanın onayladığına dokunmaz; makine insanın yazdığını ezmez", async () => {
    s.llm = llm("pressure to 6");
    await ceviriIlerlet(A);
    await ogeKaydet(A, "c1", { baslik: "Nettoyage", metin: "Nettoyez la courroie.", neden: null, cozum: null }, false);
    s.llm = llm(null);
    expect(await yenidenCevir(A, null)).toEqual({ tamam: true });
    expect(ogeler().map((o) => o.status).sort()).toEqual(["auto", "human"]);
    expect(await ceviriIlerlet(A)).toMatchObject({ hazir: 3, kontrol: 0, kalan: 0 });
    expect(ogeler().find((o) => o.chunk_id === "c1")!.content).toBe("Nettoyez la courroie.");
    expect(await yenidenCevir(A, "yok")).toMatchObject({ tamam: false });
  });
});
