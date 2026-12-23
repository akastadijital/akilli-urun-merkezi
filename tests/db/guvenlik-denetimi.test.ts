// Veritabanı güvenlik değişmezleri: supabase/denetim.sql'in şema bölümü, Supabase'in rol ve varsayılan yetkileri
// taklit edilerek (migration'lardan ÖNCE) kurulmuş PGlite'ta koşar. Yeni migration RLS'siz tablo, anon'a açık
// security definer fonksiyon, search_path'siz definer ya da security_invoker'sız görünüm eklerse test düşer.
// Not: migrations.test.ts rolleri migration'lardan sonra yaratır; orada rol varlığına bağlı revoke blokları
// (do $$ … if exists anon …) hiç çalışmaz. Burada çalışır, yani revoke'lar gerçekten sınanır.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const dir = join(process.cwd(), "supabase");
const migrationFiles = readdirSync(join(dir, "migrations")).filter((f) => f.endsWith(".sql")).sort();
const denetim = readFileSync(join(dir, "denetim.sql"), "utf8");
const SUPABASE_ISARETI = "-- @supabase";
const semaDenetimi = denetim.slice(0, denetim.indexOf(SUPABASE_ISARETI));

const withoutVector = (sql: string) =>
  sql
    .replace(/create extension if not exists vector;/g, "")
    .replace(/vector\(\d+\)/g, "text")
    .replace(/^create index .* using hnsw .*;$/gm, "");

// Supabase'in public şeması varsayılanları: yeni tablo, dizi ve fonksiyon anon/authenticated/service_role'e açık.
const SUPABASE_ROLLERI = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

let db: PGlite;
const bulgular = async () => (await db.query<{ bulgu: string; nesne: string }>(semaDenetimi)).rows;

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(SUPABASE_ROLLERI);
  for (const f of migrationFiles) await db.exec(withoutVector(readFileSync(join(dir, "migrations", f), "utf8")));
  await db.exec(readFileSync(join(dir, "seed.sql"), "utf8"));
}, 60_000);
afterAll(async () => db.close());

describe("supabase/denetim.sql", () => {
  it("dosya iki bölümlü: CI'da koşan şema denetimi + yalnızca Supabase'te koşan depo denetimi", () => {
    expect(denetim).toContain(SUPABASE_ISARETI);
    expect(denetim.slice(denetim.indexOf(SUPABASE_ISARETI))).toContain("storage.buckets");
    expect(semaDenetimi).not.toContain("storage.");
  });

  it("servis rolünün değişikliği kayda düşer; anon ve authenticated kaydı okuyamaz", async () => {
    await db.exec("set role service_role; update companies set logo_url = 'https://x.example/l.png' where slug = 'ornek-makine'; reset role");
    const r = await db.query("select entity, changes from change_log order by id desc limit 1");
    expect(r.rows).toEqual([{ entity: "companies", changes: { logo_url: [null, "https://x.example/l.png"] } }]);
    for (const rol of ["anon", "authenticated"]) {
      await db.exec(`set role ${rol}`);
      await expect(db.query("select 1 from change_log")).rejects.toThrow(/permission denied/);
      await db.exec("reset role");
    }
  });

  it("bütün migration'lar + seed sonrası bulgu yok", async () => {
    expect(await bulgular()).toEqual([]);
  });

  it("denetim bozulmayı yakalar (RLS'siz tablo, anon'a açık definer, search_path'siz definer, invoker'sız görünüm)", async () => {
    await db.exec("begin");
    try {
      await db.exec(`
        create table public.denetim_rls_yok (id int);
        create function public.denetim_definer() returns int language sql security definer set search_path = '' as 'select 1';
        create function public.denetim_yolsuz() returns int language sql security definer as 'select 1';
        revoke execute on function public.denetim_yolsuz() from public, anon, authenticated;
        create view public.denetim_gorunum as select 1 as x;
      `);
      const b = await bulgular();
      expect(b).toEqual(
        expect.arrayContaining([
          { bulgu: "RLS kapalı tablo", nesne: "denetim_rls_yok" },
          { bulgu: "anon/authenticated çalıştırabilen security definer fonksiyon", nesne: "denetim_definer()" },
          { bulgu: "search_path sabitlenmemiş security definer fonksiyon", nesne: "denetim_yolsuz()" },
          { bulgu: "security_invoker olmayan, anon/authenticated okuyabilen görünüm", nesne: "denetim_gorunum" },
        ]),
      );
      // Sabit search_path'li ve revoke edilmiş definer temizdir; anon'un okuyamadığı görünüm de.
      expect(b.some((x) => x.nesne === "denetim_yolsuz()" && x.bulgu.startsWith("anon"))).toBe(false);
    } finally {
      await db.exec("rollback");
    }
  });

  it("yayında onaysız kılavuzu yakalar", async () => {
    await db.exec("begin");
    try {
      // Onay kilidi tetikleyicisi onaysız yayını engeller; denetimin kendisini sınamak için tetikleyiciyi bu işlemde kapat.
      await db.exec("set local session_replication_role = replica");
      const m = await db.query<{ id: string }>("select id from public.manuals where status = 'published' limit 1");
      await db.exec(`delete from public.approvals where manual_id = '${m.rows[0].id}'`);
      expect(await bulgular()).toContainEqual({ bulgu: "yayında onaysız kılavuz", nesne: m.rows[0].id });
    } finally {
      await db.exec("rollback");
    }
  });
});
