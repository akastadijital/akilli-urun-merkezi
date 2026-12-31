// Kılavuz çevirisi (migration 20261223090000_core_ceviri): gerçek Postgres'te (PGlite) kurallar.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Paket } from "../../src/lib/manual/paket";

const dir = join(process.cwd(), "supabase", "migrations");
const vektorsuz = (sql: string) =>
  sql
    .replace(/create extension if not exists vector;/g, "")
    .replace(/vector\(\d+\)/g, "text")
    .replace(/^create index .* using hnsw .*;$/gm, "");

let d: PGlite;
let kaynak: Paket;
type Ek = { kaynakDil?: string; kaynakRevizyon?: string };

const aktar = (p: unknown) => d.query("select public.kilavuz_aktar($1::jsonb, '{}'::jsonb)", [JSON.stringify(p)]);
const yayinla = (dil: string, rev: string) =>
  d.query("select public.kilavuz_yayinla($1, $2, $3, $4, null)", ["ceviri-urun", dil, rev, "TEST — üretici onayı değildir"]);
const durum = async (dil: string, rev: string) =>
  (await d.query<{ status: string }>(
    "select m.status from manuals m join products p on p.id = m.product_id where p.slug = 'ceviri-urun' and m.locale = $1 and m.revision = $2",
    [dil, rev],
  )).rows[0]?.status;
/** Kaynağın çevirisi: metin değişir, yapı aynı kalır. */
const ceviri = (dil: string, degis?: (p: Paket) => void, ek: Ek = {}): unknown => {
  const p = structuredClone(kaynak);
  p.parcalar = p.parcalar.map((c) => ({ ...c, baslik: `[${dil}] ${c.baslik}`, metin: `[${dil}] ${c.metin}` }));
  degis?.(p);
  return { ...p, kilavuz: { ...p.kilavuz, dil, kaynakDil: "tr", kaynakRevizyon: kaynak.kilavuz.revizyon, ...ek } };
};

beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  await d.exec("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await d.exec(vektorsuz(readFileSync(join(dir, f), "utf8")));
  await d.exec("grant usage on schema public to anon, authenticated, service_role;");
  kaynak = JSON.parse(readFileSync(join(process.cwd(), "musteriler/ornek-makine/pk-200/islenmis/paket.tr.json"), "utf8")) as Paket;
  kaynak.firma.slug = "ceviri-firma";
  kaynak.urun.slug = "ceviri-urun";
  await aktar(kaynak);
});
afterAll(async () => d.close());

describe("kılavuz çevirisi", () => {
  it("fr/it/es/ar kaynaksız aktarılamaz; bilinmeyen dil ve yarım kaynak bilgisi reddedilir", async () => {
    await expect(aktar(ceviri("fr", undefined, { kaynakDil: undefined, kaynakRevizyon: undefined }))).rejects.toThrow(/çevirisi olarak/);
    await expect(aktar(ceviri("fr", undefined, { kaynakRevizyon: undefined }))).rejects.toThrow(/birlikte/);
    await expect(aktar(ceviri("pt"))).rejects.toThrow(/kilavuz.dil/);
    await expect(aktar(ceviri("fr", undefined, { kaynakRevizyon: "yok" }))).rejects.toThrow(/kaynağı bulunamadı/);
    await expect(d.exec("insert into manuals (product_id, locale, revision, published_at, pdf_url, status) select id, 'it', 'x', now(), 'https://x', 'draft' from products limit 1")).rejects.toThrow();
  });

  it("bölüm sayısı, sayfa, risk, etiket ve hata kodu kaynakla aynı değilse reddedilir", async () => {
    const bozuk: [string, (p: Paket) => void, RegExp][] = [
      ["eksik bölüm", (p) => void p.parcalar.pop(), /risk işareti/],
      ["risk kaldırılmış", (p) => void (p.parcalar.find((c) => c.risk)!.risk = false), /risk işareti/],
      ["sayfa", (p) => void (p.parcalar[0].sayfaBitis += 1), /risk işareti/],
      ["etiket", (p) => void (p.parcalar.find((c) => c.parcaEtiketi)!.parcaEtiketi = null), /risk işareti/],
      ["hata kodu", (p) => void (p.hataKodlari[0].kod = "E-99"), /hata kodları/],
      ["hata kodu eksik", (p) => void p.hataKodlari.pop(), /hata kodları/],
    ];
    for (const [ad, f, neden] of bozuk) await expect(aktar(ceviri("fr", f)), ad).rejects.toThrow(neden);
    expect(await durum("fr", kaynak.kilavuz.revizyon)).toBeUndefined();
  });

  it("çeviri kaynağı yayında olmadan yayınlanamaz; kaynak yenilenince çevirileri de eskir", async () => {
    const rev = kaynak.kilavuz.revizyon;
    await aktar(ceviri("fr"));
    await aktar(ceviri("en"));
    await expect(yayinla("fr", rev)).rejects.toThrow(/yayında değil/);
    await yayinla("tr", rev);
    await yayinla("fr", rev);
    await yayinla("en", rev);
    await expect(d.exec("update manuals set source_locale = 'de' where locale = 'fr'")).rejects.toThrow(/icerik_kilidi/);

    // Yayındaki çevirinin düzeltmesi: yeni revizyon adı, aynı kaynak.
    const duzeltme = ceviri("fr") as { kilavuz: { revizyon: string } };
    duzeltme.kilavuz.revizyon = `${rev}-T2`;
    await aktar(duzeltme);
    await yayinla("fr", `${rev}-T2`);
    expect(await durum("fr", rev)).toBe("superseded");

    const yeni = structuredClone(kaynak);
    yeni.kilavuz.revizyon = "Rev. 9";
    await aktar(yeni);
    await yayinla("tr", "Rev. 9");
    expect([await durum("tr", rev), await durum("fr", `${rev}-T2`), await durum("en", rev), await durum("tr", "Rev. 9")]).toEqual([
      "superseded", "superseded", "superseded", "published",
    ]);
    // Eski kaynağın çevirisi artık yayınlanamaz.
    await aktar(ceviri("es"));
    await expect(yayinla("es", rev)).rejects.toThrow(/yayında değil/);
  });

  it("onay sayfası çeviride özgün metni yanında döner; özgün kılavuzda kaynak boş", async () => {
    const oku = async (dil: string, rev: string, n: number) => {
      const ozet = n.toString(16).padStart(64, "0");
      await d.query("select public.onay_istegi_olustur($1, $2, $3, $4, 14)", ["ceviri-urun", dil, rev, ozet]);
      return (await d.query<{ r: { kilavuz: { kaynakDil: string | null }; parcalar: { metin: string; kaynak: { metin: string } | null }[]; hata_kodlari: { kaynak: string }[] } }>(
        "select public.onay_istegi_oku($1) r", [ozet],
      )).rows[0].r;
    };
    await aktar(ceviri("it"));
    const it_ = await oku("it", kaynak.kilavuz.revizyon, 1);
    expect(it_.kilavuz.kaynakDil).toBe("tr");
    expect(it_.parcalar.map((p) => p.metin)).toEqual(kaynak.parcalar.map((p) => `[it] ${p.metin}`));
    expect(it_.parcalar.map((p) => p.kaynak?.metin)).toEqual(kaynak.parcalar.map((p) => p.metin));
    expect(it_.hata_kodlari.map((h) => h.kaynak).join("\n")).toContain(kaynak.hataKodlari[0].anlam);
    const ozgun = structuredClone(kaynak);
    ozgun.kilavuz.revizyon = "Rev. 10";
    await aktar(ozgun);
    const tr = await oku("tr", "Rev. 10", 2);
    expect([tr.kilavuz.kaynakDil, tr.parcalar[0].kaynak]).toEqual([null, null]);
  });

  it("çeviri değişince açık onay bağlantısı iptal olur; metin aynı kalınca olmaz; başka dilinkine dokunulmaz", async () => {
    // Kaynak "Rev. 9" yayında: fr ve ar taslağı + bağlantısı.
    const p = (dil: string) => {
      const x = ceviri(dil, undefined, { kaynakRevizyon: "Rev. 9" }) as { kilavuz: { revizyon: string } };
      x.kilavuz.revizyon = "Rev. 9";
      return x;
    };
    const istek = async (dil: string) =>
      (await d.query<{ status: string }>(
        "select a.status from approval_requests a join manuals m on m.id = a.manual_id where m.locale = $1 and m.revision = 'Rev. 9' order by a.created_at desc limit 1", [dil],
      )).rows[0].status;
    for (const [i, dil] of ["fr", "ar"].entries()) {
      await aktar(p(dil));
      await d.query("select public.onay_istegi_olustur('ceviri-urun', $1, 'Rev. 9', $2, 14)", [dil, (i + 10).toString(16).padStart(64, "0")]);
    }
    const parca = "(select c.id from manual_chunks c join manuals m on m.id = c.manual_id where m.locale = 'tr' and m.revision = 'Rev. 9' order by c.ord limit 1)";
    await d.exec(`insert into translation_items (manual_id, locale, chunk_id, content, status) select c.manual_id, 'fr', c.id, 'eski', 'auto' from manual_chunks c where c.id = ${parca}`);
    expect(await istek("fr")).toBe("revoked");
    await d.query("select public.onay_istegi_olustur('ceviri-urun', 'fr', 'Rev. 9', $1, 14)", ["c".repeat(64)]);
    await d.exec(`update translation_items set status = 'human', content = 'eski' where locale = 'fr' and chunk_id = ${parca}`);
    expect(await istek("fr")).toBe("open");
    await d.exec(`update translation_items set content = 'yeni' where locale = 'fr' and chunk_id = ${parca}`);
    expect(await istek("fr")).toBe("revoked");
    await d.query("select public.onay_istegi_olustur('ceviri-urun', 'fr', 'Rev. 9', $1, 14)", ["d".repeat(64)]);
    await d.exec(`delete from translation_items where locale = 'fr' and chunk_id = ${parca}`);
    expect([await istek("fr"), await istek("ar")]).toEqual(["revoked", "open"]);
  });

  it("çeviri üreticinin o dildeki kendi kılavuzunun yerini almaz: ne taslağın üstüne yazılır ne yayını devralır", async () => {
    const ozgun = structuredClone(kaynak) as unknown as { kilavuz: { dil: string; revizyon: string } };
    ozgun.kilavuz = { ...ozgun.kilavuz, dil: "de", revizyon: "Rev. 9" };
    const cev = ceviri("de", undefined, { kaynakRevizyon: "Rev. 9" }) as typeof ozgun;
    cev.kilavuz.revizyon = "Rev. 9";
    await aktar(ozgun);
    await expect(aktar(cev)).rejects.toThrow(/yerine çeviri yazılamaz/);
    cev.kilavuz.revizyon = "Rev. 9-T2";
    await aktar(cev);
    await yayinla("de", "Rev. 9");
    await expect(yayinla("de", "Rev. 9-T2")).rejects.toThrow(/kendi kılavuzu var/);
    expect(await durum("de", "Rev. 9")).toBe("published");
  });

  it("çevirinin çevirisi olmaz", async () => {
    const p = ceviri("de", undefined, { kaynakDil: "en" });
    await expect(aktar(p)).rejects.toThrow(/kaynağı bulunamadı/);
  });

  it("translation_terms: RLS açık, anon göremez; kılavuz + dil başına tek liste", async () => {
    const m = (await d.query<{ id: string }>("select m.id from manuals m join products p on p.id = m.product_id where p.slug = 'ceviri-urun' and m.locale = 'tr' limit 1")).rows[0].id;
    const ekle = (dil: string, t: string) => d.query("insert into translation_terms (manual_id, locale, terms) values ($1, $2, $3::jsonb)", [m, dil, t]);
    await ekle("fr", '[{"kaynak":"Kapak","hedef":"capot"}]');
    await expect(ekle("fr", "[]")).rejects.toThrow(/duplicate/);
    await expect(ekle("pt", "[]")).rejects.toThrow();
    await expect(ekle("it", "{}")).rejects.toThrow();
    expect((await d.query<{ r: boolean }>("select relrowsecurity r from pg_class where relname = 'translation_terms'")).rows[0].r).toBe(true);
    for (const rol of ["anon", "authenticated"]) {
      await d.exec(`set role ${rol}`);
      try {
        await expect(d.query("select * from translation_terms")).rejects.toThrow(/permission denied/);
      } finally {
        await d.exec("reset role");
      }
    }
  });

  it("translation_items: RLS açık, anon göremez; bir bölüm bir dilde bir kez; bölüm ya da hata kodu", async () => {
    const ids = (await d.query<{ m: string; c: string; e: string }>(
      `select m.id m, (select id from manual_chunks where manual_id = m.id limit 1) c, (select id from error_codes where manual_id = m.id limit 1) e
         from manuals m where m.locale = 'tr' and m.revision = 'Rev. 9'`,
    )).rows[0];
    const ekle = (chunk: string | null, kod: string | null, status = "auto") =>
      d.query("insert into translation_items (manual_id, locale, chunk_id, error_code_id, content, status) values ($1,'fr',$2,$3,'x',$4)", [ids.m, chunk, kod, status]);
    await ekle(ids.c, null);
    await ekle(null, ids.e, "review");
    await expect(ekle(ids.c, null)).rejects.toThrow();
    await expect(ekle(ids.c, ids.e)).rejects.toThrow();
    await expect(ekle(null, null)).rejects.toThrow();
    for (const rol of ["anon", "authenticated"]) {
      await d.exec(`set role ${rol}`);
      try {
        await expect(d.query("select * from translation_items")).rejects.toThrow(/permission denied/);
        await expect(aktar(kaynak)).rejects.toThrow(/permission denied/);
      } finally {
        await d.exec("reset role");
      }
    }
    await d.exec("set role service_role");
    try {
      expect((await d.query("select 1 from translation_items")).rows).toHaveLength(2);
    } finally {
      await d.exec("reset role");
    }
  });
});
