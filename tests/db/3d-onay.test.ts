// 3D onay kilidi (migration 20270109090000_core_3d_onay): gerçek Postgres'te (PGlite) yazma yolları, yayın, eski veri ve yetkiler.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const dir = join(process.cwd(), "supabase", "migrations");
const YENI = "20270109090000_core_3d_onay.sql";
const dosyalar = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const oku = (f: string) => readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, "");
const KANIT = "Kanıt: E-posta, 2026-12-30. Ayşe'nin e-postası, firma klasöründe";
const DEPO = "https://x.supabase.co/storage/v1/object/public/yayin/";
const OLCU = { en: 1.8, boy: 0.7, yukseklik: 1.1 };
const sha = (c: string) => c.repeat(64);
const yol = (c: string) => `a/3d/${c.repeat(12)}-m.glb`;

let d: PGlite;
let no = 0;
let m = "";
let id = "";

async function kur(once?: (x: PGlite) => Promise<unknown>) {
  const x = new PGlite({ extensions: { pgcrypto } });
  await x.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const f of dosyalar) {
    if (f === YENI) await once?.(x);
    await x.exec(oku(f));
  }
  return x;
}
const servis = async <T,>(is: () => Promise<T>) => {
  await d.exec("set role service_role");
  try {
    return await is();
  } finally {
    await d.exec("reset role");
  }
};
const yaz = (sql: string, p: unknown[] = []) => servis(() => d.query(sql, p));
const ozet = async () => (await d.query<{ o: string }>("select public.uc3d_ozeti($1) as o", [id])).rows[0].o;
const taslak = (c: string, parts: unknown = null) =>
  yaz("insert into model_drafts (product_id, glb_path, glb_sha256, size_bytes, parts) values ($1, $2, $3, 100, $4) on conflict (product_id) do update set glb_path = excluded.glb_path, glb_sha256 = excluded.glb_sha256, parts = excluded.parts", [id, yol(c), sha(c), parts === null ? null : JSON.stringify(parts)]);
type Y = { ozet?: string; adres?: string; sha?: string; kim?: string; kanit?: string | null; dogru?: boolean; urunu?: boolean; firma?: string };
const yayinla = async (c: string, o: Y = {}) =>
  yaz("select public.model_yayinla($1, $2, $3, $4, $5, 100, $6, $7, $8, $9, $10)", [o.firma ?? "a", m, o.ozet ?? (await ozet()), o.adres ?? DEPO + yol(c), o.sha ?? sha(c), JSON.stringify(OLCU), o.dogru ?? true, o.kim ?? "Ayşe, Müdür", o.kanit === undefined ? KANIT : o.kanit, o.urunu ?? false]);
const canli = async () =>
  (await d.query<{ url: string | null; status: string; glb: string | null; ad: string | null; sku: string | null; stok: string | null }>(
    "select p.model_3d_url as url, p.status, (select string_agg(glb_url, ',') from assets_3d a where a.product_id = p.id) as glb, (select label from parts where product_id = p.id and tag = 'fan') as ad, (select sku from parts where product_id = p.id and tag = 'fan') as sku, (select stock_status from parts where product_id = p.id and tag = 'fan') as stok from products p where id = $1", [id])).rows[0];
/** Onaylı modeli yayında olan ürün. */
const yayinda = async () => {
  await taslak("a");
  await yayinla("a", { urunu: true });
};

beforeAll(async () => {
  d = await kur();
  await d.exec("insert into companies (slug, name, service_email) values ('a', 'A', 's@a.co'), ('b', 'B', 's@b.co')");
}, 60_000);
afterAll(() => d.close());
beforeEach(async () => {
  m = `m-${++no}`;
  id = (await d.query<{ id: string }>("insert into products (company_id, slug, name, model) select id, $1, 'M', '1' from companies where slug = 'a' returning id", [m])).rows[0].id;
  await d.query("insert into parts (product_id, tag, label, sku) values ($1, 'fan', 'Fan', 'F-1')", [id]);
});

describe("yayındaki üründe onaysız yazma (servis anahtarı ve SQL)", () => {
  it("model adresi, model kaydı ve parça bilgisi reddedilir; sayfa eski hâlinde kalır", async () => {
    await yayinda();
    const once = await canli();
    const yeni = DEPO + yol("b");
    for (const [sql, p] of [
      ["update products set model_3d_url = $2 where id = $1", [id, yeni]],
      ["insert into assets_3d (product_id, glb_url) values ($1, $2)", [id, yeni]],
      ["insert into assets_3d (product_id, glb_url, created_at) values ($1, $2, '2020-01-01')", [id, yeni]],
      ["update assets_3d set glb_url = $2 where product_id = $1", [id, yeni]],
      ["update assets_3d set usdz_url = $2 where product_id = $1", [id, "https://x.co/a.usdz"]],
      ["update parts set label = 'Başka' where product_id = $1", [id]],
      ["update parts set labels = '{\"en\": \"Fan\"}' where product_id = $1", [id]],
      ["update parts set sku = 'X-9' where product_id = $1", [id]],
      ["update parts set tag = 'pompa' where product_id = $1", [id]],
      ["delete from parts where product_id = $1", [id]],
      ["insert into parts (product_id, tag, label) values ($1, 'pompa', 'Pompa')", [id]],
    ] as [string, unknown[]][]) {
      await expect(yaz(sql, p), sql).rejects.toThrow(/onay/i);
      await expect(d.query(sql, p), sql).rejects.toThrow(/onay/i);
    }
    expect(await canli()).toEqual(once);
  });
  it("stok, teslim süresi ve modeli kaldırmak onay istemez; kaldırılan modelin parçası değişip geri açılamaz", async () => {
    await yayinda();
    await yaz("update parts set stock_status = 'stokta', lead_days = 3, stock_date = current_date where product_id = $1", [id]);
    expect((await canli()).stok).toBe("stokta");
    await yaz("update products set model_3d_url = null where id = $1", [id]);
    await yaz("delete from assets_3d where product_id = $1", [id]);
    await yaz("update parts set label = 'Başka' where product_id = $1", [id]);
    await expect(yaz("insert into assets_3d (product_id, glb_url) values ($1, $2)", [id, DEPO + yol("a")])).rejects.toThrow(/Parça adı/);
  });
  it("taslak ürün serbesttir; onaysız modelle yayına geçemez", async () => {
    await yaz("insert into assets_3d (product_id, glb_url) values ($1, $2)", [id, DEPO + yol("c")]);
    await yaz("update products set model_3d_url = $2 where id = $1", [id, DEPO + yol("c")]);
    await yaz("update parts set label = 'Pervane' where product_id = $1", [id]);
    await yaz("insert into showroom_approvals (product_id, approved_by) values ($1, 'Ayşe, Müdür')", [id]);
    await expect(yaz("update products set status = 'published' where id = $1", [id])).rejects.toThrow(/üretici onayı yok/);
  });
});

describe("onaylı yayın", () => {
  it("yeni sürüm: onaya kadar eski sürüm görünür, onayla model ve parçalar birlikte değişir, stok kalır, her sürüm ayrı kayıt", async () => {
    await yayinda();
    await yaz("update parts set stock_status = 'stokta', stock_date = current_date where product_id = $1", [id]);
    await taslak("b", [{ tag: "fan", label: "Soğutma fanı", labels: { en: "Cooling fan" }, sku: "F-2" }, { tag: "pompa", label: "Pompa", labels: {}, sku: null }]);
    expect(await canli()).toMatchObject({ url: DEPO + yol("a"), ad: "Fan" });
    await yayinla("b");
    expect(await canli()).toEqual({ url: DEPO + yol("b"), glb: DEPO + yol("b"), status: "published", ad: "Soğutma fanı", sku: "F-2", stok: "stokta" });
    const o = await d.query<{ glb_sha256: string; parts: unknown[]; dimensions: unknown; note: string }>("select * from model_approvals where product_id = $1 order by seq", [id]);
    expect(o.rows.map((x) => [x.glb_sha256, x.parts.length, x.dimensions, x.note])).toEqual([[sha("a"), 1, OLCU, KANIT], [sha("b"), 2, OLCU, KANIT]]);
    expect((await d.query("select 1 from model_drafts where product_id = $1", [id])).rows).toEqual([]);
    // Eski onaylı sürüme onaysız dönülemez.
    await expect(yaz("update assets_3d set glb_url = $2 where product_id = $1", [id, DEPO + yol("a")])).rejects.toThrow(/onaylanan sürüm değil/);
  });
  it("yalnız parça değişikliği: model aynı kalır", async () => {
    await yayinda();
    await yaz("insert into model_drafts (product_id, parts) values ($1, $2)", [id, JSON.stringify([{ tag: "fan", label: "Pervane", sku: "F-1" }])]);
    await expect(yayinla("b")).rejects.toThrow(/yayındaki modelin adresi değil/);
    await yayinla("a");
    expect(await canli()).toMatchObject({ url: DEPO + yol("a"), ad: "Pervane" });
  });
  it("onay ekranından sonra değişen içerik, başka dosya, kanıtsız ve ölçüsü doğrulanmamış onay reddedilir", async () => {
    await yayinda();
    await taslak("b");
    const eski = await ozet();
    await taslak("b", [{ tag: "fan", label: "Başka" }]);
    await expect(yayinla("b", { ozet: eski })).rejects.toThrow(/sonra değişti/);
    await taslak("c");
    await expect(yayinla("c", { ozet: eski })).rejects.toThrow(/sonra değişti/);
    await expect(yayinla("c", { sha: sha("d") })).rejects.toThrow(/onaylanan taslak değil/);
    await expect(yayinla("c", { adres: DEPO + yol("d") })).rejects.toThrow(/onaylanan taslak değil/);
    await expect(yayinla("c", { dogru: false })).rejects.toThrow(/Ölçü ve yön/);
    for (const kanit of [null, "", "Kanıt: E-posta", "Kanıt: onay bağlantısı, 2026-12-30. yok yok yok yok"]) await expect(yayinla("c", { kanit })).rejects.toThrow(/kanıtı gerekli|null value/);
    await expect(yayinla("c", { kim: " " })).rejects.toThrow(/check constraint/);
    await expect(yayinla("c", { firma: "b" })).rejects.toThrow(/bulunamadı/);
    expect(await canli()).toMatchObject({ url: DEPO + yol("a"), ad: "Fan" });
  });
  it("yalnız 3D yayın: servis iletişimi gerekir, demo yayınlanmaz; ilk onay kaydı da yazılır", async () => {
    await taslak("a");
    await d.exec("update companies set service_email = null where slug = 'a'");
    await expect(yayinla("a", { urunu: true })).rejects.toThrow(/servis iletişimi/);
    await d.exec("update companies set service_email = 's@a.co' where slug = 'a'");
    await d.query("update products set demo_until = current_date + 5 where id = $1", [id]);
    await expect(yayinla("a", { urunu: true })).rejects.toThrow(/satış demosu/);
    await d.query("update products set demo_until = null where id = $1", [id]);
    await yayinla("a", { urunu: true });
    expect((await canli()).status).toBe("published");
    expect((await d.query("select approved_by, note from showroom_approvals where product_id = $1", [id])).rows).toEqual([{ approved_by: "Ayşe, Müdür", note: KANIT }]);
    await expect(yayinla("a", { urunu: true })).rejects.toThrow(/taslak değil/);
  });
  it("taslak üründe onaylanan model, ürün yayına geçince açılır; eski masaüstü çağrısı anlaşılır hatayla durur", async () => {
    await taslak("a");
    await yayinla("a");
    expect(await canli()).toMatchObject({ status: "draft", url: DEPO + yol("a") });
    await yaz("insert into showroom_approvals (product_id, approved_by) values ($1, 'Ayşe, Müdür')", [id]);
    await yaz("update products set status = 'published' where id = $1", [id]);
    await expect(yaz("select public.yalniz_3d_yayinla('a', $1, 'Ayşe, Müdür', $2)", [m, KANIT])).rejects.toThrow(/uygulaması eski/);
  });
});

describe("kayıtlar ve yetki", () => {
  it("onay kayıtları değişmez ve silinmez; değişiklik kaydına düşer", async () => {
    await yayinda();
    for (const t of ["model_approvals", "showroom_approvals"]) {
      await expect(d.query(`update ${t} set approved_by = 'Başkası' where product_id = $1`, [id])).rejects.toThrow(/değiştirilemez/);
      await expect(d.query(`delete from ${t} where product_id = $1`, [id])).rejects.toThrow(/değiştirilemez/);
      await expect(yaz(`delete from ${t} where product_id = $1`, [id])).rejects.toThrow(/permission denied|değiştirilemez/);
    }
    const l = await d.query<{ entity: string }>("select distinct entity from change_log where product_slug = $1", [m]);
    expect(l.rows.map((x) => x.entity)).toEqual(expect.arrayContaining(["model_approvals", "model_drafts", "showroom_approvals"]));
  });
  it("yayındaki ürüne yedek onayı ya da 'onaysız eski' işareti yazılarak kilit açılamaz", async () => {
    await yayinda();
    await expect(yaz("insert into model_unapproved (product_id, assets, parts) values ($1, '[]', '[]')", [id])).rejects.toThrow(/permission denied/);
    await expect(yaz("insert into model_approvals (product_id, glb_url, glb_sha256, parts, dimensions, approved_by, note, approved_at, restored_at) values ($1, 'https://x.co/z.glb', $2, '[]', '{}', 'Ayşe', $3, '2026-01-01', now())", [id, sha("e"), KANIT])).rejects.toThrow(/yedekten 3D onayı/);
  });
  it("taslağa alınan ürüne 'onaysız eski' işareti yazılamaz (servis anahtarı ve SQL)", async () => {
    const ekle = "insert into model_unapproved (product_id, assets, parts) values ($1, '[]', '[]')";
    await expect(yaz(ekle, [id])).rejects.toThrow(/permission denied/);
    await expect(d.query(ekle, [id])).rejects.toThrow(/onaysız işaretlenemez/);
  });
  it("yedek onayı yalnız hiç onayı olmamış ürüne ve kanıtıyla yazılır", async () => {
    const ekle = (not: string) =>
      yaz("insert into model_approvals (product_id, glb_url, glb_sha256, parts, dimensions, approved_by, note, approved_at, restored_at) values ($1, 'https://x.co/z.glb', $2, '[]', '{}', 'Ayşe', $3, '2026-01-01', now())", [id, sha("e"), not]);
    await expect(ekle("")).rejects.toThrow(/kanıtı gerekli/);
    await ekle(KANIT);
    await ekle(KANIT); // yedekte birden çok sürüm olabilir
    await d.query("insert into parts (product_id, tag, label) values ($1, 'x', 'X') on conflict do nothing", [id]);
    await taslak("a");
    await yayinla("a", { urunu: true });
    await yaz("update products set status = 'draft' where id = $1", [id]);
    await expect(ekle(KANIT)).rejects.toThrow(/yedekten 3D onayı/);
  });
  it("onay tabloları TRUNCATE ile boşaltılamaz; onayı olan ürün silinemez", async () => {
    await yayinda();
    for (const t of ["model_approvals", "model_unapproved", "showroom_approvals", "parts", "assets_3d"]) {
      await expect(d.exec(`truncate ${t} cascade`), t).rejects.toThrow(/TRUNCATE/);
    }
    await expect(yaz("truncate showroom_approvals")).rejects.toThrow(/permission denied/);
    await yaz("update products set status = 'archived' where id = $1", [id]);
    await expect(yaz("delete from products where id = $1", [id])).rejects.toThrow(/silme_kilidi/);
  });
  it("kilit ürün satırını kilitleyerek okur (aynı andaki yayına alma beklesin)", async () => {
    const f = await d.query<{ s: string }>("select prosrc as s from pg_proc where proname = 'uc3d_kilidi'");
    expect(f.rows[0].s).toMatch(/for share/);
  });
  it("anon ve authenticated tabloları okuyamaz, işlevleri çağıramaz", async () => {
    for (const rol of ["anon", "authenticated"]) {
      await d.exec(`set role ${rol}`);
      try {
        for (const t of ["model_approvals", "model_drafts", "model_unapproved"]) await expect(d.query(`select * from public.${t}`)).rejects.toThrow(/permission denied/);
        await expect(d.query("select public.uc3d_sorun($1)", [id])).rejects.toThrow(/permission denied/);
        await expect(d.query("select public.model_yayinla('a', $1, '', '', '', 1, '{}', true, 'x', 'y')", [m])).rejects.toThrow(/permission denied/);
      } finally {
        await d.exec("reset role");
      }
    }
  });
});

it("var olan veri: yayındaki model açık kalır ve onaysız işaretlenir, onay uydurulmaz; taslaktaki model taslağa taşınır; sonraki değişiklik onay ister", async () => {
  const x = await kur(async (y) => {
    await y.exec(`insert into companies (slug, name, service_email) values ('a', 'A', 's@a.co');
      insert into products (company_id, slug, name, model, model_3d_url) select id, s, 'M', '1', '${DEPO}a/3d/' || h || '-m.glb' from companies, (values ('yayinda', 'aaaaaaaaaaaa'), ('taslak', 'bbbbbbbbbbbb')) v(s, h);
      insert into assets_3d (product_id, glb_url, size_bytes) select id, model_3d_url, 100 from products;
      insert into parts (product_id, tag, label) select id, 'fan', 'Fan' from products;
      insert into showroom_approvals (product_id, approved_by) select id, 'Ayşe' from products where slug = 'yayinda';
      update products set status = 'published' where slug = 'yayinda';`);
  });
  try {
    const s = await x.query("select p.slug, p.status, p.model_3d_url is not null as url, (select count(*)::int from assets_3d a where a.product_id = p.id) as model, (select count(*)::int from model_unapproved u where u.product_id = p.id) as eski, (select glb_path from model_drafts t where t.product_id = p.id) as taslak, public.uc3d_sorun(p.id) as sorun from products p order by p.slug desc");
    expect(s.rows).toEqual([
      { slug: "yayinda", status: "published", url: true, model: 1, eski: 1, taslak: null, sorun: null },
      { slug: "taslak", status: "draft", url: false, model: 0, eski: 0, taslak: "a/3d/bbbbbbbbbbbb-m.glb", sorun: null },
    ]);
    expect((await x.query("select 1 from model_approvals")).rows).toEqual([]);
    await expect(x.exec("update parts set label = 'X' where product_id = (select id from products where slug = 'yayinda')")).rejects.toThrow(/onay/i);
    await x.exec("update parts set stock_status = 'stokta', stock_date = current_date");
    await x.exec("update products set name = 'Yeni ad' where slug = 'yayinda'");
    // Var olan model olduğu gibi onaylanabilir.
    const o = (await x.query<{ o: string; u: string }>("select public.uc3d_ozeti(id) as o, model_3d_url as u from products where slug = 'yayinda'")).rows[0];
    await x.query("select public.model_yayinla('a', 'yayinda', $1, $2, $3, 100, '{}', true, 'Ayşe, Müdür', $4)", [o.o, o.u, sha("a"), KANIT]);
    expect((await x.query("select count(*)::int as n from model_approvals")).rows).toEqual([{ n: 1 }]);
  } finally {
    await x.close();
  }
}, 60_000);
