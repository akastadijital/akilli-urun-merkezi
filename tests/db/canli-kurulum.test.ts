// CANLI ilk kurulum SQL'i (npm run canli -- kurulum-sql) boş, Supabase rolleri kurulmuş bir veritabanında çalışır:
// bütün migration'lar uygulanır, schema_migrations kayıtları dosya adlarıyla yazılır, güvenlik denetimi temizdir.
// Boş olmayan veritabanında hiçbir şey değiştirmeden durur; bir migration hata verirse yarım kurulum kalmaz.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterEach, describe, expect, it } from "vitest";
import { kurulumSql, migrationKimligi } from "@/lib/canli/kurulum-sql";

const dir = join(process.cwd(), "supabase");
const dosyalar = readdirSync(join(dir, "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .map((ad) => ({ ad, icerik: readFileSync(join(dir, "migrations", ad), "utf8") }));
const denetim = readFileSync(join(dir, "denetim.sql"), "utf8");
const semaDenetimi = denetim.slice(0, denetim.indexOf("-- @supabase"));

// PGlite'ta pgvector yok (diğer DB testleriyle aynı dönüşüm).
const withoutVector = (sql: string) =>
  sql
    .replace(/create extension if not exists vector;/g, "")
    .replace(/vector\(\d+\)/g, "text")
    .replace(/^create index .* using hnsw .*;$/gm, "");

const SUPABASE_ROLLERI = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

let db: PGlite | undefined;
afterEach(async () => {
  await db?.close();
  db = undefined;
});
const yeniDb = async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(SUPABASE_ROLLERI);
  return db;
};
const kayitlar = async (d: PGlite) =>
  (await d.query<{ version: string; name: string }>("select version, name from supabase_migrations.schema_migrations order by version")).rows;
const tabloVar = async (d: PGlite, t: string) => (await d.query<{ v: string | null }>(`select to_regclass('public.${t}')::text as v`)).rows[0].v !== null;

describe("migrationKimligi", () => {
  it("sürüm ve ad dosya adından gelir (TEST'teki kayıt biçimi)", () => {
    expect(migrationKimligi("0001_init.sql")).toEqual({ surum: "0001", isim: "init" });
    expect(migrationKimligi("20261217090000_core_hiz_siniri.sql")).toEqual({ surum: "20261217090000", isim: "core_hiz_siniri" });
    expect(() => migrationKimligi("yeni migration.sql")).toThrow(/biçimde değil/);
  });
});

describe("kurulumSql", () => {
  it("işlem komutu içeren ya da sürümü yinelenen migration reddedilir", () => {
    expect(() => kurulumSql([{ ad: "1_a.sql", icerik: "begin;\nselect 1;" }])).toThrow(/işlem komutunu/);
    expect(() => kurulumSql([{ ad: "1_a.sql", icerik: "" }, { ad: "1_b.sql", icerik: "" }])).toThrow(/Aynı sürüm/);
  });

  it("seed içermez; dosya sırasıyla, tek begin/commit", () => {
    const sql = kurulumSql(dosyalar);
    expect(sql).not.toContain("insert into public.companies");
    expect(sql.match(/^begin;$/gm)).toHaveLength(1);
    expect(sql.match(/^commit;$/gm)).toHaveLength(1);
    expect(sql.indexOf("0001_init.sql")).toBeLessThan(sql.indexOf("20261217090000_core_hiz_siniri.sql"));
  });

  it("boş veritabanında: bütün migration'lar uygulanır, kayıtlar yazılır, güvenlik denetimi temiz", async () => {
    const d = await yeniDb();
    await d.exec(withoutVector(kurulumSql(dosyalar)));
    const k = await kayitlar(d);
    expect(k).toHaveLength(dosyalar.length);
    expect(k).toContainEqual({ version: "0001", name: "init" });
    expect(k).toContainEqual({ version: "20261217090000", name: "core_hiz_siniri" });
    expect(await tabloVar(d, "products")).toBe(true);
    expect((await d.query("select count(*)::int as n from public.products")).rows[0]).toEqual({ n: 0 });
    expect((await d.query(semaDenetimi)).rows).toEqual([]);
  }, 60_000);

  it("ikinci kez çalıştırılınca hiçbir şey değiştirmeden durur", async () => {
    const d = await yeniDb();
    const sql = withoutVector(kurulumSql(dosyalar));
    await d.exec(sql);
    await expect(d.exec(sql)).rejects.toThrow(/migration kaydı var/);
    await d.exec("rollback").catch(() => undefined);
    expect(await kayitlar(d)).toHaveLength(dosyalar.length);
  }, 60_000);

  it("bir migration hata verirse yarım kurulum kalmaz", async () => {
    const d = await yeniDb();
    const bozuk = [...dosyalar, { ad: "99999999999999_core_bozuk.sql", icerik: "select * from olmayan_tablo;" }];
    await expect(d.exec(withoutVector(kurulumSql(bozuk)))).rejects.toThrow();
    await d.exec("rollback").catch(() => undefined);
    expect(await tabloVar(d, "products")).toBe(false);
    expect((await d.query<{ v: string | null }>("select to_regclass('supabase_migrations.schema_migrations')::text as v")).rows[0].v).toBeNull();
  }, 60_000);
});
