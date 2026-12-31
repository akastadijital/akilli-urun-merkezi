// Taş showroom'u kanıt, doğrulama tarihi ve sayım kuralları (migration 20270110090000), Supabase rolleri migration'lardan önce
// kurulmuş gerçek Postgres'te (PGlite): panel atlanıp service_role ile doğrudan yazılsa da kural geçerlidir.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { KANIT_YOLLARI } from "../../src/lib/onay-kaniti";
import { TAZE_GUN } from "../../src/modules/tas/tazelik";

const dir = join(process.cwd(), "supabase", "migrations");
const YENI = "20270110090000_core_tas_kanit_olcum.sql";
const sql = (f: string) => readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, "");
let sablon: PGlite;
let db: PGlite;

const rolle = async <T>(rol: string, f: () => Promise<T>): Promise<T> => {
  await db.exec(`set role ${rol}`);
  try {
    return await f();
  } finally {
    await db.exec("reset role");
  }
};
const yaz = (q: string, p: unknown[] = []) => rolle("service_role", () => db.query(q, p));
const tek = async <T>(q: string) => (await db.query<T>(q)).rows[0];
const FOTO = "photo_url = 'https://x.test/a.webp', photo_small_url = 'https://x.test/b.webp'";

/** Kanıt ekler, numarasını döner. `gun`: bugünden kaç gün önce. */
async function kanit(tur: "full" | "stock" = "full", gun = 0, firma = "tas-a"): Promise<string> {
  const r = await yaz(
    `insert into stone_evidence (company_id, kind, informant, channel, stated_on, place)
     select id, $1, $2, $3, (now() at time zone 'Europe/Istanbul')::date - $4::int, 'Fiyat listesi, satış klasörü' from stone_companies where slug = $5 returning id`,
    tur === "full" ? [tur, "Ali Veli", "E-posta", gun, firma] : [tur, null, null, gun, firma],
  );
  return (r.rows[0] as { id: string }).id;
}
const plaka = (kod: string) =>
  yaz(`insert into stone_slabs (company_id, code, name_tr, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, m2_cents)
    select id, $1, 'Beyaz', 'mermer', 'cilali', 'L-1', 300, 190, 20, 4, 7850 from stone_companies where slug = 'tas-a'`, [kod]);
const yayinla = async (kod: string, k: string) => yaz(`update stone_slabs set status = 'published', ${FOTO}, evidence_id = $2, price_evidence_id = $2, stock_evidence_id = $2 where code = $1`, [kod, k]);

beforeAll(async () => {
  sablon = new PGlite({ extensions: { pgcrypto } });
  await sablon.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql") && x < YENI).sort()) await sablon.exec(sql(f));
  // Eski veri: migration'dan önce yayında olan, kanıtı ve tarihi bilinmeyen plaka.
  await sablon.exec(`insert into stone_companies (slug, name, email, published) values ('tas-a', 'Taş A', 'a@b.example', true), ('tas-b', 'Taş B', 'b@b.example', true);
    insert into stone_slabs (company_id, code, name_tr, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, m2_cents, status, photo_url, photo_small_url)
    select id, 'eski', 'Eski', 'mermer', 'cilali', 'L-0', 300, 190, 20, 4, 5000, 'published', 'https://x.test/a.webp', 'https://x.test/b.webp' from stone_companies where slug = 'tas-a'`);
  await sablon.exec(sql(YENI));
}, 60_000);
beforeEach(async () => {
  await db?.close();
  db = (await sablon.clone()) as PGlite;
}, 60_000);
afterAll(async () => {
  await db.close();
  await sablon.close();
});

describe("kanıt", () => {
  it("kanıtsız yayın, service_role ile doğrudan yazılsa da reddedilir; kanıtla geçer", async () => {
    await plaka("p1");
    await expect(yaz(`update stone_slabs set status = 'published', ${FOTO} where code = 'p1'`)).rejects.toThrow(/yeni kanıtı olmadan/);
    await expect(
      yaz(`insert into stone_slabs (company_id, code, name_tr, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, status, photo_url, photo_small_url)
        select id, 'p2', 'B', 'mermer', 'cilali', 'L', 300, 190, 20, 4, 'published', 'https://x.test/a', 'https://x.test/b' from stone_companies where slug = 'tas-a'`),
    ).rejects.toThrow(/yeni kanıtı olmadan/);
    await yayinla("p1", await kanit());
    expect(await tek("select status from stone_slabs where code = 'p1'")).toEqual({ status: "published" });
  });

  it("yayındaki plakanın her bilgisi ayrı ayrı yeni kanıt ister; kullanılmış kanıt yetmez", async () => {
    await plaka("p1");
    const k = await kanit("full", 3);
    await yayinla("p1", k);
    for (const alan of ["m2_cents = 9000", "m2_cents = null", "name_tr = 'X'", "name_en = 'X'", "name_ar = 'س'", "lot = 'L-9'", "width_cm = 200", "height_cm = 100", "thickness_mm = 30", "kind = 'granit'", "finish = 'honlu'", "photo_url = 'https://x.test/c'", "bookmatch = true"]) {
      await expect(yaz(`update stone_slabs set ${alan} where code = 'p1'`), alan).rejects.toThrow(/kanıtı olmadan/);
      await expect(yaz(`update stone_slabs set ${alan}, evidence_id = $1 where code = 'p1'`, [k]), alan).rejects.toThrow(/kanıtı olmadan/);
    }
    const y = await kanit();
    // Ad değişikliğinin kanıtı fiyatı doğrulamaz; fiyat kendi kanıtını ister.
    await yaz("update stone_slabs set name_en = 'White', evidence_id = $1 where code = 'p1'", [y]);
    await expect(yaz("update stone_slabs set m2_cents = 9000, evidence_id = $1 where code = 'p1'", [await kanit()])).rejects.toThrow(/fiyat ihracatçının/);
    const z = await kanit();
    await yaz("update stone_slabs set m2_cents = 9000, evidence_id = $1, price_evidence_id = $1 where code = 'p1'", [z]);
    expect(await tek("select m2_cents from stone_slabs where code = 'p1'")).toEqual({ m2_cents: 9000 });
  });

  it("yalnız stok: kısa kaynak yeter, ama plaka bilgisi ve fiyat için yetmez", async () => {
    await plaka("p1");
    await yayinla("p1", await kanit("full", 3));
    await expect(yaz("update stone_slabs set stock = 2 where code = 'p1'")).rejects.toThrow(/stok, kaynağı olmadan/);
    const s = await kanit("stock");
    await yaz("update stone_slabs set stock = 2, stock_evidence_id = $1 where code = 'p1'", [s]);
    await expect(yaz("update stone_slabs set lot = 'x', evidence_id = $1 where code = 'p1'", [s])).rejects.toThrow(/kısa kaynak yetmez/);
    await expect(yaz("update stone_slabs set m2_cents = 1, evidence_id = $1, price_evidence_id = $2 where code = 'p1'", [await kanit(), s])).rejects.toThrow(/fiyat ihracatçının/);
  });

  it("aynı liste birçok plakanın kanıtı olur; başka firmanın kanıtı olamaz; eski tarihli liste yeniyi ezmez", async () => {
    await plaka("p1");
    await plaka("p2");
    const k = await kanit("full", 2);
    await yayinla("p1", k);
    await yayinla("p2", k);
    await expect(yaz("update stone_slabs set lot = 'x', evidence_id = $1 where code = 'p1'", [await kanit("full", 0, "tas-b")])).rejects.toThrow(/başka bir firmanın/);
    await expect(yaz("update stone_slabs set lot = 'x', evidence_id = $1 where code = 'p1'", [await kanit("full", 9)])).rejects.toThrow(/eski tarihli/);
    await expect(yaz("update stone_slabs set stock = 1, stock_evidence_id = $1 where code = 'p1'", [await kanit("stock", 9)])).rejects.toThrow(/eski tarihli/);
    await expect(yaz("update stone_slabs set evidence_id = null where code = 'p1'")).rejects.toThrow(/kaldırılamaz/);
  });

  it("kanıt eksiksizdir, değişmez, silinmez; gelecek tarih olmaz", async () => {
    const k = await kanit();
    for (const q of ["update stone_evidence set place = 'başka bir yer'", "delete from stone_evidence", "truncate stone_evidence cascade"]) await expect(db.exec(q), q).rejects.toThrow(/değişmez ve silinmez/);
    for (const q of ["update stone_evidence set place = 'x'", "delete from stone_evidence"]) await expect(yaz(q), q).rejects.toThrow(/permission denied/);
    await expect(kanit("full", -1)).rejects.toThrow(/gelecekte/);
    const eksik = (deger: string) => yaz(`insert into stone_evidence (company_id, kind, informant, channel, stated_on, place) select id, ${deger} from stone_companies where slug = 'tas-a'`);
    await expect(eksik("'full', null, 'E-posta', '2026-01-01', 'Klasörde duruyor'")).rejects.toThrow(/stone_evidence_tam/);
    await expect(eksik("'full', 'Ali Veli', null, '2026-01-01', 'Klasörde duruyor'")).rejects.toThrow(/stone_evidence_tam/);
    await expect(eksik("'full', 'Ali Veli', 'E-posta', '2026-01-01', 'kısa'")).rejects.toThrow(/stone_evidence_tam/);
    await expect(eksik("'stock', null, null, '2026-01-01', ' '")).rejects.toThrow(/place/);
    for (const y of KANIT_YOLLARI) await eksik(`'full', 'Ali Veli', '${y}', '2026-01-01', 'Klasörde duruyor'`);
    expect(await tek(`select count(*)::int as n from stone_evidence where id = '${k}'`)).toEqual({ n: 1 });
  });

  it("değişiklik kaydında kanıtın kendisi okunur", async () => {
    await plaka("p1");
    await yayinla("p1", await kanit());
    const r = (await db.query<{ entity: string; record: string; changes: Record<string, unknown[]> }>("select entity, record, changes from change_log where entity like 'stone_%' order by id desc limit 2")).rows;
    expect(r[1]).toMatchObject({ entity: "stone_evidence", record: "Taş A", changes: { informant: [null, "Ali Veli"] } });
    expect(r[0].changes.evidence_id[1]).toMatch(/^Ali Veli · E-posta · \d{4}-\d\d-\d\d · Fiyat listesi, satış klasörü$/);
  });
});

describe("doğrulama tarihi", () => {
  it("eski yayın yayında kalır, tarihi boştur; sonraki değişiklik kanıt ister, arşivlemek istemez", async () => {
    const oku = () => tek("select status, stock, price_verified_on, stock_verified_on from stone_slabs where code = 'eski'");
    expect(await oku()).toEqual({ status: "published", stock: 4, price_verified_on: null, stock_verified_on: null });
    await expect(yaz("update stone_slabs set stock = 3 where code = 'eski'")).rejects.toThrow(/kaynağı/);
    await yaz("update stone_slabs set status = 'archived' where code = 'eski'");
    await expect(yaz("update stone_slabs set status = 'published' where code = 'eski'")).rejects.toThrow(/kanıtı olmadan/);
  });

  it("tarih kanıtın günüdür; elle yazılan tarih yok sayılır; stok ve fiyat ayrı doğrulanır", async () => {
    const oku = () => tek("select (now() at time zone 'Europe/Istanbul')::date - price_verified_on as fiyat, (now() at time zone 'Europe/Istanbul')::date - stock_verified_on as stok from stone_slabs where code = 'p1'");
    await plaka("p1");
    await yayinla("p1", await kanit("full", 40));
    expect(await oku()).toEqual({ fiyat: 40, stok: 40 });
    await yaz("update stone_slabs set stock_verified_on = current_date, price_verified_on = current_date where code = 'p1'");
    expect(await oku()).toEqual({ fiyat: 40, stok: 40 });
    await yaz("update stone_slabs set stock_evidence_id = $1 where code = 'p1'", [await kanit("stock")]);
    expect(await oku()).toEqual({ fiyat: 40, stok: 0 });
    // Fiyat değişmeden "hâlâ geçerli" bilgisi için kısa kaynak yeter.
    await yaz("update stone_slabs set price_evidence_id = $1 where code = 'p1'", [await kanit("stock", 1)]);
    expect(await oku()).toEqual({ fiyat: 1, stok: 0 });
  });
});

const fiyatli = (kod: string, k: string) => yaz("update stone_slabs set status = 'published', evidence_id = $2, price_evidence_id = $2, stock_evidence_id = $2 where code = $1", [kod, k]);

describe("denetim 2026-12-31, ikinci tur", () => {
  it("tas_guncel: 30 günü geçen ya da tarihi bilinmeyen stok ve fiyatı vermez; taslağı ve kapalı firmayı vermez", async () => {
    for (const [kod, gun] of [["p1", TAZE_GUN], ["p2", TAZE_GUN + 1]] as const) {
      await plaka(kod);
      await yayinla(kod, await kanit("full", gun));
    }
    await plaka("taslak");
    const oku = async (kod: string | null = null) => (await yaz("select code, stock, m2_cents, price_stale from tas_guncel('tas-a', $1) order by code", [kod])).rows;
    expect(await oku()).toEqual([
      { code: "eski", stock: null, m2_cents: null, price_stale: true },
      { code: "p1", stock: 4, m2_cents: 7850, price_stale: false },
      { code: "p2", stock: null, m2_cents: null, price_stale: true },
    ]);
    expect(await oku("p1")).toHaveLength(1);
    await yaz("update stone_companies set published = false where slug = 'tas-a'");
    expect(await oku()).toEqual([]);
  });

  it("yayında ya da arşivde fiyatlı plaka varken para birimi değişmez", async () => {
    await expect(yaz("update stone_companies set currency = 'EUR' where slug = 'tas-a'")).rejects.toThrow(/para birimi/);
    await yaz("update stone_slabs set status = 'archived' where code = 'eski'");
    await expect(yaz("update stone_companies set currency = 'EUR' where slug = 'tas-a'")).rejects.toThrow(/para birimi/);
    await yaz("update stone_companies set email = 'yeni@b.example' where slug = 'tas-a'");
    await yaz("update stone_slabs set m2_cents = null where code = 'eski'");
    await plaka("taslak");
    await yaz("update stone_companies set currency = 'EUR' where slug = 'tas-a'");
  });

  it("aynı kanıt aynı plakada yeniden kullanılamaz: k1, k2, k1 ve başka alana sonradan taşıma", async () => {
    await plaka("p1");
    await yayinla("p1", await kanit());
    const [k1, k2, k3] = [await kanit(), await kanit(), await kanit()];
    const ad = (n: string, k: string) => yaz("update stone_slabs set name_tr = $1, evidence_id = $2 where code = 'p1'", [n, k]);
    await ad("A", k1);
    await expect(yaz("update stone_slabs set stock = 1, stock_evidence_id = $1 where code = 'p1'", [k1])).rejects.toThrow(/yeni bir bildirim değil/);
    await ad("B", k2);
    await expect(ad("C", k1)).rejects.toThrow(/yeni bir bildirim değil/);
    await ad("C", k3);
    await expect(ad("D", k2)).rejects.toThrow(/yeni bir bildirim değil/);
  });

  it("arşivde fiyatı ya da stoku değişen plakanın eski doğrulama tarihi düşer; yayına dönüş tam ve daha yeni kanıt ister", async () => {
    const oku = () => tek("select price_verified_on is not null as fiyat, stock_verified_on is not null as stok from stone_slabs where code = 'p1'");
    await plaka("p1");
    await yayinla("p1", await kanit("full", 5));
    await yaz("update stone_slabs set status = 'archived' where code = 'p1'");
    expect(await oku()).toEqual({ fiyat: true, stok: true });
    await yaz("update stone_slabs set m2_cents = 9900 where code = 'p1'");
    expect(await oku()).toEqual({ fiyat: false, stok: true });
    await yaz("update stone_slabs set stock = 0 where code = 'p1'");
    expect(await oku()).toEqual({ fiyat: false, stok: false });
    // Sonraki ilgisiz kayıt tarihi geri getirmez.
    await yaz("update stone_slabs set name_tr = 'X' where code = 'p1'");
    expect(await oku()).toEqual({ fiyat: false, stok: false });
    const s = await kanit("stock", 1);
    await expect(yaz("update stone_slabs set status = 'published', evidence_id = $1, stock_evidence_id = $1, price_evidence_id = $2 where code = 'p1'", [await kanit(), s])).rejects.toThrow(/fiyat ihracatçının/);
    await expect(fiyatli("p1", await kanit("full", 6))).rejects.toThrow(/eski tarihli/);
    await fiyatli("p1", await kanit("full", 2));
    expect(await oku()).toEqual({ fiyat: true, stok: true });
  });

  it("servis rolü firma ve plaka tablosunu truncate edemez; tetikleyici sahibini de durdurur", async () => {
    for (const t of ["stone_companies", "stone_slabs"]) {
      await expect(yaz(`truncate ${t} cascade`), t).rejects.toThrow(/permission denied/);
      await expect(db.exec(`truncate ${t} cascade`), t).rejects.toThrow(/TRUNCATE ile/);
    }
  });

  const KAYIT = { kind: "full", informant: "Ali Veli", channel: "E-posta", stated_on: "2026-01-05", place: "Fiyat listesi, satış klasörü" };
  const firmaNo = async () => (await tek<{ id: string }>("select id from stone_companies where slug = 'tas-a'")).id;
  const kanitSayisi = async () => (await tek<{ n: number }>("select count(*)::int as n from stone_evidence")).n;
  it("tas_plaka_kaydet: kanıt ve plaka tek işlemdir; plaka yazılamazsa kanıt da kalmaz", async () => {
    const f = await firmaNo();
    const deger = { name_tr: "Kar", name_en: null, name_ar: null, kind: "mermer", finish: "cilali", lot: "K", width_cm: 300, height_cm: 190, thickness_mm: 20, stock: 4, m2_cents: 100, bookmatch: false, photo_url: "https://x.test/a", photo_small_url: "https://x.test/b", status: "published" };
    const cagir = (yeni: boolean, plaka: object, k: object, bag: string[]) => yaz("select tas_plaka_kaydet($1, 'n1', $2, $3, $4, $5)", [f, yeni, JSON.stringify(plaka), JSON.stringify(k), bag]);
    await expect(cagir(true, deger, KAYIT, ["evidence_id"])).rejects.toThrow(/fiyat ihracatçının/);
    expect(await kanitSayisi()).toBe(0);
    await cagir(true, deger, KAYIT, ["evidence_id", "price_evidence_id", "stock_evidence_id"]);
    expect(await kanitSayisi()).toBe(1);
    await expect(cagir(false, { lot: "Z" }, KAYIT, ["stock_evidence_id"])).rejects.toThrow(/yeni kanıtı olmadan/);
    expect(await kanitSayisi()).toBe(1);
    // Verilmeyen alan (fotoğraf) korunur.
    await cagir(false, { ...deger, photo_url: undefined, photo_small_url: undefined, stock: 9 }, KAYIT, ["stock_evidence_id"]);
    expect(await tek("select stock, photo_url from stone_slabs where code = 'n1'")).toEqual({ stock: 9, photo_url: "https://x.test/a" });
    await expect(cagir(false, {}, KAYIT, ["id"])).rejects.toThrow();
    await expect(cagir(false, {}, KAYIT, [])).rejects.toThrow();
  });

  it("tas_dogrula: ekrandaki stok, fiyat ve durum değiştiyse hiçbir şey yazmaz", async () => {
    await plaka("p1");
    await yayinla("p1", await kanit("full", 40));
    const f = await firmaNo();
    const dun = await tek<{ g: string }>("select (current_date - 1)::text as g").then((x) => x!.g);
    const kisa = JSON.stringify({ kind: "stock", stated_on: dun, place: "Ali, telefon" });
    const cagir = (l: object[]) => yaz("select tas_dogrula($1, $2, true, true, $3) as n", [f, kisa, JSON.stringify(l)]);
    const once = await kanitSayisi();
    for (const l of [[{ code: "p1", stock: 3, m2_cents: 7850 }], [{ code: "p1", stock: 4, m2_cents: null }], [{ code: "p1", stock: 4, m2_cents: 7850 }, { code: "yok", stock: 1, m2_cents: null }]])
      await expect(cagir(l), JSON.stringify(l)).rejects.toThrow(/değişti/);
    expect(await kanitSayisi()).toBe(once);
    await cagir([{ code: "p1", stock: 4, m2_cents: 7850 }]);
    expect(await tek("select stock_verified_on::text as s, price_verified_on::text as p from stone_slabs where code = 'p1'")).toEqual({ s: dun, p: dun });
    await yaz("update stone_slabs set status = 'archived' where code = 'p1'");
    await expect(cagir([{ code: "p1", stock: 4, m2_cents: 7850 }])).rejects.toThrow(/değişti/);
  });
});

describe("yetki ve sayım", () => {
  it("anon kanıtı, fiyatı, stoku ve sayımı doğrudan okuyamaz; plakanın kendisini görür; hiçbirine yazamaz", async () => {
    for (const rol of ["anon", "authenticated"])
      await rolle(rol, async () => {
        for (const q of ["select 1 from stone_evidence", "select 1 from stone_events", "select evidence_id from stone_slabs", "select stock from stone_slabs", "select m2_cents from stone_slabs", "select 1 from stone_slabs where m2_cents > 1", "select price_verified_on from stone_slabs", "select * from tas_guncel('tas-a')", "select * from stone_slabs", "select * from tas_olcum_ozeti(gen_random_uuid(), current_date, current_date)", "select tas_kanit_metni(gen_random_uuid())", "insert into stone_events (slab_id, event, locale, session_id) values (gen_random_uuid(), 'open', 'tr', 'oturum-1')"])
          await expect(db.query(q), `${rol}: ${q}`).rejects.toThrow(/permission denied/);
        expect((await db.query("select code, name_tr from stone_slabs")).rows).toEqual([{ code: "eski", name_tr: "Eski" }]);
      });
  });

  it("dönem özeti plaka ve firma toplamını verir; oturum başına saatte 100 olaydan fazlası yazılmaz; bozuk olay reddedilir", async () => {
    await plaka("p1");
    const olay = (kod: string, ad: string, oturum: string, zaman = "now()") =>
      yaz(`insert into stone_events (slab_id, event, locale, session_id, created_at) select id, '${ad}', 'en', '${oturum}', ${zaman} from stone_slabs where code = '${kod}'`);
    await olay("eski", "open", "oturum-1");
    await olay("eski", "open", "oturum-1");
    await olay("p1", "open", "oturum-1");
    await olay("p1", "whatsapp", "oturum-2");
    await olay("p1", "open", "oturum-3", "now() - interval '40 days'");
    const r = await yaz("select o.code, o.event, o.adet::int, o.oturum::int from stone_companies c, tas_olcum_ozeti(c.id, current_date - 30, current_date + 1) o where c.slug = 'tas-a' order by code nulls first, event");
    expect(r.rows).toEqual([
      { code: null, event: "open", adet: 3, oturum: 1 },
      { code: null, event: "whatsapp", adet: 1, oturum: 1 },
      { code: "eski", event: "open", adet: 2, oturum: 1 },
      { code: "p1", event: "open", adet: 1, oturum: 1 },
      { code: "p1", event: "whatsapp", adet: 1, oturum: 1 },
    ]);
    await expect(olay("p1", "teklif", "oturum-1")).rejects.toThrow(/event/);
    await yaz("insert into stone_events (slab_id, event, locale, session_id) select id, 'open', 'tr', 'dolu-oturum' from stone_slabs, generate_series(1, 100) where code = 'p1'");
    await olay("p1", "open", "dolu-oturum");
    expect(await tek("select count(*)::int as n from stone_events where session_id = 'dolu-oturum'")).toEqual({ n: 100 });
    expect((await db.query("select column_name from information_schema.columns where table_name = 'stone_events' order by 1")).rows.map((x) => (x as { column_name: string }).column_name)).toEqual(["created_at", "event", "id", "locale", "session_id", "slab_id"]);
  });

  it("migration ikinci kez çalıştırılabilir", async () => {
    await db.exec(sql(YENI));
  });

  it("plaka yazılırken firma satırı kilitlenir (aynı anda para birimi değişmesin)", async () => {
    expect(await tek<{ s: string }>("select prosrc as s from pg_proc where proname = 'tas_plaka_kaniti'")).toMatchObject({ s: expect.stringMatching(/stone_companies c where c.id = new.company_id for share/) });
  });
});
