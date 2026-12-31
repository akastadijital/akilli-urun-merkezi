// Kılavuz paketi aktarımı ve yayını, gerçek bir Postgres motorunda (PGlite): taslak -> onay -> yayın.
// pgvector yok (bkz. migrations.test.ts); yalnızca vektör satırları devre dışı.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aktarimSql, denetle, yayinSql } from "../../src/lib/manual/paket";

const dir = join(process.cwd(), "supabase");
const withoutVector = (sql: string) =>
  sql
    .replace(/create extension if not exists vector;/g, "")
    .replace(/alter extension vector set schema extensions;/g, "")
    .replace(/vector\(\d+\)/g, "text")
    .replace(/^create index .* using hnsw .*;$/gm, "");

const paket = denetle(
  JSON.parse(readFileSync(join(process.cwd(), "musteriler/ornek-makine/pk-200/islenmis/paket.tr.json"), "utf8")),
).paket!;

let db: PGlite;
beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of readdirSync(join(dir, "migrations")).filter((x) => x.endsWith(".sql")).sort()) {
    await db.exec(withoutVector(readFileSync(join(dir, "migrations", f), "utf8")));
  }
  await db.exec(readFileSync(join(dir, "seed.sql"), "utf8"));
  await db.exec(`
    create role anon nologin;
    grant usage on schema public to anon;
    grant all on all tables in schema public to anon;
  `);
});
afterAll(async () => db.close());

const n = async (sql: string) => Number((await db.query<{ n: string }>(sql)).rows[0].n);
const asAnon = async <T>(fn: () => Promise<T>) => {
  await db.exec("set role anon");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
};
const REV = paket.kilavuz.revizyon;
const yeni = `select count(*) n from manual_chunks c join manuals m on m.id = c.manual_id where m.revision = '${REV}'`;

describe("paket aktarımı ve yayını", () => {
  it("taslak olarak girer; tekrar çalıştırmak çoğaltmaz; anonim göremez", async () => {
    await db.exec(aktarimSql(paket));
    await db.exec(aktarimSql(paket));
    expect(await n(yeni)).toBe(6);
    expect(await n(`select count(*) n from error_codes e join manuals m on m.id = e.manual_id where m.revision = '${REV}'`)).toBe(2);
    expect(await n(`select count(*) n from manuals where revision = '${REV}' and status = 'draft'`)).toBe(1);
    // Taslak kılavuz ve parçaları tarayıcıdan görünmez
    expect(await asAnon(() => n(`select count(*) n from manuals where revision = '${REV}'`))).toBe(0);
    expect(await asAnon(() => n("select count(*) n from manual_chunks"))).toBe(0);
    // Mevcut yayınlanmış kılavuz etkilenmedi
    expect(await n("select count(*) n from manuals where status = 'published' and locale = 'tr'")).toBe(1);
  });

  it("onay kaydı olmadan yayın SQL'i üretilemez; üretilince onay + yayın + eskiyi 'superseded' yapar", async () => {
    expect(() => yayinSql({ urunSlug: "pk-200", dil: "tr", revizyon: REV, onaylayan: "" })).toThrow();
    await db.exec(
      yayinSql({ urunSlug: "pk-200", dil: "tr", revizyon: REV, onaylayan: "Ayşe Yılmaz (Teknik Sorumlu)", not: "Kanıt: E-posta, 2026-12-08. Firma klasöründe duruyor" }),
    );
    expect(await n("select count(*) n from approvals where approved_by <> 'Örnek Üretici (seed)'")).toBe(1);
    expect(await n(`select count(*) n from manuals where revision = '${REV}' and status = 'published'`)).toBe(1);
    expect(await n("select count(*) n from manuals where revision = 'Rev. 1.0' and locale = 'tr' and status = 'superseded'")).toBe(1);
    // Dil başına tek yayınlanmış kılavuz; eski revizyon erişilebilir kalır (superseded)
    expect(await n("select count(*) n from manuals where status = 'published' and locale = 'tr'")).toBe(1);
    expect(await asAnon(() => n("select count(*) n from manuals where locale = 'tr'"))).toBe(2);
    // Parçalar hâlâ tarayıcıdan okunamaz (yalnızca sunucu servis rolü)
    expect(await asAnon(() => n("select count(*) n from manual_chunks"))).toBe(0);
  });

  it("yayınlanmış revizyon yeniden aktarılamaz, ikinci kez yayınlanamaz", async () => {
    await expect(db.exec(aktarimSql(paket))).rejects.toThrow(/yayınlanmış|yeni revizyon/i);
    await db.exec("rollback"); // hata işlemi iptal etti (SQL Editor her çalıştırmayı ayrı işlem yapar)
    await expect(
      db.exec(yayinSql({ urunSlug: "pk-200", dil: "tr", revizyon: REV, onaylayan: "TEST" })),
    ).rejects.toThrow(/Taslak kılavuz bulunamadı/);
    await db.exec("rollback");
    expect(await n("select count(*) n from approvals where approved_by <> 'Örnek Üretici (seed)'")).toBe(1);
  });
});
