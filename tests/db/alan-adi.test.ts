// Müşteri alan adı (migration 20261224090000_core_alan_adi): gerçek Postgres'te (PGlite) kurallar.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, expect, it } from "vitest";

const dir = join(process.cwd(), "supabase", "migrations");
let d: PGlite;
beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  await d.exec("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await d.exec(readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, ""));
  await d.exec("insert into companies (slug, name) values ('a', 'A'), ('b', 'B')");
});
afterAll(async () => d.close());

it("alan adı bir firmaya aittir, biçimi denetlenir; değişince doğrulama düşer", async () => {
  const dogru = async () => (await d.query<{ v: string | null }>("select domain_verified_at v from companies where slug = 'a'")).rows[0].v;
  await d.exec("update companies set custom_domain = 'qr.a.com' where slug = 'a'");
  await expect(d.exec("update companies set custom_domain = 'qr.a.com' where slug = 'b'")).rejects.toThrow(/duplicate|unique/);
  for (const x of ["QR.a.com", "https://qr.a.com", "a", "qr.a.com/x", "10.0.0.1", ""])
    await expect(d.query("update companies set custom_domain = $1 where slug = 'b'", [x]), x).rejects.toThrow(/custom_domain_bicim/);
  await d.exec("update companies set domain_verified_at = now() where slug = 'a'");
  await d.exec("update companies set name = 'A2' where slug = 'a'");
  expect(await dogru()).not.toBeNull();
  await d.exec("update companies set custom_domain = 'qr2.a.com' where slug = 'a'");
  expect(await dogru()).toBeNull();
  await d.exec("update companies set custom_domain = null, domain_verified_at = now() where slug = 'a'");
  expect(await dogru()).toBeNull();
});
