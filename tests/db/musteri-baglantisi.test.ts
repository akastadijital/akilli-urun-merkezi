// Müşteri sayfası bağlantısı (migration 20261229090000_core_musteri_baglantisi): gerçek Postgres'te (PGlite) kurallar.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, expect, it } from "vitest";

const dir = join(process.cwd(), "supabase", "migrations");
const OZET = (n: number) => n.toString(16).padStart(64, "0");
let d: PGlite;
const bir = async <T>(sql: string, par: unknown[] = []) => (await d.query<{ r: T }>(sql, par)).rows[0]?.r;
const olustur = (firma: string, n: number, gun = 365) => bir("select public.musteri_baglantisi_olustur($1, $2, $3) as r", [firma, OZET(n), gun]);
const oku = (n: number) => bir<string | null>("select public.musteri_baglantisi_oku($1) as r", [OZET(n)]);

beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  await d.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await d.exec(readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, ""));
  await d.exec("insert into companies (slug, name) values ('a', 'A'), ('b', 'B')");
});
afterAll(() => d.close());

it("anon ve authenticated tabloyu okuyamaz, fonksiyonları çağıramaz; service_role çağırır", async () => {
  for (const rol of ["anon", "authenticated"]) {
    await d.exec(`set role ${rol}`);
    try {
      await expect(d.query("select * from public.customer_links")).rejects.toThrow(/permission denied/);
      await expect(oku(1)).rejects.toThrow(/permission denied/);
      await expect(olustur("a", 99)).rejects.toThrow(/permission denied/);
    } finally {
      await d.exec("reset role");
    }
  }
  await d.exec("set role service_role");
  try {
    await olustur("a", 1);
    expect(await oku(1)).toBe("a");
  } finally {
    await d.exec("reset role");
  }
});
it("yeni bağlantı yalnızca aynı firmanın eskisini kapatır; açılış zamanı yazılır", async () => {
  await olustur("b", 2);
  await olustur("a", 3);
  expect(await oku(1)).toBeFalsy();
  expect(await oku(2)).toBe("b");
  expect(await oku(3)).toBe("a");
  expect(await bir("select last_opened_at is not null as r from public.customer_links where token_hash = $1", [OZET(3)])).toBe(true);
});
it("süresi dolan, iptal edilen ve bilinmeyen jeton açmaz", async () => {
  await d.query("update public.customer_links set expires_at = now() - interval '1 second' where token_hash = $1", [OZET(2)]);
  await d.query("update public.customer_links set revoked_at = now() where token_hash = $1", [OZET(3)]);
  for (const n of [2, 3, 77]) expect(await oku(n)).toBeFalsy();
});
it("bozuk özet, sınır dışı süre ve olmayan firma reddedilir", async () => {
  await expect(d.query("select public.musteri_baglantisi_olustur('a', 'x', 30)")).rejects.toThrow("Jeton");
  await expect(olustur("a", 5, 401)).rejects.toThrow("Geçerlilik");
  await expect(olustur("yok", 5)).rejects.toThrow("Firma");
});
