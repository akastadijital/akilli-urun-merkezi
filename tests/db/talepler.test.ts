// Talep kaydı (migration 20261230090000_core_talepler): gerçek Postgres'te (PGlite) kısıtlar ve yetkiler.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, expect, it } from "vitest";

const dir = join(process.cwd(), "supabase", "migrations");
let d: PGlite;
const ekle = (alan: Record<string, string | null>) => {
  const a = Object.keys(alan);
  return d.query(`insert into public.requests (${["company_id", ...a].join(", ")}) values ((select id from companies where slug = 'a'), ${a.map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(alan));
};
let urun: string;

beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  await d.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;`);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await d.exec(readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, ""));
  await d.exec("insert into companies (slug, name) values ('a', 'A'); insert into products (company_id, slug, name, model) select id, 'm-1', 'M', '1' from companies");
  urun = (await d.query<{ id: string }>("select id from products")).rows[0].id;
});
afterAll(() => d.close());

it("anon ve authenticated okuyamaz, yazamaz; service_role yazar", async () => {
  for (const rol of ["anon", "authenticated"]) {
    await d.exec(`set role ${rol}`);
    try {
      await expect(d.query("select * from public.requests")).rejects.toThrow(/permission denied/);
      await expect(d.query("insert into public.requests (no) values ('T-AAAAAA')")).rejects.toThrow(/permission denied/);
    } finally {
      await d.exec("reset role");
    }
  }
  await d.exec("set role service_role");
  try {
    await ekle({ no: "T-AAAAAA", product_id: urun, kind: "servis", part_tag: "x", error_code: "E-1", country: "DE", locale: "de" });
  } finally {
    await d.exec("reset role");
  }
});

it("son kullanıcı talebinde serbest metin ve dosya olamaz; istek metinsiz olamaz; numara tekildir", async () => {
  await expect(ekle({ no: "T-BBBBBB", product_id: urun, kind: "servis", note: "Adım Ali Veli" })).rejects.toThrow(/requests_istek/);
  await expect(ekle({ no: "T-BBBBBB", product_id: urun, kind: "parca", file_path: "a/istek/T-BBBBBB.pdf" })).rejects.toThrow(/requests_dosya/);
  await expect(ekle({ no: "T-BBBBBB", kind: "istek" })).rejects.toThrow(/requests_istek/);
  await expect(ekle({ no: "T-BBBBBB", kind: "servis" })).rejects.toThrow(/requests_urun/);
  await expect(ekle({ no: "T-AAAAAA", product_id: urun, kind: "basili" })).rejects.toThrow(/duplicate key/);
  await expect(ekle({ no: "T-0O1IAA", product_id: urun, kind: "basili" })).rejects.toThrow(/check constraint/);
  await ekle({ no: "T-BBBBBB", kind: "istek", note: "Yeni revizyon", file_path: "a/istek/T-BBBBBB.pdf" });
});
