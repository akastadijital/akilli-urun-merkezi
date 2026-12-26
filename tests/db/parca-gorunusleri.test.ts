// Parça görünüşleri (migration 20270101090000_core_parca_gorunusleri): gerçek Postgres'te (PGlite) yetkiler, kısıtlar, silme.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, expect, it } from "vitest";

const dir = join(process.cwd(), "supabase", "migrations");
let d: PGlite;
const ekle = (tag: string, surum = 1) =>
  d.query("insert into public.part_looks (product_id, tag, glb_url, model_version, vectors, image) select id, $1, 'https://x/a.glb', $2, 'AA', 'AA' from products", [tag, surum]);

beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  await d.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;`);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await d.exec(readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, ""));
  await d.exec(`insert into companies (slug, name) values ('a', 'A'); insert into products (company_id, slug, name, model) select id, 'm-1', 'M', '1' from companies;
    insert into parts (product_id, tag, label) select id, 'pompa', 'Pompa' from products`);
});
afterAll(() => d.close());

it("anon ve authenticated okuyamaz, yazamaz; service_role yazar; RLS açık", async () => {
  for (const rol of ["anon", "authenticated"]) {
    await d.exec(`set role ${rol}`);
    try {
      await expect(d.query("select * from public.part_looks")).rejects.toThrow(/permission denied/);
      await expect(d.query("delete from public.part_looks")).rejects.toThrow(/permission denied/);
    } finally {
      await d.exec("reset role");
    }
  }
  await d.exec("set role service_role");
  try {
    await ekle("pompa");
  } finally {
    await d.exec("reset role");
  }
  expect((await d.query("select 1 from pg_tables where tablename = 'part_looks' and rowsecurity")).rows).toHaveLength(1);
});

it("parça başına tek satır; listede olmayan parça ve geçersiz sürüm reddedilir; parça silinince görünüşü de silinir", async () => {
  await expect(ekle("pompa")).rejects.toThrow(/part_looks_pkey/);
  await expect(ekle("yok")).rejects.toThrow(/foreign key/);
  await expect(ekle("pompa", 0)).rejects.toThrow(/model_version/);
  await d.exec("delete from parts where tag = 'pompa'");
  expect((await d.query("select * from part_looks")).rows).toEqual([]);
});
