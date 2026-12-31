// Onay kuralları veritabanında (migration 20270107090000_core_onay_veritabani): reddedilen içerik, kanıt, bağlantı kaydı, asıl tarih.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { yayinSql, type Paket } from "../../src/lib/manual/paket";

const dir = join(process.cwd(), "supabase", "migrations");
const YENI = "20270107090000_core_onay_veritabani.sql";
const dosyalar = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const oku = (f: string) =>
  readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, "");
const KANIT = "Kanıt: E-posta, 2026-12-30. Ali Veli'nin e-postası, firma klasöründe";
const BAGLANTI = "Ali Veli, Müdür (onay bağlantısıyla)";
const paket = JSON.parse(readFileSync(join(process.cwd(), "musteriler/ornek-makine/pk-200/islenmis/paket.tr.json"), "utf8")) as Paket;

let d: PGlite;
let no = 0;
let urun = "";
async function kur(son = dosyalar.length) {
  const x = new PGlite({ extensions: { pgcrypto } });
  await x.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const f of dosyalar.slice(0, son)) await x.exec(oku(f));
  return x;
}
const p = (rev: string, ek = "", pdf = paket.kilavuz.pdfUrl) => {
  const k = structuredClone(paket);
  k.firma.slug = "f-onay";
  k.urun.slug = urun;
  k.kilavuz.revizyon = rev;
  k.parcalar[0].metin += ek;
  k.kilavuz.pdfUrl = pdf;
  return JSON.stringify(k);
};
const aktar = (x: PGlite, rev: string, ek = "", pdf?: string) => x.query("select public.kilavuz_aktar($1::jsonb, '{}'::jsonb)", [p(rev, ek, pdf)]);
const yayinla = (x: PGlite, rev: string, kim = "Ali Veli, Müdür", not: string | null = KANIT) =>
  x.query("select public.kilavuz_yayinla($1, 'tr', $2, $3, $4)", [urun, rev, kim, not]);
async function baglanti(x: PGlite, rev: string, karar: "onay" | "red") {
  const ozet = (++no).toString(16).padStart(64, "0");
  await x.query("select public.onay_istegi_olustur($1, 'tr', $2, $3)", [urun, rev, ozet]);
  await x.query("select public.onay_istegi_karar($1, $2, 'Ali Veli', 'Müdür', $3, $4)", [ozet, karar, karar === "red" ? "Bölüm 3 yanlış" : null, BAGLANTI]);
}
const onay = async (x: PGlite, rev: string) =>
  (await x.query<{ approved_by: string; approved_at: Date; note: string | null; request_id: string | null; restored_at: Date | null }>(
    "select a.* from approvals a join manuals m on m.id = a.manual_id join products p on p.id = m.product_id where p.slug = $1 and m.revision = $2", [urun, rev])).rows[0];
const durum = async (x: PGlite, rev: string) =>
  (await x.query<{ status: string }>("select m.status from manuals m join products p on p.id = m.product_id where p.slug = $1 and m.revision = $2", [urun, rev])).rows[0].status;
const engel = async (x: PGlite, rev: string) =>
  (await x.query<{ r: { red?: { not: string } | null } }>("select public.onay_istegi_durumu($1, 'tr', $2) as r", [urun, rev])).rows[0].r.red;

beforeAll(async () => { d = await kur(); }, 60_000);
afterAll(() => d.close());
beforeEach(() => { urun = `u-onay-${++no}`; });

describe("reddedilen içerik", () => {
  it("panelden ve CLI'den yayınlanamaz; revizyon adı değişse de", async () => {
    await aktar(d, "r1");
    await baglanti(d, "r1", "red");
    expect(await engel(d, "r1")).toMatchObject({ not: "Bölüm 3 yanlış" });
    await expect(yayinla(d, "r1")).rejects.toThrow(/reddetti/);
    await expect(d.exec(yayinSql({ urunSlug: urun, dil: "tr", revizyon: "r1", onaylayan: "Ali Veli, Müdür", not: KANIT }))).rejects.toThrow(/reddetti/);
    await d.exec("rollback");
    await aktar(d, "r2");
    await expect(yayinla(d, "r2")).rejects.toThrow(/reddetti/);
    expect([await durum(d, "r1"), await durum(d, "r2"), await onay(d, "r1")]).toEqual(["draft", "draft", undefined]);
  });
  it("aynı PDF yeniden yüklenince (yeni adres) ya da yalnız boşluk değişince red durur", async () => {
    await aktar(d, "r1");
    await baglanti(d, "r1", "red");
    await aktar(d, "r1", " ", "https://ornek.example/yeni-yol.pdf");
    expect(await engel(d, "r1")).toBeTruthy();
    await expect(yayinla(d, "r1")).rejects.toThrow(/reddetti/);
    await aktar(d, "r2", "", "https://ornek.example/baska.pdf");
    await expect(yayinla(d, "r2")).rejects.toThrow(/reddetti/);
  });
  it("yedekten dönen onay reddi aşamaz; üretici sonradan onayladıysa red hükümsüzdür", async () => {
    await aktar(d, "r1");
    await baglanti(d, "r1", "red");
    await aktar(d, "r2");
    await expect(d.query("select public.kilavuz_yayinla($1, 'tr', 'r2', 'Ali Veli', $2, asil_tarih => '2026-12-08')", [urun, KANIT])).rejects.toThrow(/reddetti/);
    await baglanti(d, "r1", "onay");
    await yayinla(d, "r2");
    expect(await durum(d, "r2")).toBe("published");
  });
  it("red kararından sonra açılan bağlantı reddi örtmez", async () => {
    await aktar(d, "r1");
    await baglanti(d, "r1", "red");
    await d.query("select public.onay_istegi_olustur($1, 'tr', 'r1', $2)", [urun, "f".repeat(64)]);
    expect(await engel(d, "r1")).toBeTruthy();
    await expect(yayinla(d, "r1")).rejects.toThrow(/reddetti/);
  });
  it("düzeltilip yeni bağlantıyla onaylanan yayınlanır; düzeltilmiş içerikte engel kalkar", async () => {
    await aktar(d, "r1");
    await baglanti(d, "r1", "red");
    await aktar(d, "r1", " Düzeltildi.");
    expect(await engel(d, "r1")).toBeFalsy();
    await baglanti(d, "r1", "onay");
    expect(await durum(d, "r1")).toBe("published");
  });
  it("üretici aynı içeriği yeni bağlantıyla kendisi onaylarsa yayınlanır", async () => {
    await aktar(d, "r1");
    await baglanti(d, "r1", "red");
    await baglanti(d, "r1", "onay");
    expect(await durum(d, "r1")).toBe("published");
  });
});

describe("kanıt ve bağlantı kaydı", () => {
  it.each([null, "", "tamam", "Kanıt: ", "Kanıt: E-posta", "Kanıt: E-posta, 2026-12-30. kısa"])("kanıtsız onay yazılamaz: %s", async (not) => {
    await aktar(d, "r1");
    await expect(yayinla(d, "r1", "Ali Veli, Müdür", not)).rejects.toThrow(/kanıt/i);
    await expect(d.query("select public.kilavuz_eskit($1, 'tr', 'r1', 'Ali Veli', $2)", [urun, not])).rejects.toThrow(/kanıt/i);
    expect(await durum(d, "r1")).toBe("draft");
  });
  it.each([
    [BAGLANTI, KANIT],
    ["ALİ VELİ (ONAY BAĞLANTISIYLA)", KANIT],
    ["Ali Veli, Müdür", "Kanıt: üretici onay bağlantısı, 2026-12-30. Kayıt sistemde duruyor"],
  ])("bağlantı kaydı olmadan bağlantı yazılamaz: %s", async (kim, not) => {
    await aktar(d, "r1");
    await expect(yayinla(d, "r1", kim, not)).rejects.toThrow(/bağlantı/i);
  });
  it("kanıtlı panel onayı ve TEST onayı geçer; bağlantı kaydı boştur", async () => {
    await aktar(d, "r1");
    await yayinla(d, "r1");
    expect(await onay(d, "r1")).toMatchObject({ note: KANIT, request_id: null, restored_at: null });
    await aktar(d, "r2", " a");
    await yayinla(d, "r2", "TEST — üretici onayı değildir", null);
    expect(await durum(d, "r2")).toBe("published");
    await aktar(d, "r3", " b");
    await expect(yayinla(d, "r3", "Ali Veli, Test Mühendisi", null)).rejects.toThrow(/kanıt/i);
  });
  it("bağlantıyla onay, onaylanan isteğe bağlanır; başkasının ya da açık isteğin kaydı kullanılamaz", async () => {
    await aktar(d, "r1");
    await baglanti(d, "r1", "onay");
    const o = await onay(d, "r1");
    expect(o.request_id).toMatch(/^[0-9a-f-]{36}$/);
    await aktar(d, "r2", " a");
    await expect(d.query("select public.kilavuz_yayinla($1, 'tr', 'r2', 'Ali Veli', null, istek => $2)", [urun, o.request_id])).rejects.toThrow(/bağlantı/i);
    await d.query("select public.onay_istegi_olustur($1, 'tr', 'r2', $2)", [urun, "e".repeat(64)]);
    const acik = (await d.query<{ id: string }>("select id from approval_requests where token_hash = $1", ["e".repeat(64)])).rows[0].id;
    await expect(d.query("select public.kilavuz_yayinla($1, 'tr', 'r2', 'Ali Veli', null, istek => $2)", [urun, acik])).rejects.toThrow(/bağlantı/i);
  });
  it("yeni imzalar da yalnızca service_role'e açık", async () => {
    const r = await d.query<{ f: string; anon: boolean; auth: boolean; servis: boolean }>(`select p.oid::regprocedure::text as f, has_function_privilege('anon', p.oid, 'execute') as anon,
      has_function_privilege('authenticated', p.oid, 'execute') as auth, has_function_privilege('service_role', p.oid, 'execute') as servis
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('kilavuz_yayinla','kilavuz_eskit','kilavuz_reddi','kilavuz_metin_ozeti','approval_requests_metin','onay_istegi_karar','onay_istegi_durumu','approvals_kural')`);
    expect(r.rows).toHaveLength(8);
    expect(r.rows.filter((x) => x.anon || x.auth)).toEqual([]);
    expect(r.rows.filter((x) => !x.servis && !/^(approvals_kural|approval_requests_metin)/.test(x.f))).toEqual([]);
  });
});

describe("yedekten dönen onay", () => {
  const ASIL = "2026-12-08T09:10:11.123Z";
  it.each(["kilavuz_yayinla", "kilavuz_eskit"])("%s asıl tarihi korur; kanıtsız eski kayıt da döner", async (f) => {
    await aktar(d, "r1");
    await d.query(`select public.${f}($1, 'tr', 'r1', $2, null, asil_tarih => $3)`, [urun, BAGLANTI, ASIL]);
    const o = await onay(d, "r1");
    expect(o.approved_at.toISOString()).toBe(ASIL);
    expect(o.restored_at).toBeInstanceOf(Date);
    expect(o.request_id).toBeNull();
  });
  it("ileri tarih reddedilir; yedekten gelmeyen onayın tarihi elle verilemez", async () => {
    await aktar(d, "r1");
    await expect(d.query("select public.kilavuz_yayinla($1, 'tr', 'r1', 'A B', $2, asil_tarih => now() + interval '1 day')", [urun, KANIT])).rejects.toThrow(/tarih/);
    await d.query("insert into approvals (manual_id, approved_by, note, approved_at) select m.id, 'Ali Veli', $2, '2020-01-01' from manuals m join products p on p.id = m.product_id where p.slug = $1", [urun, KANIT]);
    expect((await onay(d, "r1")).approved_at.getFullYear()).toBeGreaterThan(2025);
  });
});

it("var olan kayıtlar: bağlantı kaydı eşlenir, geri yükleme günü asıl tarihe döner, kanıtsız eski kayıt durur", async () => {
  const x = await kur(dosyalar.indexOf(YENI));
  await aktar(x, "r1");
  await baglanti(x, "r1", "onay");
  await aktar(x, "r2", " a");
  await yayinla(x, "r2", "Ayşe", "tamam [yedekten geri yüklendi; asıl onay: 2026-12-08T09:10:11+00:00]");
  await aktar(x, "r3", " b");
  await yayinla(x, "r3", "Ayşe (onay bağlantısıyla)", null);
  await x.exec(oku(YENI));
  expect((await onay(x, "r1")).request_id).toBeTruthy();
  const r2 = await onay(x, "r2");
  expect([r2.approved_at.toISOString(), r2.restored_at !== null, r2.note?.startsWith("tamam")]).toEqual(["2026-12-08T09:10:11.000Z", true, true]);
  expect(await onay(x, "r3")).toMatchObject({ request_id: null, restored_at: null, note: null });
  // Kilit geri açılmış olmalı
  await expect(x.exec("update approvals set approved_by = 'Başkası'")).rejects.toThrow(/onay_kilidi/);
  await x.close();
}, 60_000);
