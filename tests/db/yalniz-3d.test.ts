// Yalnız 3D yayın (migration 20261231090000_core_yalniz_3d): gerçek Postgres'te (PGlite) koşullar ve yetkiler.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, expect, it } from "vitest";

const dir = join(process.cwd(), "supabase", "migrations");
let d: PGlite;
const yayinla = (firma = "a", urun = "m-1", onay = "Ayşe, Müdür", kanit: string | null = "Kanıt: E-posta, 2026-12-30") =>
  d.query("select public.yalniz_3d_yayinla($1, $2, $3, $4)", [firma, urun, onay, kanit]);
const durum = async () => (await d.query<{ status: string }>("select status from products where slug = 'm-1'")).rows[0].status;

beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  await d.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await d.exec(readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, ""));
  await d.exec("insert into companies (slug, name) values ('a', 'A'); insert into products (company_id, slug, name, model) select id, 'm-1', 'M', '1' from companies");
});
afterAll(() => d.close());

it("anon ve authenticated tabloyu okuyamaz, yayınlayamaz", async () => {
  for (const rol of ["anon", "authenticated"]) {
    await d.exec(`set role ${rol}`);
    try {
      await expect(d.query("select * from public.showroom_approvals")).rejects.toThrow(/permission denied/);
      await expect(yayinla()).rejects.toThrow(/permission denied/);
    } finally {
      await d.exec("reset role");
    }
  }
});

it("3D modeli, servis iletişimi ve onaylayan olmadan yayınlanmaz; demo ve başka firmanın ürünü yayınlanmaz", async () => {
  await expect(yayinla()).rejects.toThrow(/taslak değil/);
  await d.exec("update products set model_3d_url = 'https://x.co/a.glb'");
  await expect(yayinla()).rejects.toThrow(/taslak değil/);
  await d.exec("update companies set service_email = 's@a.co'");
  await expect(yayinla("b")).rejects.toThrow(/taslak değil/);
  await expect(yayinla("a", "m-1", " ")).rejects.toThrow(/check constraint/);
  await expect(yayinla("a", "m-1", "Ayşe, Müdür", null)).rejects.toThrow(/kanıtını yazın/);
  await d.exec("update products set demo_until = current_date + 5");
  await expect(yayinla()).rejects.toThrow(/taslak değil/);
  await d.exec("update products set demo_until = null");
  expect(await durum()).toBe("draft");
  // Onay kaydı olmadan doğrudan yayın: kilit durdurur.
  await expect(d.exec("update products set status = 'published'")).rejects.toThrow(/onay_kilidi/);
  await d.exec("set role service_role");
  try {
    await yayinla();
  } finally {
    await d.exec("reset role");
  }
  expect(await durum()).toBe("published");
  expect((await d.query("select approved_by, note from showroom_approvals")).rows).toEqual([{ approved_by: "Ayşe, Müdür", note: "Kanıt: E-posta, 2026-12-30" }]);
  await expect(yayinla()).rejects.toThrow(/taslak değil/);
});
