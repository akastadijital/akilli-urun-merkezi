// Saklama süresi (migration 20270106090000_core_saklama_suresi): gerçek Postgres'te (PGlite) neyin silindiği, kimin silebildiği
// ve sürelerin kod (src/lib/saklama.ts) ile gizlilik metninde aynı olduğu.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { gizlilik } from "../../src/lib/gizlilik";
import { sayfaDilleri } from "../../src/lib/i18n";
import { SAKLAMA_AY, olcumBasi } from "../../src/lib/saklama";

const dir = join(process.cwd(), "supabase", "migrations");
let d: PGlite;
const sayilar = async (t: string) => (await d.query<{ s: string }>(`select ${t === "requests" ? "no" : "session_id"} as s from ${t} order by 1`)).rows.map((r) => r.s);

beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  await d.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await d.exec(readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, ""));
  await d.exec("insert into companies (slug, name) values ('a', 'A'); insert into products (company_id, slug, name, model) select id, 'm-1', 'M', '1' from companies");
}, 60_000);
afterAll(() => d.close());

it("anon ve authenticated silemez", async () => {
  for (const rol of ["anon", "authenticated"]) {
    await d.exec(`set role ${rol}`);
    await expect(d.query("select public.eski_kayitlari_sil()")).rejects.toThrow(/permission denied/);
    await d.exec("reset role");
  }
});

it("yalnızca süresi geçen kayıt silinir; açık talep ve PDF ekli istek kalır", async () => {
  // Sınır günü koddan: o gün kalır, bir önceki gün silinir (rapor o güne kadar eksiksiz gösterir).
  const [{ bugun }] = (await d.query<{ bugun: string }>("select (now() at time zone 'Europe/Istanbul')::date::text as bugun")).rows;
  const sinir = `${olcumBasi(bugun)}T00:00:00+03:00`;
  for (const t of ["analytics_events", "chat_logs"]) {
    const [s, v] = t === "chat_logs" ? ["grounded", "true"] : ["event", "'open'"];
    await d.exec(`insert into ${t} (product_id, session_id, ${s}, created_at) select id, 'oturum-' || x.s, ${v}, x.z from products,
      (values ('yeni', now()), ('sinirda', '${sinir}'::timestamptz), ('eski', '${sinir}'::timestamptz - interval '1 second')) x(s, z)`);
  }
  await d.exec(`insert into leads (product_id, session_id, kind, created_at) select id, 'oturum-' || x.s, 'ar', x.z from products,
    (values ('yeni', now()), ('orta', now() - interval '22 months'), ('eski', now() - interval '25 months')) x(s, z)`);
  await d.exec(`insert into requests (no, company_id, product_id, kind, note, file_path, created_at, closed_at)
    select x.no, p.company_id, p.id, x.kind, x.note, x.dosya, now() - interval '5 years', x.kapanis from products p, (values
      ('T-ACXK22', 'servis', null, null, null::timestamptz),
      ('T-KAPANN', 'servis', null, null, now() - interval '23 months'),
      ('T-ESKXYZ', 'servis', null, null, now() - interval '25 months'),
      ('T-PDFXYZ', 'istek', 'Yeni kılavuz ektedir', 'a/istek/T-PDFXYZ.pdf', now() - interval '25 months')) x(no, kind, note, dosya, kapanis)`);
  await d.exec(`insert into stone_companies (slug, name) values ('tas-a', 'Taş A');
    insert into stone_slabs (company_id, code, name_tr, kind, finish, lot, width_cm, height_cm, thickness_mm, stock) select id, 'p1', 'P', 'mermer', 'cilali', 'L', 300, 190, 20, 1 from stone_companies;
    insert into stone_events (slab_id, event, locale, session_id, created_at) select id, 'open', 'tr', 'oturum-' || x.s, x.z from stone_slabs,
      (values ('yeni', now()), ('sinirda', '${sinir}'::timestamptz), ('eski', '${sinir}'::timestamptz - interval '1 second')) x(s, z)`);
  await d.exec("set role service_role");
  const r = await d.query<{ r: unknown }>("select public.eski_kayitlari_sil() as r");
  await d.exec("reset role");
  expect(r.rows[0].r).toEqual({ olcum: 1, sohbet: 1, ilgi: 1, talep: 1, tas: 1 });
  expect(await sayilar("analytics_events")).toEqual(["oturum-sinirda", "oturum-yeni"]);
  expect(await sayilar("chat_logs")).toEqual(["oturum-sinirda", "oturum-yeni"]);
  expect(await sayilar("stone_events")).toEqual(["oturum-sinirda", "oturum-yeni"]);
  expect(await sayilar("leads")).toEqual(["oturum-orta", "oturum-yeni"]);
  expect(await sayilar("requests")).toEqual(["T-ACXK22", "T-KAPANN", "T-PDFXYZ"]);
});

it("PDF ekli istek: yalnızca süresi dolan listelenir ve silinir; yalnızca service_role", async () => {
  await d.exec("insert into requests (no, company_id, kind, note, file_path, closed_at) select 'T-PDFYEN', id, 'istek', 'Yeni kılavuz ektedir', 'a/istek/T-PDFYEN.pdf', now() - interval '23 months' from companies");
  for (const rol of ["anon", "authenticated"]) {
    await d.exec(`set role ${rol}`);
    await expect(d.query("select * from public.suresi_gecen_istekler()")).rejects.toThrow(/permission denied/);
    await expect(d.query("select public.istek_sil('T-PDFXYZ')")).rejects.toThrow(/permission denied/);
    await d.exec("reset role");
  }
  await d.exec("set role service_role");
  const sil = async (no: string) => (await d.query<{ r: boolean }>("select public.istek_sil($1) as r", [no])).rows[0].r;
  expect((await d.query("select * from public.suresi_gecen_istekler()")).rows).toEqual([{ no: "T-PDFXYZ", file_path: "a/istek/T-PDFXYZ.pdf" }]);
  expect([await sil("T-PDFYEN"), await sil("T-ACXK22"), await sil("T-PDFXYZ")]).toEqual([false, false, true]);
  await d.exec("reset role");
  expect(await sayilar("requests")).toEqual(["T-ACXK22", "T-KAPANN", "T-PDFYEN"]);
});

it("süreler gizlilik metninde ve SQL'de aynı", () => {
  const istek = readFileSync(join(dir, "20270108090000_core_istek_dosyasi_saklama.sql"), "utf8");
  expect(istek.split(`closed_at < now() - interval '${SAKLAMA_AY.talep} months'`)).toHaveLength(3);
  // eski_kayitlari_sil'in yürürlükteki tanımı: taş sayımını da silen son sürüm.
  const sql = readFileSync(join(dir, "20270110090000_core_tas_kanit_olcum.sql"), "utf8");
  expect(sql).toContain(`v_ay - interval '${SAKLAMA_AY.olcum - 1} months'`);
  expect(sql).toContain(`v_ay - interval '${SAKLAMA_AY.ilgi - 1} months'`);
  expect(sql).toContain(`closed_at < now() - interval '${SAKLAMA_AY.talep} months'`);
  for (const l of sayfaDilleri) {
    const madde = gizlilik[l].bolumler.flatMap((b) => b.maddeler).filter((m) => m.includes(String(SAKLAMA_AY.olcum)) && m.includes(String(SAKLAMA_AY.ilgi)));
    expect(madde, l).toHaveLength(1);
    expect(madde[0], l).toContain("PDF");
  }
});
