// Bayi ve potansiyel müşteri (migration 20261225090000_core_bayi_ilgi): gerçek Postgres'te (PGlite) kurallar.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, expect, it } from "vitest";

const dir = join(process.cwd(), "supabase", "migrations");
let d: PGlite;
const tek = async <T,>(sql: string, p: unknown[] = []) => (await d.query<{ v: T }>(sql, p)).rows[0].v;
beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  // Supabase'in varsayılanı: yeni tablo ve fonksiyonlar anon'a açık doğar.
  await d.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await d.exec(readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, ""));
  await d.exec(`insert into companies (slug, name) values ('a', 'A'), ('b', 'B');
    insert into products (company_id, slug, name, model) select id, slug || '-1', 'Ürün', 'M' from companies;
    insert into dealers (company_id, code, name, email) select id, 'berlin', 'Berlin', 'x@y.example' from companies where slug = 'a';`);
});
afterAll(async () => d.close());

it("bayi: kod firma içinde tekil ve değişmez; iletişimsiz bayi olmaz", async () => {
  const ekle = (kod: string, iletisim: string) => d.exec(`insert into dealers (company_id, code, name, ${iletisim.split("=")[0]}) select id, '${kod}', 'X', ${iletisim.split("=")[1]} from companies where slug = 'a'`);
  await expect(ekle("berlin", "email='a@b.example'")).rejects.toThrow(/duplicate|unique/);
  await expect(ekle("Berlin", "email='a@b.example'")).rejects.toThrow(/code/);
  await expect(ekle("x1", "email=null")).rejects.toThrow(/dealers_iletisim/);
  await expect(ekle("x2", "whatsapp='+49'")).rejects.toThrow(/whatsapp/);
  await expect(d.exec("update dealers set code = 'yeni'")).rejects.toThrow(/değişmez/);
  await d.exec("update dealers set name = 'Berlin 2', active = false; update dealers set active = true");
});

it("anon ve oturumlu kullanıcı bayileri, ilgileri, satış adresini göremez; kaydedemez", async () => {
  for (const rol of ["anon", "authenticated"]) {
    await d.exec(`set role ${rol}`);
    for (const t of ["dealers", "leads", "lead_contacts"]) await expect(d.query(`select * from ${t}`), `${rol} ${t}`).rejects.toThrow(/permission denied/);
    await expect(d.query("select ilgi_kaydet(gen_random_uuid(), 'x', null, 'ar', null, 'tr', 5)")).rejects.toThrow(/permission denied/);
    await d.exec("reset role");
  }
});

it("oturum ve ürün başına tek ilgi; AR teklife yükselir, geri düşmez; bayi korunur", async () => {
  const urun = await tek<string>("select id v from products where slug = 'a-1'");
  const bayi = await tek<string>("select id v from dealers");
  const kaydet = (tur: string, b: string | null = null, sinir = 5, oturum = "s1") => tek<number | null>("select ilgi_kaydet($1, $2, $3, $4, 'DE', 'de', $5) v", [urun, oturum, b, tur, sinir]);
  await d.exec("set role service_role");
  const ilk = await kaydet("ar", bayi);
  expect(ilk).not.toBeNull();
  expect(await kaydet("ar")).toBeNull();
  expect(await kaydet("teklif")).toBe(ilk);
  expect(await kaydet("ar")).toBeNull();
  expect(await kaydet("teklif")).toBeNull();
  expect((await d.query("select kind, dealer_id, country from leads")).rows).toEqual([{ kind: "teklif", dealer_id: bayi, country: "DE" }]);
  // Sınır alıcı başına: bayi ve üretici ayrı sayılır; 0 yalnızca kaydeder.
  expect(await kaydet("ar", null, 1, "s2")).not.toBeNull();
  expect(await kaydet("ar", null, 1, "s3")).toBeNull();
  expect(await kaydet("ar", bayi, 2, "s4")).not.toBeNull();
  expect(await kaydet("ar", null, 0, "s5")).toBeNull();
  expect(await tek<string>("select string_agg(session_id, ',' order by session_id) v from leads where notified_at is null")).toBe("s3,s5");
  await d.exec("reset role; delete from products where slug = 'a-1'");
  expect(await tek<number>("select count(*)::int v from leads")).toBe(0);
});
