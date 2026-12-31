import { createHash } from "node:crypto";
// Migration + seed + RLS testi: gerçek bir Postgres motorunda (PGlite) çalışır.
// SINIR: pgvector PGlite'ta yok. Yalnızca vektör satırları (uzantı, vector(1024) kolonu, hnsw indeksi)
// devre dışı bırakılır; geri kalan her şey (tablolar, kısıtlar, RLS, görünüm, seed) birebir çalışır.
// Vektör kısmı gerçek Supabase projesinde doğrulanır (docs/durum.md).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TRACK_EVENT_NAMES } from "../../src/lib/contracts";
import { aktarimSql, yayinSql, type Paket } from "../../src/lib/manual/paket";
import { ornekModel } from "../../src/modules/viewer3d/katalog";

const dir = join(process.cwd(), "supabase");
const migrationFiles = readdirSync(join(dir, "migrations")).filter((f) => f.endsWith(".sql")).sort();

function withoutVector(sql: string): string {
  return sql
    .replace(/create extension if not exists vector;/g, "")
    .replace(/vector\(\d+\)/g, "text")
    .replace(/^create index .* using hnsw .*;$/gm, "");
}

let db: PGlite;

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  for (const f of migrationFiles) await db.exec(withoutVector(readFileSync(join(dir, "migrations", f), "utf8")));
  await db.exec(readFileSync(join(dir, "seed.sql"), "utf8"));
  // Supabase'in anon rolünü taklit et: tablolara yetki ver, korumayı RLS'ye bırak.
  await db.exec(`
    create role anon nologin;
    grant usage on schema public to anon;
    grant all on all tables in schema public to anon; -- Supabase varsayılanı: yetki geniş, koruma RLS'de
    grant usage on all sequences in schema public to anon;
  `);
});
afterAll(async () => db.close());

const asAnon = async <T>(fn: () => Promise<T>): Promise<T> => {
  await db.exec("set role anon");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
};
const count = async (sql: string) => Number((await db.query<{ n: string }>(sql)).rows[0].n);

describe("migration'lar", () => {
  it("sırasıyla hatasız uygulanır, seed tekrar çalıştırılabilir", async () => {
    await db.exec(readFileSync(join(dir, "seed.sql"), "utf8"));
    expect(await count("select count(*) n from products where slug = 'pk-200'")).toBe(1);
    expect(await count("select count(*) n from manuals")).toBe(3);
  });

  it("kalıcı QR adresi: products.slug benzersiz", async () => {
    await expect(
      db.exec(`insert into products (company_id, slug, name, model)
        select company_id, 'pk-200', 'x', 'x' from products limit 1`),
    ).rejects.toThrow();
  });

  it("parça etiketi bağı: her manual_chunks.part_tag aynı ürünün parts.tag'ı ile eşleşir", async () => {
    const orphans = await count(`
      select count(*) n from manual_chunks c
      join manuals m on m.id = c.manual_id
      where c.part_tag is not null
        and not exists (select 1 from parts p where p.product_id = m.product_id and p.tag = c.part_tag)`);
    expect(orphans).toBe(0);
    expect(await count("select count(*) n from manual_chunks where part_tag = 'basinc_sensoru' and is_risk")).toBe(3); // tr, en, de
  });

  it("örnek 3D verisi: pk-200 parçaları örnek katalogla aynı, tek GLB, seed tekrarında çoğalmaz", async () => {
    await db.exec(readFileSync(join(dir, "seed.sql"), "utf8"));
    const katalog = ornekModel("pk-200", "tr");
    expect(katalog).not.toBeNull();
    const parts = await db.query<{ tag: string; label: string }>(
      `select tag, label from parts p join products pr on pr.id = p.product_id where pr.slug = 'pk-200' order by tag`,
    );
    expect(parts.rows).toEqual(
      [...katalog!.parts].sort((a, b) => a.tag.localeCompare(b.tag)).map(({ tag, label }) => ({ tag, label })),
    );
    const assets = await db.query<{ glb_url: string; model_3d_url: string }>(
      `select a.glb_url, pr.model_3d_url from assets_3d a join products pr on pr.id = a.product_id where pr.slug = 'pk-200'`,
    );
    expect(assets.rows).toEqual([{ glb_url: katalog!.glbUrl, model_3d_url: katalog!.glbUrl }]);
    const onay = await db.query<{ glb_sha256: string; size_bytes: number }>("select glb_sha256, size_bytes from model_approvals o join products p on p.id = o.product_id where p.slug = 'pk-200'");
    const glb = readFileSync(join(process.cwd(), "public", katalog!.glbUrl));
    expect(onay.rows).toEqual([{ glb_sha256: createHash("sha256").update(glb).digest("hex"), size_bytes: glb.length }]);
    // Anonim okuyucu yayınlanmış ürünün 3D varlığını ve parçalarını görür (Viewer3D bunu okur).
    const anon = await asAnon(() => count("select count(*) n from assets_3d"));
    expect(anon).toBe(1);
  });

  it("TrackEventName tipi analytics_events kısıtıyla birebir aynı", async () => {
    // Kısıt veritabanından okunur: başka tablonun (stone_events) event kısıtı karışmasın.
    const r = await db.query<{ k: string }>("select pg_get_constraintdef(oid) as k from pg_constraint where conrelid = 'analytics_events'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''open''%'");
    expect(r.rows).toHaveLength(1);
    const dbNames = [...r.rows[0].k.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]).sort();
    expect(dbNames).toEqual([...TRACK_EVENT_NAMES].sort());
  });
});

describe("RLS (anon = tarayıcıdaki ziyaretçi)", () => {
  it("yayınlanmış ürünü ve kılavuzu okur", async () => {
    await asAnon(async () => {
      expect(await count("select count(*) n from products where slug = 'pk-200'")).toBe(1);
      expect(await count("select count(*) n from manuals")).toBe(3);
    });
  });

  it("taslak ürünü göremez", async () => {
    await db.exec(`insert into products (company_id, slug, name, model, status)
      select id, 'taslak-urun', 'Taslak', 'T-1', 'draft' from companies limit 1`);
    await asAnon(async () => {
      expect(await count("select count(*) n from products where slug = 'taslak-urun'")).toBe(0);
    });
  });

  it("manual_chunks, error_codes, approvals, chat_logs doğrudan okunamaz", async () => {
    await asAnon(async () => {
      for (const t of ["manual_chunks", "error_codes", "approvals", "chat_logs"]) {
        expect(await count(`select count(*) n from ${t}`)).toBe(0);
      }
    });
  });

  it("v_chat_ozet anon için boş döner (security_invoker), yönetici görür", async () => {
    await db.exec(`insert into chat_logs (session_id, grounded, topic) values ('s-12345678', true, 'basinc')`);
    expect(await count("select count(*) n from v_chat_ozet")).toBe(1);
    await asAnon(async () => {
      expect(await count("select count(*) n from v_chat_ozet")).toBe(0);
    });
  });

  it("chat_logs.missing_warning varsayılanı false; görünümde okunur, anon yine göremez (kılavuzda eksik uyarı)", async () => {
    await db.exec(`insert into chat_logs (session_id, grounded, risk, topic, missing_warning) values ('s-87654321', true, true, 'nozul', true)`);
    expect(await count("select count(*) n from v_chat_ozet where missing_warning")).toBe(1);
    expect(await count("select count(*) n from chat_logs where not missing_warning")).toBeGreaterThan(0);
    await asAnon(async () => {
      expect(await count("select count(*) n from v_chat_ozet where missing_warning")).toBe(0);
    });
  });

  it("chat_logs LLM jeton sütunları: negatif reddedilir, günlük özet toplar, anon çağıramaz (maliyet ölçümü)", async () => {
    await db.exec(
      `insert into chat_logs (session_id, grounded, topic, llm_model, llm_calls, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens)
       values ('s-jeton-01', true, 'nozul', 'claude:claude-haiku-5-5', 2, 1500, 300, 0, 0),
              ('s-jeton-02', false, null, 'claude:claude-haiku-5-5', 1, 800, 120, 20000, 0)`,
    );
    await expect(db.exec(`insert into chat_logs (session_id, grounded, input_tokens) values ('s-jeton-03', true, -1)`)).rejects.toThrow();
    const r = (
      await db.query<{ cevap: number; cagri: number; giris: number; cikis: number; onbellek_okuma: number }>(
        "select cevap::int, cagri::int, giris::int, cikis::int, onbellek_okuma::int from llm_kullanim_gunluk(30) where llm_model = 'claude:claude-haiku-5-5'",
      )
    ).rows;
    expect(r).toEqual([{ cevap: 2, cagri: 3, giris: 2300, cikis: 420, onbellek_okuma: 20000 }]);
    // LLM'siz satırlar (llm_calls boş) özete girmez; v_chat_ozet sözleşmesi değişmez (jeton sütunu görünümde yok).
    expect(await count("select count(*) n from llm_kullanim_gunluk(30) where llm_model is null")).toBe(0);
    await asAnon(async () => {
      await expect(db.query("select * from llm_kullanim_gunluk(30)")).rejects.toThrow(/permission denied/);
    });
  });

  it("v_chat_ozet metin ve kişisel veri alanı içermez", async () => {
    const cols = (
      await db.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_name = 'v_chat_ozet'",
      )
    ).rows
      .map((r) => r.column_name)
      .sort();
    expect(cols).toEqual(["created_at", "grounded", "handoff", "locale", "missing_warning", "product_id", "risk", "topic"]);
  });

  it("anonim rol analytics_events'e yazamaz ve okuyamaz (yazma yalnızca sunucudan, servis rolüyle)", async () => {
    await asAnon(async () => {
      await expect(
        db.exec(`insert into analytics_events (product_id, session_id, event, locale)
          select id, 's-12345678', 'open', 'de' from products where slug = 'pk-200'`),
      ).rejects.toThrow();
      expect(await count("select count(*) n from analytics_events")).toBe(0); // okuma politikası yok
    });
  });

  it("sunucu yazımında kısıtlar geçerli: ürünsüz, bilinmeyen olay, kısa oturum reddedilir", async () => {
    await expect(db.exec("insert into analytics_events (session_id, event) values ('s-12345678', 'open')")).rejects.toThrow();
    await expect(
      db.exec(`insert into analytics_events (product_id, session_id, event)
        select id, 's-12345678', 'login' from products where slug = 'pk-200'`),
    ).rejects.toThrow();
    await expect(
      db.exec(`insert into analytics_events (product_id, session_id, event)
        select id, 'kisa', 'open' from products where slug = 'pk-200'`),
    ).rejects.toThrow();
  });

  it("oturum başına saatte en fazla 100 olay; fazlası hata vermeden düşer, başka oturum etkilenmez", async () => {
    const yaz = (oturum: string, n: number, zaman: string) =>
      db.exec(`insert into analytics_events (product_id, session_id, event, created_at)
        select p.id, '${oturum}', 'view_3d', '${zaman}'::timestamptz + (g * interval '1 second')
        from products p, generate_series(1, ${n}) g where p.slug = 'pk-200'`);
    const say = (oturum: string) => count(`select count(*) n from analytics_events where session_id = '${oturum}'`);
    // Tek tek ekleme: tetikleyici her satırda önceki satırları görür.
    for (let i = 0; i < 105; i++) await yaz("s-spam0001", 1, `2031-01-01T00:00:${String(i % 60).padStart(2, "0")}Z`);
    expect(await say("s-spam0001")).toBe(100);
    await yaz("s-normal01", 1, "2031-01-01T00:30:00Z");
    expect(await say("s-normal01")).toBe(1);
    // Bir saat sonra pencere boşalır.
    await yaz("s-spam0001", 1, "2031-01-01T02:00:00Z");
    expect(await say("s-spam0001")).toBe(101);
    await db.exec("delete from analytics_events where created_at >= '2031-01-01' and created_at < '2031-01-02'");
  });

  it("rls_auto_enable() varsa anon çağıramaz (Supabase'in eklediği SECURITY DEFINER fonksiyon)", async () => {
    // Test motorunda fonksiyon yok; migration'ın korumalı bloğunun hatasız çalıştığı beforeAll'da görüldü.
    expect((await db.query("select to_regprocedure('public.rls_auto_enable()') as f")).rows[0]).toEqual({ f: null });
  });

  it("anonim kullanıcı kılavuz/ürün verisini yazamaz", async () => {
    await asAnon(async () => {
      await db.exec(`update products set name = 'hacked'`); // RLS: güncelleme politikası yok → 0 satır etkilenir
      await expect(
        db.exec(`insert into manuals (product_id, locale, revision, pdf_url)
          select id, 'tr', 'Rev. 9', '#' from products limit 1`),
      ).rejects.toThrow();
    });
    expect(await count("select count(*) n from products where name = 'hacked'")).toBe(0);
  });
});

describe("onay kilidi (üretici onayı olmadan yayın yok)", () => {
  // Testlerin bıraktığı onaylı kılavuzlar kilit yüzünden silinemez: temizlik tetikleyicileri kapatarak (yalnızca test).
  afterAll(async () => {
    await db.exec(`set session_replication_role = replica;
      delete from manuals where revision like 'Rev. kilit-%' or revision like 'Rev. icerik-%';
      reset session_replication_role;`);
  });

  const yeniKilavuz = async (durum: string, rev: string) =>
    db.exec(`insert into manuals (product_id, locale, revision, pdf_url, status)
      select id, 'd-${rev.replace(/\W+/g, "").toLowerCase()}', '${rev}', '#', '${durum}' from products where slug = 'pk-200'`); // dil başına tek yayınlı kılavuz kuralı: her test kendi dilini kullanır

  it("doğrudan 'published' olarak eklenemez", async () => {
    await expect(yeniKilavuz("published", "Rev. kilit-1")).rejects.toThrow(/onay_kilidi/);
  });

  it("taslak onaysız yayına çevrilemez; onayla çevrilir", async () => {
    await yeniKilavuz("draft", "Rev. kilit-2");
    const publish = "update manuals set status = 'published' where revision = 'Rev. kilit-2'";
    await expect(db.exec(publish)).rejects.toThrow(/onay_kilidi/);
    await db.exec(`insert into approvals (manual_id, approved_by) select id, 'TEST — üretici onayı değildir' from manuals where revision = 'Rev. kilit-2'`);
    await db.exec(publish);
    expect(await count("select count(*) n from manuals where revision = 'Rev. kilit-2' and status = 'published'")).toBe(1);
  });

  it("yayındaki kılavuzun onay kaydı değiştirilemez ve silinemez", async () => {
    await expect(db.exec("update approvals set approved_by = 'Başkası'")).rejects.toThrow(/onay_kilidi/);
    await expect(db.exec("delete from approvals")).rejects.toThrow(/onay_kilidi/);
  });

  it("onaysız taslak 'superseded' yapılamaz (anon okumaya açılmasın); onaylıysa yapılır", async () => {
    await yeniKilavuz("draft", "Rev. kilit-3");
    const eski = "update manuals set status = 'superseded' where revision = 'Rev. kilit-3'";
    await expect(db.exec(eski)).rejects.toThrow(/onay_kilidi/);
    await db.exec(`insert into approvals (manual_id, approved_by) select id, 'TEST — üretici onayı değildir' from manuals where revision = 'Rev. kilit-3'`);
    await db.exec(eski);
    expect(await count("select count(*) n from manuals where revision = 'Rev. kilit-3' and status = 'superseded'")).toBe(1);
  });

  it("içerik kilidi: onaylanmış (published/superseded) kılavuzun parçaları, hata kodları ve alanları değişemez; taslak serbest", async () => {
    await yeniKilavuz("draft", "Rev. icerik-1");
    const id = "(select id from manuals where revision = 'Rev. icerik-1')";
    await db.exec(`insert into manual_chunks (manual_id, section_title, page_start, page_end, is_risk, content) values (${id}, 'T', 1, 1, false, 'x')`);
    await db.exec(`insert into error_codes (manual_id, code, meaning, page) values (${id}, 'E-1', 'm', 1)`);
    await db.exec(`update manual_chunks set content = 'y' where manual_id = ${id}`); // taslakta serbest
    await db.exec(`insert into approvals (manual_id, approved_by) select id, 'TEST — üretici onayı değildir' from manuals where revision = 'Rev. icerik-1'`);
    await db.exec("update manuals set status = 'published' where revision = 'Rev. icerik-1'");
    for (const sql of [
      `update manual_chunks set content = 'hacked' where manual_id = ${id}`,
      `delete from manual_chunks where manual_id = ${id}`,
      `insert into manual_chunks (manual_id, section_title, page_start, page_end, is_risk, content) values (${id}, 'Z', 9, 9, false, 'z')`,
      `update error_codes set meaning = 'hacked' where manual_id = ${id}`,
      `delete from error_codes where manual_id = ${id}`,
      "update manuals set pdf_url = 'https://kotu.test/x.pdf' where revision = 'Rev. icerik-1'",
      "update manuals set revision = 'Rev. baska' where revision = 'Rev. icerik-1'",
    ]) {
      await expect(db.exec(sql), sql).rejects.toThrow(/icerik_kilidi/);
    }
    // yayından eskiye geçiş (durum değişimi) serbest; eskiyince de içerik kilitli kalır
    await db.exec("update manuals set status = 'superseded' where revision = 'Rev. icerik-1'");
    await expect(db.exec(`update manual_chunks set content = 'hacked' where manual_id = ${id}`)).rejects.toThrow(/icerik_kilidi/);
    // yayınlanmış/eskimiş kılavuz silinemez (eski revizyonlar erişilebilir kalır; onay kaydı da korunur)
    await expect(db.exec("delete from manuals where revision = 'Rev. icerik-1'")).rejects.toThrow(/silme_kilidi/);
    expect(await count("select count(*) n from manual_chunks where section_title = 'T'")).toBe(1);
  });

  it("anon kilit fonksiyonunu çağıramaz", async () => {
    await asAnon(async () => {
      await expect(db.exec("select public.manuals_onay_kilidi()")).rejects.toThrow();
    });
  });
});

describe("ölçüm hunisi (B): huni_ozet, olay_gunluk", () => {
  // Diğer testlerin olaylarından ayrı kalsın diye ileri bir tarih aralığı kullanılır.
  const ARALIK = "'2030-01-01T00:00:00Z', '2030-01-08T00:00:00Z'";

  beforeAll(async () => {
    const olay = (oturum: string, event: string, zaman: string) =>
      `insert into analytics_events (product_id, session_id, event, locale, created_at)
        select id, '${oturum}', '${event}', 'tr', '${zaman}' from products where slug = 'pk-200';`;
    await db.exec(
      [
        // s-a: açılış → 3D → teklif (aynı olay iki kez: oturum bir kez sayılır)
        olay("s-aaaaaaaa", "open", "2030-01-02T09:00:00Z"),
        olay("s-aaaaaaaa", "view_3d", "2030-01-02T09:01:00Z"),
        olay("s-aaaaaaaa", "view_3d", "2030-01-02T09:02:00Z"),
        olay("s-aaaaaaaa", "quote_click", "2030-01-02T09:03:00Z"),
        // s-b: açılış → PDF
        olay("s-bbbbbbbb", "open", "2030-01-03T10:00:00Z"),
        olay("s-bbbbbbbb", "pdf_download", "2030-01-03T10:01:00Z"),
        // s-c: açılış → 3D (teklif yok)
        olay("s-cccccccc", "open", "2030-01-03T11:00:00Z"),
        olay("s-cccccccc", "view_3d", "2030-01-03T11:01:00Z"),
        // s-d: demo sayfası: açılış YOK, 3D + teklif var → huniye girmez, olay sayısına girer
        olay("s-dddddddd", "view_3d", "2030-01-04T12:00:00Z"),
        olay("s-dddddddd", "quote_click", "2030-01-04T12:01:00Z"),
        // aralık dışı
        olay("s-eeeeeeee", "open", "2030-02-01T12:00:00Z"),
      ].join("\n"),
    );
  });

  it("oturum bazında sayar; huni açılıştan başlar ve aralık dışını almaz", async () => {
    const r = (await db.query<Record<string, string>>(`select * from huni_ozet(${ARALIK})`)).rows;
    expect(r).toHaveLength(1);
    const n = Object.fromEntries(Object.entries(r[0]).filter(([k]) => k !== "product_id").map(([k, v]) => [k, Number(v)]));
    expect(n).toEqual({
      acilis: 3,
      pdf_indirme: 1,
      soru: 0,
      aktarim: 0,
      goruntu_3d: 3,
      ar: 0,
      teklif: 2,
      acilis_3d: 2,
      acilis_3d_teklif: 1,
    });
  });

  it("olay_gunluk İstanbul gününe göre olay başına oturum sayar", async () => {
    const r = (
      await db.query<{ gun: string; event: string; oturum: string }>(
        `select gun::text, event, oturum from olay_gunluk(${ARALIK}) where event = 'view_3d' order by gun`,
      )
    ).rows.map((x) => [x.gun, Number(x.oturum)]);
    expect(r).toEqual([
      ["2030-01-02", 1],
      ["2030-01-03", 1],
      ["2030-01-04", 1],
    ]);
  });

  it("anon (tarayıcı) özet fonksiyonlarını çağıramaz; çıktıda oturum kimliği yok", async () => {
    await asAnon(async () => {
      await expect(db.query(`select * from huni_ozet(${ARALIK})`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from olay_gunluk(${ARALIK})`)).rejects.toThrow(/permission denied/);
    });
    const cols = (
      await db.query<{ name: string }>(
        `select unnest(proargnames) as name from pg_proc where proname in ('huni_ozet', 'olay_gunluk')`,
      )
    ).rows.map((x) => x.name);
    expect(cols).not.toContain("session_id");
    expect(cols).not.toContain("country");
  });
});

describe("aylık rapor (B): rapor_ozet", () => {
  // Diğer testlerden ayrı, ileri bir ay.
  const DONEM = "'2032-03-01T00:00:00Z', '2032-04-01T00:00:00Z'";

  beforeAll(async () => {
    const olay = (oturum: string, event: string, zaman: string, ulke: string | null, dil: string) =>
      `insert into analytics_events (product_id, session_id, event, locale, country, created_at)
        select id, '${oturum}', '${event}', '${dil}', ${ulke ? `'${ulke}'` : "null"}, '${zaman}' from products where slug = 'pk-200';`;
    const sohbet = (topic: string | null, grounded: boolean, handoff: boolean, risk: boolean, dil: string, zaman: string) =>
      `insert into chat_logs (product_id, session_id, locale, topic, grounded, risk, handoff, created_at)
        select id, 's-sohbet01', '${dil}', ${topic ? `'${topic}'` : "null"}, ${grounded}, ${risk}, ${handoff}, '${zaman}'
        from products where slug = 'pk-200';`;
    await db.exec(
      [
        olay("s-rapor001", "open", "2032-03-02T09:00:00Z", "DE", "de"),
        olay("s-rapor001", "chat_question", "2032-03-02T09:01:00Z", "DE", "de"),
        olay("s-rapor001", "view_3d", "2032-03-02T09:02:00Z", "DE", "de"),
        olay("s-rapor001", "quote_click", "2032-03-02T09:03:00Z", "DE", "de"),
        olay("s-rapor002", "open", "2032-03-05T09:00:00Z", "DE", "de"),
        olay("s-rapor002", "open", "2032-03-05T09:05:00Z", "DE", "de"),
        olay("s-rapor003", "open", "2032-03-06T09:00:00Z", "TR", "tr"),
        olay("s-rapor003", "pdf_download", "2032-03-06T09:01:00Z", "TR", "tr"),
        olay("s-rapor004", "open", "2032-03-07T09:00:00Z", null, "en"),
        // dönem dışı
        olay("s-rapor005", "open", "2032-04-01T00:00:00Z", "FR", "en"),
        sohbet("Basınç sensörü bakımı", true, false, true, "de", "2032-03-02T09:01:00Z"),
        sohbet("Basınç sensörü bakımı", true, false, true, "de", "2032-03-03T09:01:00Z"),
        sohbet("Bant sıkışması (E-12)", true, false, false, "tr", "2032-03-04T09:01:00Z"),
        sohbet(null, false, true, false, "en", "2032-03-05T09:01:00Z"),
        sohbet("dönem dışı", true, false, false, "tr", "2032-02-28T23:59:59Z"),
      ].join("\n"),
    );
  });

  it("firmanın dönem sayıları: oturum bazlı huni, ülke/dil, sohbet, konular, kılavuzlar", async () => {
    const r = (await db.query<{ r: Record<string, unknown> }>(`select rapor_ozet('ornek-makine', ${DONEM}) r`)).rows[0].r;
    expect(r.firma).toEqual({ slug: "ornek-makine", ad: "Örnek Makine A.Ş." });
    expect(r.urunler).toEqual([
      expect.objectContaining({ slug: "pk-200", acilis: 4, pdf: 1, soru_oturum: 1, goruntu_3d: 1, teklif: 1, ar: 0 }),
    ]);
    expect(r.ulkeler).toEqual([
      { ulke: "DE", oturum: 2 },
      { ulke: "??", oturum: 1 },
      { ulke: "TR", oturum: 1 },
    ]);
    expect(r.diller).toEqual([
      { dil: "de", oturum: 2 },
      { dil: "en", oturum: 1 },
      { dil: "tr", oturum: 1 },
    ]);
    expect(r.sohbet).toEqual({ soru: 4, kaynakli: 3, aktarim: 1, riskli: 2, yabanci_dil: 3 });
    expect(r.konular).toEqual([
      { konu: "Basınç sensörü bakımı", soru: 2 },
      { konu: "Bant sıkışması (E-12)", soru: 1 },
    ]);
    expect(r.aktarim_konulari).toEqual([]);
    // Uyum: her dilde en az bir yayındaki kılavuz; eski revizyonlar da listelenir (erişilebilir kalır).
    const kilavuzlar = r.kilavuzlar as { dil: string; durum: string }[];
    expect([...new Set(kilavuzlar.map((k) => k.dil))].sort()).toEqual(["de", "en", "tr"]);
    expect(kilavuzlar.every((k) => ["published", "superseded"].includes(k.durum))).toBe(true);
  });

  it("konular yalnızca kaynaklı sorulardan, '(part N)' tek konu; arşivlenen ürün o dönemin raporunda kalır", async () => {
    const MAYIS = "'2032-05-01T00:00:00Z', '2032-06-01T00:00:00Z'";
    await db.exec(`
      insert into products (company_id, slug, name, model, status)
        select id, 'rapor-arsiv', 'Eski Model', 'EM-1', 'archived' from companies where slug = 'ornek-makine';
      insert into analytics_events (product_id, session_id, event, locale, created_at)
        select id, 's-arsiv001', 'open', 'tr', '2032-05-03T09:00:00Z' from products where slug = 'rapor-arsiv';
      insert into chat_logs (product_id, session_id, locale, topic, grounded, risk, handoff, created_at)
        select id, 's-sohbet02', 'tr', t.topic, t.grounded, false, not t.grounded, '2032-05-04T09:00:00Z'
        from products, (values ('Yağ değişimi', true), ('Yağ değişimi (part 2)', true), ('kod: e-99', false),
          ('kod: e-99', false), ('kod: e-99', false)) t(topic, grounded)
        where slug = 'pk-200';
    `);
    const r = (await db.query<{ r: Record<string, unknown> }>(`select rapor_ozet('ornek-makine', ${MAYIS}) r`)).rows[0].r;
    expect(r.konular).toEqual([{ konu: "Yağ değişimi", soru: 2 }]);
    expect(r.aktarim_konulari).toEqual([{ konu: "kod: e-99", soru: 3 }]);
    expect((r.urunler as { slug: string; acilis: number }[]).find((u) => u.slug === "rapor-arsiv")).toMatchObject({ acilis: 1 });
    // Olayı olmayan dönemde arşivlenmiş ürün listelenmez.
    const r2 = (await db.query<{ r: Record<string, unknown> }>(`select rapor_ozet('ornek-makine', ${DONEM}) r`)).rows[0].r;
    expect((r2.urunler as { slug: string }[]).map((u) => u.slug)).not.toContain("rapor-arsiv");
  });

  it("bilinmeyen firma null; anon çağıramaz", async () => {
    expect((await db.query<{ r: unknown }>(`select rapor_ozet('yok-firma', ${DONEM}) r`)).rows[0].r).toBeNull();
    await asAnon(async () => {
      await expect(db.query(`select rapor_ozet('ornek-makine', ${DONEM})`)).rejects.toThrow(/permission denied/);
    });
  });
});

describe("saha analitiği: section_view ve rapor_bolumleri", () => {
  const DONEM = "'2033-03-01T00:00:00Z', '2033-04-01T00:00:00Z'";
  const kimlik: Record<string, string> = {};
  const olay = (oturum: string, dil: string | null, no: number | null, zaman = "2033-03-05T09:00:00Z", event = "section_view") =>
    db.exec(`insert into analytics_events (product_id, session_id, event, locale, created_at, manual_id, section_no)
      select id, '${oturum}', '${event}', 'tr', '${zaman}', ${dil ? `'${kimlik[dil]}'` : "null"}, ${no} from products where slug = 'bolum-1'`);
  const oku = async (firma = "bolum-firma") => (await db.query<{ r: unknown }>(`select rapor_bolumleri('${firma}', ${DONEM}) r`)).rows[0].r;

  beforeAll(async () => {
    // Eklenme sırası bilerek sayfa sırasından farklı: numara kılavuz sırasıyla (sayfa, ord) sayılır.
    await db.exec(`
      insert into companies (slug, name) values ('bolum-firma', 'Bölüm Firması');
      insert into products (company_id, slug, name, model) select id, 'bolum-1', 'Pres', 'P-1' from companies where slug = 'bolum-firma';
      insert into manuals (product_id, locale, revision, pdf_url, status) select id, 'en', 'A', '#', 'draft' from products where slug = 'bolum-1';
      insert into manuals (product_id, locale, revision, pdf_url, status, source_locale, source_revision) select id, 'fr', 'A-fr1', '#', 'draft', 'en', 'A' from products where slug = 'bolum-1';
      insert into manual_chunks (manual_id, section_title, page_start, page_end, content)
        select m.id, t.baslik, t.sayfa, t.sayfa, 'x' from manuals m join products p on p.id = m.product_id
          join (values ('en', 1, 'Storage', 9), ('en', 2, 'Safety', 3), ('en', 3, 'Cleaning (part 2)', 7),
                       ('fr', 1, 'Stockage', 9), ('fr', 2, 'Sécurité', 3), ('fr', 3, 'Nettoyage', 7)) t(dil, n, baslik, sayfa) on t.dil = m.locale
        where p.slug = 'bolum-1' order by t.dil, t.n;
    `);
    for (const r of (await db.query<{ id: string; locale: string }>(`select m.id, m.locale from manuals m join products p on p.id = m.product_id where p.slug = 'bolum-1'`)).rows) kimlik[r.locale] = r.id;
  });

  it("bölüm olayı kılavuz ve sıra ister; öbür olaylar taşıyamaz", async () => {
    await expect(olay("s-bolum000", null, 1)).rejects.toThrow(/analytics_events_bolum/);
    await expect(olay("s-bolum000", "en", null)).rejects.toThrow(/analytics_events_bolum/);
    await expect(olay("s-bolum000", "en", -1)).rejects.toThrow(/analytics_events_bolum/);
    await expect(olay("s-bolum000", "en", 1, undefined, "open")).rejects.toThrow(/analytics_events_bolum/);
  });

  it("oturum sayar; başlık ve sayfa kılavuzdan; çeviride açılan bölüm kaynağın bölümüne yazılır; olmayan numara ve dönem dışı sayılmaz", async () => {
    await olay("s-bolum001", "en", 2);
    await olay("s-bolum001", "en", 2, "2033-03-06T09:00:00Z");
    await olay("s-bolum002", "fr", 2);
    await olay("s-bolum002", "fr", 1);
    await olay("s-bolum003", "en", 0);
    await olay("s-bolum004", "en", 4999);
    await olay("s-bolum005", "en", 1, "2033-04-01T00:00:00Z");
    const ortak = { urun: "bolum-1", model: "P-1", dil: "en" };
    expect(await oku()).toEqual({
      okuyan: 3,
      bolumler: [
        { ...ortak, bolum: "Cleaning", sayfa: 7, oturum: 2 },
        { ...ortak, bolum: null, sayfa: null, oturum: 1 },
        { ...ortak, bolum: "Safety", sayfa: 3, oturum: 1 },
      ],
    });
  });

  it("satış demosu girmez; veri yoksa boş; anon çağıramaz", async () => {
    await db.exec("update products set demo_until = '2033-12-31' where slug = 'bolum-1'");
    expect(await oku()).toEqual({ okuyan: 0, bolumler: [] });
    expect(await oku("yok-firma")).toEqual({ okuyan: 0, bolumler: [] });
    await asAnon(async () => {
      await expect(db.query(`select rapor_bolumleri('bolum-firma', ${DONEM})`)).rejects.toThrow(/permission denied/);
    });
  });
});

describe("masaüstü paneli (B): uygulanan_migrationlar", () => {
  const panelSql = () => readFileSync(join(dir, "migrations", "20261209090000_ext_panel.sql"), "utf8");

  beforeAll(async () => {
    // Supabase rolleri: migration'daki yetki bloğu bu roller varken yeniden çalıştırılır.
    await db.exec(`
      create role authenticated nologin;
      create role service_role nologin;
      grant usage on schema public to authenticated, service_role;
    `);
    await db.exec(panelSql());
  });

  it("anon ve authenticated çalıştıramaz, service_role çalıştırır; tablo yoksa boş küme", async () => {
    for (const rol of ["anon", "authenticated"]) {
      await db.exec(`set role ${rol}`);
      try {
        await expect(db.query("select * from public.uygulanan_migrationlar()")).rejects.toThrow(/permission denied/);
      } finally {
        await db.exec("reset role");
      }
    }
    await db.exec("set role service_role");
    try {
      expect((await db.query("select * from public.uygulanan_migrationlar()")).rows).toEqual([]);
    } finally {
      await db.exec("reset role");
    }
  });

  it("supabase_migrations.schema_migrations varsa adları döner", async () => {
    await db.exec(`
      create schema supabase_migrations;
      create table supabase_migrations.schema_migrations (version text primary key, name text);
      insert into supabase_migrations.schema_migrations values ('1', 'init'), ('2', 'ext_huni');
    `);
    await db.exec("set role service_role");
    try {
      const r = await db.query<{ uygulanan_migrationlar: string }>(
        "select * from public.uygulanan_migrationlar() order by 1",
      );
      expect(r.rows.map((x) => x.uygulanan_migrationlar)).toEqual(["ext_huni", "init"]);
    } finally {
      await db.exec("reset role");
      await db.exec("drop schema supabase_migrations cascade");
    }
  });
});

describe("çekirdek kılavuz fonksiyonları (A): kilavuz_aktar, kilavuz_yayinla", () => {
  const paketYolu = join(process.cwd(), "musteriler", "ornek-makine", "pk-200", "islenmis", "paket.tr.json");
  const ornekPaket = (): Paket => {
    const p = JSON.parse(readFileSync(paketYolu, "utf8")) as Paket;
    p.firma.slug = "esdeger-firma";
    p.firma.ad = "Eşdeğer Firma";
    p.urun.slug = "esdeger-urun";
    return p;
  };

  async function yeniDb(): Promise<PGlite> {
    const x = new PGlite({ extensions: { pgcrypto } });
    await x.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create role service_role nologin bypassrls;
    `);
    for (const f of migrationFiles) await x.exec(withoutVector(readFileSync(join(dir, "migrations", f), "utf8")));
    await x.exec(`
      grant usage on schema public to anon, authenticated, service_role;
      grant all on all tables in schema public to anon, authenticated, service_role;
    `);
    return x;
  }
  const asRole = async <T>(x: PGlite, rol: string, fn: () => Promise<T>): Promise<T> => {
    await x.exec(`set role ${rol}`);
    try {
      return await fn();
    } finally {
      await x.exec("reset role");
    }
  };
  type AktarSonuc = { urun_id: string; kilavuz_id: string; parca: number; hata_kodu: number };
  const aktar = (x: PGlite, p: Paket, ek: object = {}) =>
    x.query<{ r: AktarSonuc }>("select public.kilavuz_aktar($1::jsonb, $2::jsonb) as r", [
      JSON.stringify(p),
      JSON.stringify(ek),
    ]);
  const yayinla = (x: PGlite, p: Paket, onaylayan: string, not?: string | null) =>
    x.query<{ r: { kilavuz_id: string; eskiyen: number } }>("select public.kilavuz_yayinla($1, $2, $3, $4, $5) as r", [
      p.urun.slug,
      p.kilavuz.dil,
      p.kilavuz.revizyon,
      onaylayan,
      not ?? null,
    ]);
  const durum = async (x: PGlite) => {
    const q = async (sql: string) => (await x.query(sql)).rows;
    return {
      companies: await q("select slug, name, logo_url from companies order by slug"),
      products: await q("select slug, name, model, serial_range, status, image_url, demo_until::text as demo_until from products order by slug"),
      manuals: await q(
        "select p.slug, m.locale, m.revision, m.published_at::text as published_at, m.pdf_url, m.status from manuals m join products p on p.id = m.product_id order by 1,2,3",
      ),
      chunks: await q(
        "select section_title, page_start, page_end, part_tag, is_risk, content from manual_chunks order by page_start, section_title, content",
      ),
      codes: await q("select code, meaning, cause, solution_steps, page from error_codes order by code"),
      approvals: await q("select approved_by, note from approvals order by approved_by"),
    };
  };
  const sayi = async (x: PGlite, sql: string, par: unknown[] = []) =>
    Number((await x.query<{ n: string }>(sql, par)).rows[0].n);

  let d: PGlite;
  beforeAll(async () => {
    d = await yeniDb();
  });
  afterAll(async () => d.close());

  it("kilavuz_aktar aktarimSql ile aynı satırları yazar (eşdeğerlik)", async () => {
    const p = ornekPaket();
    const sql = await yeniDb();
    const fn = await yeniDb();
    try {
      await sql.exec(aktarimSql(p));
      const r = await aktar(fn, p);
      expect(r.rows[0].r.parca).toBe(p.parcalar.length);
      expect(r.rows[0].r.hata_kodu).toBe(p.hataKodlari.length);
      const a = await durum(sql);
      expect(await durum(fn)).toEqual(a);
      expect(a.chunks.length).toBe(p.parcalar.length);
    } finally {
      await sql.close();
      await fn.close();
    }
  });

  it("aynı paketi iki kez aktarmak çoğaltmaz", async () => {
    const p = ornekPaket();
    p.urun.slug = "tekrar-urun";
    p.firma.slug = "tekrar-firma";
    await aktar(d, p);
    const r = (await aktar(d, p)).rows[0].r;
    expect(r.parca).toBe(p.parcalar.length);
    expect(await sayi(d, "select count(*) n from manual_chunks where manual_id = $1", [r.kilavuz_id])).toBe(p.parcalar.length);
    expect(await sayi(d, "select count(*) n from error_codes where manual_id = $1", [r.kilavuz_id])).toBe(p.hataKodlari.length);
    expect(await sayi(d, "select count(*) n from products where slug = 'tekrar-urun'")).toBe(1);
  });

  it("ek: yalnızca logo_url, image_url, pdf_url değişir; var olan firma/ürün de güncellenir", async () => {
    const p = ornekPaket();
    p.urun.slug = "ek-urun";
    p.firma.slug = "ek-firma";
    await aktar(d, p);
    const once = await d.query(
      "select c.name, p.name pname, p.model from companies c join products p on p.company_id = c.id where p.slug = 'ek-urun'",
    );
    await aktar(d, p, { logo_url: "L", image_url: "I", pdf_url: "P" });
    const sonra = await d.query<{ name: string; pname: string; model: string; logo_url: string; image_url: string; pdf_url: string }>(
      `select c.name, p.name pname, p.model, c.logo_url, p.image_url, m.pdf_url
         from companies c join products p on p.company_id = c.id join manuals m on m.product_id = p.id where p.slug = 'ek-urun'`,
    );
    expect(sonra.rows[0]).toMatchObject({ logo_url: "L", image_url: "I", pdf_url: "P" });
    expect({ name: sonra.rows[0].name, pname: sonra.rows[0].pname, model: sonra.rows[0].model }).toEqual(once.rows[0]);
  });

  it("ek: service_whatsapp ve service_email yalnızca verilince güncellenir", async () => {
    const p = ornekPaket();
    p.urun.slug = "kanal-urun";
    p.firma.slug = "kanal-firma";
    await aktar(d, p, { service_whatsapp: "905321234567", service_email: "servis@firma.com" });
    const kanal = async () =>
      (
        await d.query<{ service_whatsapp: string | null; service_email: string | null }>(
          "select service_whatsapp, service_email from companies where slug = 'kanal-firma'",
        )
      ).rows[0];
    expect(await kanal()).toEqual({ service_whatsapp: "905321234567", service_email: "servis@firma.com" });
    await aktar(d, p, { logo_url: "L" });
    expect(await kanal()).toEqual({ service_whatsapp: "905321234567", service_email: "servis@firma.com" });
    await aktar(d, p, { service_email: "yeni@firma.com" });
    expect(await kanal()).toEqual({ service_whatsapp: "905321234567", service_email: "yeni@firma.com" });
  });

  it("zorunlu alan eksikse Paket eksik hatası", async () => {
    const p = ornekPaket();
    p.urun.slug = "eksik-urun";
    p.firma.slug = "";
    await expect(aktar(d, p)).rejects.toThrow(/Paket eksik: firma\.slug/);
  });

  it("bütünlük sertleştirmesi: kilit, silme, truncate, tek yayın, adres, doğrulama, eskitme", async () => {
    const p = ornekPaket();
    p.urun.slug = "sert-urun";
    p.firma.slug = "sert-firma";
    await aktar(d, p);

    // başka firmaya ait ürün adresine yazılamaz
    const q = JSON.parse(JSON.stringify(p)) as Paket;
    q.firma.slug = "baska-firma";
    await expect(aktar(d, q)).rejects.toThrow(/başka bir firmaya ait/);
    // giriş doğrulamaları
    const bad = JSON.parse(JSON.stringify(p)) as Paket;
    (bad.kilavuz as { dil: string }).dil = "pt";
    await expect(aktar(d, bad)).rejects.toThrow(/kilavuz\.dil/);
    const bad2 = JSON.parse(JSON.stringify(p)) as Paket;
    bad2.kilavuz.yayinTarihi = "2026-02-31";
    await expect(aktar(d, bad2)).rejects.toThrow(/yayinTarihi/);
    const bad3 = JSON.parse(JSON.stringify(p)) as Paket;
    bad3.kilavuz.pdfUrl = "http://x.test/a.pdf";
    await expect(aktar(d, bad3)).rejects.toThrow(/pdfUrl/);

    // ürün yayın kilidi: yayında kılavuz yokken ürün yayınlanamaz
    await expect(d.exec("update products set status = 'published' where slug = 'sert-urun'")).rejects.toThrow(/kilidi/);

    await yayinla(d, p, "TEST — üretici onayı değildir");
    // yayından taslağa dönüş yok; slug / firma değişmez
    await expect(d.exec("update manuals set status = 'draft' where status = 'published' and product_id = (select id from products where slug='sert-urun')")).rejects.toThrow();
    await expect(d.exec("update products set slug = 'x-yeni' where slug = 'sert-urun'")).rejects.toThrow();
    await expect(d.exec("update companies set slug = 'x-firma' where slug = 'sert-firma'")).rejects.toThrow();
    // silme ve truncate engelli
    await expect(d.exec("delete from products where slug = 'sert-urun'")).rejects.toThrow(/silme_kilidi/);
    await expect(d.exec("truncate manual_chunks")).rejects.toThrow(/truncate/i);
    // dilde ikinci yayın yok (tek yayın indeksi)
    await expect(
      d.exec(`insert into manuals (product_id, locale, revision, pdf_url, status)
        select id, '${p.kilavuz.dil}', 'Rev. çift', '#', 'published' from products where slug = 'sert-urun'`),
    ).rejects.toThrow();

    // kilavuz_eskit: onay + superseded tek işlemde; boş onaylayan reddedilir
    const e = JSON.parse(JSON.stringify(p)) as Paket;
    e.kilavuz.revizyon = "Rev. eski-1";
    await aktar(d, e);
    await expect(d.query("select public.kilavuz_eskit($1,$2,$3,'',null)", [e.urun.slug, e.kilavuz.dil, e.kilavuz.revizyon])).rejects.toThrow(/onaylayan/);
    await d.query("select public.kilavuz_eskit($1,$2,$3,'TEST — üretici onayı değildir',null)", [e.urun.slug, e.kilavuz.dil, e.kilavuz.revizyon]);
    expect(
      await sayi(d, "select count(*) as n from manuals where revision = 'Rev. eski-1' and status = 'superseded'"),
    ).toBe(1);
    // eskimiş kılavuz yeniden yayına dönemez
    await expect(d.exec("update manuals set status = 'published' where revision = 'Rev. eski-1'")).rejects.toThrow();
    await asRole(d, "anon", async () => {
      await expect(d.query("select public.kilavuz_eskit('a','tr','b','c',null)")).rejects.toThrow();
    });
  });

  it("yayınlanmış revizyon yeniden aktarılamaz", async () => {
    const p = ornekPaket();
    p.urun.slug = "yayin-urun";
    p.firma.slug = "yayin-firma";
    await aktar(d, p);
    await yayinla(d, p, "TEST — üretici onayı değildir");
    await expect(aktar(d, p)).rejects.toThrow(/yayınlanmış/);
  });

  it("kilavuz_yayinla yayinSql ile eşdeğer: onay, yayın, önceki revizyon superseded", async () => {
    const p1 = ornekPaket();
    const p2 = ornekPaket();
    p2.kilavuz.revizyon = "Rev. 2.0";
    const KANIT = "Kanıt: E-posta, 2026-12-08. Firma klasöründe duruyor";
    const yg = (p: Paket, not?: string) => ({
      urunSlug: p.urun.slug,
      dil: p.kilavuz.dil,
      revizyon: p.kilavuz.revizyon,
      onaylayan: "A. Teknik",
      not,
    });
    const sql = await yeniDb();
    const fn = await yeniDb();
    try {
      await sql.exec(aktarimSql(p1));
      await sql.exec(yayinSql(yg(p1, KANIT)));
      await sql.exec(aktarimSql(p2));
      await sql.exec(yayinSql(yg(p2, KANIT)));

      await aktar(fn, p1);
      expect((await yayinla(fn, p1, "A. Teknik", KANIT)).rows[0].r.eskiyen).toBe(0);
      await aktar(fn, p2);
      expect((await yayinla(fn, p2, "A. Teknik", KANIT)).rows[0].r.eskiyen).toBe(1);

      const a = await durum(sql);
      expect(await durum(fn)).toEqual(a);
      expect(a.manuals.map((m) => (m as { status: string }).status).sort()).toEqual(["published", "superseded"]);
      expect((a.products[0] as { status: string }).status).toBe("published");
      expect(a.approvals.length).toBe(2);
    } finally {
      await sql.close();
      await fn.close();
    }
  });

  it("onaylayan boş ya da taslak yoksa hata", async () => {
    const p = ornekPaket();
    p.urun.slug = "hata-urun";
    p.firma.slug = "hata-firma";
    await expect(yayinla(d, p, "X")).rejects.toThrow(/Taslak kılavuz bulunamadı/);
    await aktar(d, p);
    await expect(yayinla(d, p, "   ")).rejects.toThrow(/onaylayan gerekli/);
    expect(
      await sayi(
        d,
        "select count(*) n from approvals a join manuals m on m.id = a.manual_id join products p on p.id = m.product_id where p.slug = 'hata-urun'",
      ),
    ).toBe(0);
  });

  it("anon ve authenticated çalıştıramaz, service_role çalıştırır", async () => {
    const p = ornekPaket();
    p.urun.slug = "rol-urun";
    p.firma.slug = "rol-firma";
    for (const rol of ["anon", "authenticated"]) {
      await asRole(d, rol, async () => {
        await expect(aktar(d, p)).rejects.toThrow(/permission denied/);
        await expect(yayinla(d, p, "X")).rejects.toThrow(/permission denied/);
      });
    }
    await asRole(d, "service_role", async () => {
      await aktar(d, p);
      await yayinla(d, p, "TEST — üretici onayı değildir");
    });
  });

  it("satış demosu: products.demo_until var; demo ürün taslak kalır, onaysız yayınlanamaz (onay kilidi değişmedi)", async () => {
    const p = ornekPaket();
    p.urun.slug = "demo-urun";
    p.firma.slug = "demo-firma";
    await asRole(d, "service_role", async () => {
      await aktar(d, p);
      await d.exec("update products set demo_until = current_date + 30 where slug = 'demo-urun'");
    });
    const r = await d.query<{ status: string; demo_until: string | null }>(
      "select status, demo_until::text from products where slug = 'demo-urun'",
    );
    expect(r.rows[0].status).toBe("draft");
    expect(r.rows[0].demo_until).not.toBeNull();
    await expect(
      d.exec("update manuals set status = 'published' where product_id = (select id from products where slug = 'demo-urun')"),
    ).rejects.toThrow();
  });

  it("gerçek aktarım demo işaretini siler (aktarimSql ve kilavuz_aktar aynı): onaysız gerçek taslak /demo'dan okunamaz", async () => {
    const p = ornekPaket();
    p.urun.slug = "demodan-musteriye";
    p.firma.slug = "demodan-firma";
    const sql = await yeniDb();
    const fn = await yeniDb();
    try {
      for (const x of [sql, fn]) {
        await x.exec(aktarimSql(p));
        await x.exec("update products set demo_until = current_date + 30 where slug = 'demodan-musteriye'");
      }
      p.kilavuz.revizyon = "gercek-r1";
      await sql.exec(aktarimSql(p));
      await aktar(fn, p);
      for (const x of [sql, fn]) {
        const r = await x.query<{ demo_until: string | null }>("select demo_until::text from products where slug = 'demodan-musteriye'");
        expect(r.rows[0].demo_until).toBeNull();
      }
      expect(await durum(fn)).toEqual(await durum(sql));
    } finally {
      await sql.close();
      await fn.close();
    }
  });
});

describe("firma kur sihirbazı (B): kurulum_taslagi ve Storage kovaları", () => {
  const rolleri = `
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
  `;
  const migrationlar = async (x: PGlite) => {
    for (const f of migrationFiles) await x.exec(withoutVector(readFileSync(join(dir, "migrations", f), "utf8")));
  };
  const izinler = `
    grant usage on schema public to anon, authenticated, service_role;
    grant all on all tables in schema public to anon, authenticated, service_role;
  `;
  const rolde = async <T>(x: PGlite, rol: string, fn: () => Promise<T>): Promise<T> => {
    await x.exec(`set role ${rol}`);
    try {
      return await fn();
    } finally {
      await x.exec("reset role");
    }
  };

  it("tablo var, RLS açık, anon/authenticated okuyamaz-yazamaz, service_role yazar; firma_slug benzersiz", async () => {
    const x = new PGlite({ extensions: { pgcrypto } });
    try {
      await x.exec(rolleri);
      await migrationlar(x);
      await x.exec(izinler); // Supabase'in geniş varsayılan yetkisi geri gelse bile RLS (politikasız) korur
      const rls = await x.query<{ relrowsecurity: boolean }>(
        "select relrowsecurity from pg_class where oid = 'public.kurulum_taslagi'::regclass",
      );
      expect(rls.rows[0].relrowsecurity).toBe(true);
      const ekle = (slug: string) =>
        x.exec(`insert into kurulum_taslagi (firma_slug, adim, veri) values ('${slug}', 1, '{}'::jsonb)`);
      await rolde(x, "service_role", async () => {
        await ekle("firma-1");
        await expect(ekle("firma-1")).rejects.toThrow(/duplicate key|unique/);
        await expect(
          x.exec("insert into kurulum_taslagi (firma_slug, adim, veri) values ('x', 9, '{}'::jsonb)"),
        ).rejects.toThrow(/check/);
      });
      for (const rol of ["anon", "authenticated"]) {
        await rolde(x, rol, async () => {
          expect((await x.query("select * from kurulum_taslagi")).rows).toHaveLength(0);
          await expect(ekle("firma-2")).rejects.toThrow(/row-level security/);
        });
      }
    } finally {
      await x.close();
    }
  });

  it("migration'dan sonra anon/authenticated'ın tabloda yetkisi yok (izinler geri verilmeden)", async () => {
    const x = new PGlite({ extensions: { pgcrypto } });
    try {
      await x.exec(rolleri);
      await migrationlar(x);
      await x.exec("grant usage on schema public to anon, authenticated");
      for (const rol of ["anon", "authenticated"])
        await rolde(x, rol, async () => {
          await expect(x.query("select * from kurulum_taslagi")).rejects.toThrow(/permission denied/);
        });
    } finally {
      await x.close();
    }
  });

  it("storage şeması yoksa hata vermez; varsa kaynak (özel) ve yayin (açık) kovaları açılır, tekrar çalışınca çoğalmaz", async () => {
    const x = new PGlite({ extensions: { pgcrypto } });
    try {
      await x.exec(`
        create schema storage;
        create table storage.buckets (id text primary key, name text, public boolean);
        create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
      `);
      await migrationlar(x);
      await x.exec(
        withoutVector(readFileSync(join(dir, "migrations", "20261210091000_ext_kurulum.sql"), "utf8")),
      );
      const r = await x.query<{ id: string; public: boolean }>("select id, public from storage.buckets order by id");
      expect(r.rows).toEqual([
        { id: "kaynak", public: false },
        { id: "yayin", public: true },
      ]);
    } finally {
      await x.close();
    }
  });

  it("gerçek Supabase sütunları (file_size_limit, allowed_mime_types) varsa sınır ve tipler yazılır", async () => {
    const x = new PGlite({ extensions: { pgcrypto } });
    try {
      await x.exec(`
        create schema storage;
        create table storage.buckets (id text primary key, name text, public boolean,
          file_size_limit bigint, allowed_mime_types text[]);
      `);
      await migrationlar(x);
      const r = await x.query<{ id: string; file_size_limit: string; allowed_mime_types: string[] }>(
        "select id, file_size_limit::text, allowed_mime_types from storage.buckets order by id",
      );
      expect(r.rows).toHaveLength(2);
      for (const k of r.rows) {
        expect(k.file_size_limit).toBe("52428800");
        expect(k.allowed_mime_types).toContain("application/pdf");
        expect(k.allowed_mime_types).toContain("image/svg+xml");
      }
    } finally {
      await x.close();
    }
  });
});

describe("hedef pazar dilleri (A): products.target_locales", () => {
  it("varsayılan boş; geçerli kodlar yazılır; biçim dışı reddedilir; adres kilidi etkilenmez", async () => {
    expect((await db.query<{ t: string[] }>("select target_locales t from products where slug = 'pk-200'")).rows[0].t).toEqual([]);
    await db.exec("update products set target_locales = array['tr','de','fr'] where slug = 'pk-200'");
    expect((await db.query<{ t: string[] }>("select target_locales t from products where slug = 'pk-200'")).rows[0].t).toEqual(["tr", "de", "fr"]);
    for (const bozuk of ["array['TR']", "array['tur']", "array['t']", "array['tr,de']", "array['']", "array['tr', null]", "array[null]::text[]"]) {
      await expect(db.exec(`update products set target_locales = ${bozuk} where slug = 'pk-200'`), bozuk).rejects.toThrow();
    }
    await expect(db.exec("update products set target_locales = null where slug = 'pk-200'")).rejects.toThrow();
    await db.exec("update products set target_locales = '{}' where slug = 'pk-200'");
  });
});

describe("GS1 GTIN (A): products.gtin", () => {
  it("varsayılan boş; 14 haneli GTIN yazılır; biçim dışı reddedilir; aynı GTIN iki ürüne verilemez", async () => {
    expect((await db.query<{ g: string | null }>("select gtin g from products where slug = 'pk-200'")).rows[0].g).toBeNull();
    await db.exec("update products set gtin = '04006381333931' where slug = 'pk-200'");
    expect((await db.query<{ g: string }>("select gtin g from products where slug = 'pk-200'")).rows[0].g).toBe("04006381333931");
    for (const bozuk of ["'4006381333931'", "'0400638133393a'", "'040063813339311'", "''", "' 4006381333931'"]) {
      await expect(db.exec(`update products set gtin = ${bozuk} where slug = 'pk-200'`), bozuk).rejects.toThrow();
    }
    await db.exec("insert into products (company_id, slug, name, model, status) select company_id, 'gtin-deneme', 'X', 'X', 'draft' from products where slug = 'pk-200'");
    await expect(db.exec("update products set gtin = '04006381333931' where slug = 'gtin-deneme'")).rejects.toThrow();
    await db.exec("update products set gtin = null where slug = 'pk-200'");
    await db.exec("delete from products where slug = 'gtin-deneme'");
  });
});

describe("3D model kaydı (A): assets_3d ve products.model_3d_url bütünlüğü", () => {
  it("https ya da örnek /3d/ adresi, 5 MB'a kadar boyut; bozuk adres ve büyük dosya reddedilir; anon yazamaz", async () => {
    const urun = "(select id from products where slug = 'bicim-3d')";
    // Biçim kuralı taslak üründe sınanır: yayındaki ürünün modeli onaysız hiç değişmez (tests/db/3d-onay.test.ts).
    await db.exec("insert into products (company_id, slug, name, model) select id, 'bicim-3d', 'B', '1' from companies where slug = 'ornek-makine'");
    await db.exec(`insert into assets_3d (product_id, glb_url, size_bytes) values (${urun}, 'https://ornek.test/m/a.glb', 5242880)`);
    for (const [adres, boyut] of [
      ["'http://ornek.test/a.glb'", "100"],
      ["'javascript:alert(1)'", "100"],
      ["'https://ornek test/a.glb'", "100"],
      ["'/3d/../gizli.glb'", "100"],
      ["''", "100"],
      ["'https://ornek.test/a.glb'", "5242881"],
      ["'https://ornek.test/a.glb'", "0"],
    ]) {
      await expect(db.exec(`insert into assets_3d (product_id, glb_url, size_bytes) values (${urun}, ${adres}, ${boyut})`), `${adres} ${boyut}`).rejects.toThrow();
    }
    await expect(db.exec(`insert into assets_3d (product_id, glb_url, usdz_url) values (${urun}, 'https://ornek.test/a.glb', 'http://x/a.usdz')`)).rejects.toThrow();
    for (const bozuk of ["'http://ornek.test/a.glb'", "'javascript:x'", "''"]) {
      await expect(db.exec(`update products set model_3d_url = ${bozuk} where slug = 'bicim-3d'`), bozuk).rejects.toThrow();
    }
    await db.exec("update products set model_3d_url = 'https://ornek.test/m/a.glb' where slug = 'bicim-3d'");
    await db.exec("set role anon");
    try {
      await expect(db.exec(`insert into assets_3d (product_id, glb_url) values (${urun}, 'https://ornek.test/b.glb')`)).rejects.toThrow();
    } finally {
      await db.exec("reset role");
    }
    await db.exec("delete from products where slug = 'bicim-3d'");
  });
});

describe("AB uygunluk beyanı (B): products.declaration_url", () => {
  it("varsayılan boş; https adres yazılır; https olmayan ve boşluklu adres reddedilir; anon okuyabilir", async () => {
    const oku = async () =>
      (await db.query<{ d: string | null }>("select declaration_url d from products where slug = 'pk-200'")).rows[0].d;
    expect(await oku()).toBeNull();
    await db.exec("update products set declaration_url = 'https://ornek.test/doc/pk-200.pdf' where slug = 'pk-200'");
    expect(await oku()).toBe("https://ornek.test/doc/pk-200.pdf");
    for (const bozuk of ["'http://ornek.test/a.pdf'", "'javascript:alert(1)'", "'https://ornek test/a.pdf'", "''", "'https://' || repeat('a', 2000)"]) {
      await expect(db.exec(`update products set declaration_url = ${bozuk} where slug = 'pk-200'`), bozuk).rejects.toThrow();
    }
    await db.exec("set role anon");
    try {
      const r = await db.query<{ d: string | null }>("select declaration_url d from products where slug = 'pk-200'");
      expect(r.rows[0]?.d).toBe("https://ornek.test/doc/pk-200.pdf");
    } finally {
      await db.exec("reset role");
    }
    await db.exec("update products set declaration_url = null where slug = 'pk-200'");
  });
});

describe("dağıtık hız sınırı (A): hiz_siniri_say", () => {
  const say = async (anahtarlar: string[], sinirlar: number[], pencere = 600) =>
    (await db.query<{ ok: boolean }>("select public.hiz_siniri_say($1, $2, $3) as ok", [anahtarlar, sinirlar, pencere]))
      .rows[0].ok;

  it("sınıra kadar izin verir, sonra reddeder; anahtarlar birbirini etkilemez", async () => {
    for (let i = 0; i < 3; i++) expect(await say(["t:a"], [3])).toBe(true);
    expect(await say(["t:a"], [3])).toBe(false);
    expect(await say(["t:b"], [3])).toBe(true);
  });

  it("birden çok anahtar tek çağrıda: biri aşılırsa ret, hepsi sayılır", async () => {
    expect(await say(["t:c", "t:tum"], [1, 100])).toBe(true);
    expect(await say(["t:c", "t:tum"], [1, 100])).toBe(false);
    expect(Number((await db.query<{ sayi: number }>("select sayi from public.hiz_siniri where anahtar = 't:tum'")).rows[0].sayi)).toBe(2);
  });

  it("geçersiz çağrı reddedilir: boş, eşit olmayan diziler, 8'den çok anahtar, sınır 0, pencere dışı, uzun anahtar", async () => {
    await expect(say([], [])).rejects.toThrow(/geçersiz/);
    await expect(say(["t:d"], [1, 2])).rejects.toThrow(/geçersiz/);
    await expect(say(Array.from({ length: 9 }, (_, i) => `t:${i}`), Array(9).fill(1))).rejects.toThrow(/geçersiz/);
    await expect(say(["t:d"], [0])).rejects.toThrow(/geçersiz/);
    await expect(say(["t:d"], [1], 0)).rejects.toThrow(/geçersiz/);
    await expect(say(["t:d"], [1], 86401)).rejects.toThrow(/geçersiz/);
    await expect(say(["x".repeat(121)], [1])).rejects.toThrow();
  });

  it("anon fonksiyonu çağıramaz, tabloyu okuyamaz ve yazamaz", async () => {
    await asAnon(async () => {
      await expect(db.query("select public.hiz_siniri_say(array['t:e'], array[1], 600)")).rejects.toThrow(/permission denied/);
      expect((await db.query("select * from public.hiz_siniri")).rows).toEqual([]);
      await expect(db.query("insert into public.hiz_siniri (anahtar, pencere, sayi) values ('t:f', now(), 0)")).rejects.toThrow();
    });
  });
});

describe("yedek parça bilgisi (A): parts.sku, labels, stok", () => {
  const yaz = (set: string) => db.exec(`update parts set ${set} where tag = 'basinc_sensoru' and product_id = (select id from products where slug = 'bicim-3d')`);
  it("geçerli değerler yazılır; bozuk parça no, çeviri ve stok reddedilir", async () => {
    // Taslak üründe: yayındaki ürünün parça adı ve numarası onaysız hiç değişmez (tests/db/3d-onay.test.ts).
    await db.exec("insert into products (company_id, slug, name, model) select id, 'bicim-3d', 'B', '1' from companies where slug = 'ornek-makine'");
    await db.exec("insert into parts (product_id, tag, label) select id, 'basinc_sensoru', 'Basınç sensörü' from products where slug = 'bicim-3d'");
    await yaz(`sku = '200-PS-01', labels = '{"en":"Pressure sensor","ar":"مستشعر الضغط"}', stock_status = 'stokta', lead_days = 2, stock_date = '2026-12-22'`);
    const r = await db.query<{ sku: string; en: string }>("select sku, labels->>'en' en from parts where stock_status = 'stokta'");
    expect(r.rows).toEqual([{ sku: "200-PS-01", en: "Pressure sensor" }]);
    for (const bozuk of [
      "sku = ' 12'",
      "sku = '<b>'",
      "sku = ''",
      "labels = '[]'",
      `labels = '{"xx":"A"}'`,
      `labels = '{"en":""}'`,
      `labels = '{"en":" A"}'`,
      `labels = '{"en":5}'`,
      `labels = '{"en":"${"x".repeat(81)}"}'`,
      "stock_status = 'var'",
      "stock_date = null",
      "lead_days = 0",
      "lead_days = 366",
      "stock_status = null",
    ]) {
      await expect(yaz(bozuk), bozuk).rejects.toThrow();
    }
    await db.exec("delete from products where slug = 'bicim-3d'");
  });
  it("anon yayındaki ürünün parça bilgisini okur, yazamaz", async () => {
    await db.exec("set role anon");
    try {
      expect((await db.query("select sku, labels, stock_status from parts")).rows.length).toBeGreaterThan(0);
      const r = await db.query("update parts set sku = 'X1' returning id").catch(() => ({ rows: [] }));
      expect(r.rows).toEqual([]);
    } finally {
      await db.exec("reset role");
    }
  });
});

describe("değişiklik kaydı (A): change_log", () => {
  type Kayit = { actor: string; action: string; entity: string; record: string; company_slug: string | null; product_slug: string | null; changes: Record<string, unknown> };
  let son = 0;
  const isaretle = async () => {
    son = await count("select coalesce(max(id), 0) n from change_log");
  };
  const yeniler = async () =>
    (await db.query<Kayit>(`select actor, action, entity, record, company_slug, product_slug, changes from change_log where id > ${son} order by id`)).rows;
  /** Panelin gönderdiği başlıkla (PostgREST'in koyduğu ayar) çalıştırır. */
  const panelden = async (kim: string, sql: string) => {
    const baslik = JSON.stringify({ "x-panel-kullanici": Buffer.from(kim, "utf8").toString("base64") });
    await db.query("select set_config('request.headers', $1, false)", [baslik]);
    try {
      await db.exec(sql);
    } finally {
      await db.exec("select set_config('request.headers', '', false)");
    }
  };

  beforeAll(async () => {
    await db.exec(`
      insert into companies (slug, name, service_email) values ('kayit-firma', 'Kayıt Firma', 'eski@example.com');
      insert into products (company_id, slug, name, model) select id, 'kayit-urun', 'Dolum Makinesi', 'D-1' from companies where slug = 'kayit-firma';
    `);
  });
  beforeEach(isaretle);

  it("kim, ne zaman, eski ve yeni değer: yalnızca değişen alan yazılır", async () => {
    await panelden("Ayşe Öz", "update companies set service_email = 'yeni@example.com', name = name where slug = 'kayit-firma'");
    expect(await yeniler()).toEqual([
      { actor: "Ayşe Öz", action: "update", entity: "companies", record: "Kayıt Firma", company_slug: "kayit-firma", product_slug: null, changes: { service_email: ["eski@example.com", "yeni@example.com"] } },
    ]);
  });

  it("değişmeyen güncelleme yazılmaz; başlıksız değişiklik SQL Editor'dur, bozuk başlık yazmayı durdurmaz", async () => {
    await db.exec("update companies set name = name where slug = 'kayit-firma'");
    expect(await yeniler()).toEqual([]);
    await db.exec("update products set serial_range = '1-100' where slug = 'kayit-urun'");
    await db.query("select set_config('request.headers', $1, false)", ['{"x-panel-kullanici":"%%"}']);
    await db.exec("update products set serial_range = '1-200' where slug = 'kayit-urun'");
    await db.exec("select set_config('request.headers', '', false)");
    expect((await yeniler()).map((k) => [k.actor, k.record, k.product_slug, k.changes])).toEqual([
      ["Veritabanı (SQL)", "Dolum Makinesi D-1", "kayit-urun", { serial_range: [null, "1-100"] }],
      ["Bilinmiyor", "Dolum Makinesi D-1", "kayit-urun", { serial_range: ["1-100", "1-200"] }],
    ]);
  });

  it("parça, 3D model, bayi, kılavuz, taslak bölümü ve onay kendi ürün ve firmasıyla yazılır", async () => {
    await panelden(
      "Ayşe",
      `
      insert into parts (product_id, tag, label) select id, 'pompa', 'Pompa' from products where slug = 'kayit-urun';
      insert into assets_3d (product_id, glb_url) select id, 'https://x.example/a.glb' from products where slug = 'kayit-urun';
      insert into dealers (company_id, code, name, email) select id, 'bayi-1', 'Bayi Bir', 'b@example.com' from companies where slug = 'kayit-firma';
      insert into manuals (product_id, locale, revision, pdf_url) select id, 'en', 'r1', '#' from products where slug = 'kayit-urun';
      insert into manual_chunks (manual_id, section_title, page_start, content) select m.id, 'Cleaning', 3, 'Open the cover.' from manuals m join products p on p.id = m.product_id where p.slug = 'kayit-urun';
      update manual_chunks set content = 'Open the cover. Unplug first.', is_risk = true where content = 'Open the cover.';
      insert into approvals (manual_id, approved_by) select m.id, 'TEST — üretici onayı değildir' from manuals m join products p on p.id = m.product_id where p.slug = 'kayit-urun';
      `,
    );
    const k = await yeniler();
    expect(k.map((x) => [x.entity, x.action, x.record])).toEqual([
      ["parts", "insert", "Pompa"],
      ["assets_3d", "insert", ""],
      ["dealers", "insert", "Bayi Bir"],
      ["manuals", "insert", "EN r1"],
      ["manual_chunks", "insert", "EN r1"],
      ["manual_chunks", "update", "EN r1 · Cleaning"],
      ["approvals", "insert", "EN r1"],
    ]);
    expect(k.every((x) => x.company_slug === "kayit-firma" && x.actor === "Ayşe")).toBe(true);
    expect(k.filter((x) => x.entity !== "dealers").every((x) => x.product_slug === "kayit-urun")).toBe(true);
    expect(k[0].changes).toEqual({ tag: [null, "pompa"], label: [null, "Pompa"] });
    expect(k[4].changes).toEqual({ adet: [null, 1] });
    expect(k[5].changes).toEqual({ content: ["Open the cover.", "Open the cover. Unplug first."], is_risk: [false, true] });
  });

  it("çeviride yapay zekânın yazdığı değil, insanın düzelttiği kaydedilir", async () => {
    await db.exec(`insert into translation_items (manual_id, locale, chunk_id, title, content, status)
      select c.manual_id, 'fr', c.id, 'Nettoyage', 'Ouvrez.', 'auto' from manual_chunks c where c.section_title = 'Cleaning'`);
    await db.exec("update translation_items set content = 'Ouvrir.' where title = 'Nettoyage'");
    expect(await yeniler()).toEqual([]);
    await db.exec("update translation_items set content = 'Ouvrez le capot.', status = 'human' where title = 'Nettoyage'");
    expect(await yeniler()).toMatchObject([
      { entity: "translation_items", record: "FR · Nettoyage", product_slug: "kayit-urun", changes: { content: ["Ouvrir.", "Ouvrez le capot."], status: ["auto", "human"] } },
    ]);
  });

  it("elle düzeltilen çevirinin silinmesi yazılır, otomatik olanınki yazılmaz", async () => {
    await db.exec(`insert into translation_items (manual_id, locale, chunk_id, title, content, status)
      select c.manual_id, 'de', c.id, 'Reinigung', 'Öffnen.', 'auto' from manual_chunks c where c.section_title = 'Cleaning'`);
    await db.exec("delete from translation_items where title in ('Nettoyage', 'Reinigung')");
    expect((await yeniler()).map((k) => [k.entity, k.action, k.record])).toEqual([["translation_items", "delete", "FR · Nettoyage"]]);
  });

  it("taslağın yeniden aktarılması (bölümler silinip yeniden yazılır) kılavuz başına adetle görünür", async () => {
    await db.exec(`
      insert into manuals (product_id, locale, revision, pdf_url) select id, 'de', 'r1', '#' from products where slug = 'kayit-urun';
      insert into manual_chunks (manual_id, section_title, page_start, content) select m.id, 'B' || g, g, 'x' from manuals m, generate_series(1, 3) g where m.locale = 'de' and m.product_id = (select id from products where slug = 'kayit-urun');
      insert into error_codes (manual_id, code) select m.id, 'E-1' from manuals m where m.locale = 'de' and m.product_id = (select id from products where slug = 'kayit-urun');
    `);
    await isaretle();
    await panelden("Ayşe", `delete from manual_chunks where content = 'x' and section_title like 'B%';
      insert into manual_chunks (manual_id, section_title, page_start, content) select m.id, 'B1', 1, 'y' from manuals m where m.locale = 'de' and m.product_id = (select id from products where slug = 'kayit-urun')`);
    expect((await yeniler()).map((k) => [k.actor, k.entity, k.action, k.record, k.changes])).toEqual([
      ["Ayşe", "manual_chunks", "delete", "DE r1", { adet: [3, null] }],
      ["Ayşe", "manual_chunks", "insert", "DE r1", { adet: [null, 1] }],
    ]);
    await isaretle();
    await db.exec("delete from manuals where revision = 'r1' and locale = 'de' and product_id = (select id from products where slug = 'kayit-urun')");
    expect((await yeniler()).map((k) => [k.entity, k.action, k.record])).toEqual([["manuals", "delete", "DE r1"]]);
  });

  it("silinen ürünün kaydı kalır; onunla giden alt satırlar ayrıca yazılmaz", async () => {
    await db.exec(`insert into products (company_id, slug, name, model) select id, 'kayit-sil', 'Eski', 'E-1' from companies where slug = 'kayit-firma';
      insert into parts (product_id, tag, label) select id, 'x', 'X' from products where slug = 'kayit-sil'`);
    await isaretle();
    await db.exec("delete from products where slug = 'kayit-sil'");
    expect((await yeniler()).map((k) => [k.entity, k.action, k.record, k.product_slug])).toEqual([["products", "delete", "Eski E-1", "kayit-sil"]]);
  });

  it("kayıt değiştirilemez, silinemez, boşaltılamaz; anon göremez", async () => {
    await expect(db.exec("update change_log set actor = 'x'")).rejects.toThrow(/değiştirilemez/);
    await expect(db.exec("delete from change_log")).rejects.toThrow(/silinemez/);
    await expect(db.exec("truncate change_log")).rejects.toThrow(/silinemez/);
    const gorulen = await asAnon(async () => (await db.query("select 1 from change_log").catch(() => ({ rows: [] }))).rows);
    expect(gorulen).toEqual([]);
  });
});

describe("teslim kaydı (A): deliveries", () => {
  const kilavuz = (durum: string, revizyon: string) => `insert into manuals (product_id, locale, revision, pdf_url, status) select id, 'de', '${revizyon}', '#', '${durum}' from products where slug = 'teslim-urun'`;
  const ekle = (revizyon: string, seriler: string[], musteri = "null", ek = "") =>
    db.query(
      `insert into deliveries (manual_id, serial, delivered_on, customer)
       select m.id, s, '2026-01-15', ${musteri} from manuals m join products p on p.id = m.product_id, unnest(array[${seriler.map((s) => `'${s}'`).join(",")}]) s
       where p.slug = 'teslim-urun' and m.revision = '${revizyon}' ${ek} returning id`,
    );
  const kayitlar = async () =>
    (await db.query<{ action: string; record: string; company_slug: string; product_slug: string; changes: unknown }>("select action, record, company_slug, product_slug, changes from change_log where entity = 'deliveries' order by id")).rows;

  beforeAll(async () => {
    await db.exec(`insert into companies (slug, name) values ('teslim-firma', 'Teslim');
      insert into products (company_id, slug, name, model) select id, 'teslim-urun', 'Dolum', 'D-1' from companies where slug = 'teslim-firma'`);
    await db.exec(kilavuz("draft", "r1"));
    await db.exec(kilavuz("draft", "r2"));
    await db.exec(`insert into approvals (manual_id, approved_by) select id, 'TEST — üretici onayı değildir' from manuals where revision = 'r1' and product_id = (select id from products where slug = 'teslim-urun');
      update manuals set status = 'published' where revision = 'r1' and product_id = (select id from products where slug = 'teslim-urun')`);
  });

  it("taslak kılavuz teslim edilemez; bozuk seri ve müşteri reddedilir", async () => {
    await expect(ekle("r2", ["A-1"])).rejects.toThrow(/yayınlanmamış/);
    for (const s of ["", " A", "x".repeat(61), "a\tb"]) await expect(ekle("r1", [s]), JSON.stringify(s)).rejects.toThrow();
    await expect(ekle("r1", ["A-1"], "''")).rejects.toThrow();
  });

  it("aynı makineye aynı revizyon bir kez (harf farkı sayılmaz); toplu giriş değişiklik kaydında tek satır", async () => {
    expect((await ekle("r1", ["A-1", "A-2"], "'Alfa GmbH'")).rows).toHaveLength(2);
    await expect(ekle("r1", ["a-1"])).rejects.toThrow();
    const tekrar = await db.query(`insert into deliveries (manual_id, serial, delivered_on) select manual_id, 'a-1', '2026-02-01' from deliveries limit 1 on conflict (manual_id, serial_key) do nothing returning id`);
    expect(tekrar.rows).toEqual([]);
    await db.exec("delete from deliveries where serial = 'A-2'");
    expect(await kayitlar()).toEqual([
      { action: "insert", record: "DE r1", company_slug: "teslim-firma", product_slug: "teslim-urun", changes: { serial: [null, ["A-1", "A-2"]], customer: [null, "Alfa GmbH"], delivered_on: [null, "2026-01-15"] } },
      { action: "delete", record: "DE r1", company_slug: "teslim-firma", product_slug: "teslim-urun", changes: { serial: [["A-2"], null], customer: ["Alfa GmbH", null], delivered_on: ["2026-01-15", null] } },
    ]);
  });

  it("teslim edilmiş ürün silinemez; anon göremez ve yazamaz", async () => {
    await expect(db.exec("delete from products where slug = 'teslim-urun'")).rejects.toThrow();
    expect(await count("select count(*) n from deliveries")).toBe(1);
    expect(await asAnon(async () => (await db.query("select 1 from deliveries").catch(() => ({ rows: [] }))).rows)).toEqual([]);
    await expect(asAnon(() => ekle("r1", ["A-9"]))).rejects.toThrow();
  });
});

describe("firmaya teslim (A): handovers", () => {
  const ekle = (icerik: string, zaman = "2026-12-30T10:00:00Z") =>
    db.query(`insert into handovers (company_id, handed_at, contents) select id, '${zaman}', ${icerik} from companies where slug = 'firma-teslim' returning id`);
  const kayitlar = async () =>
    (await db.query<{ action: string; company_slug: string; changes: Record<string, unknown> }>("select action, company_slug, changes from change_log where entity = 'handovers' order by id")).rows;

  beforeAll(async () => {
    await db.exec("insert into companies (slug, name) values ('firma-teslim', 'Firma Teslim')");
  });

  it("teslim ve geri alınması değişiklik kaydına içeriğiyle düşer; boş içerik ve aynı an reddedilir", async () => {
    await ekle("array['pk · TR · r1']");
    await expect(ekle("array['pk · TR · r1']")).rejects.toThrow();
    await expect(ekle("'{}'", "2026-12-31T10:00:00Z")).rejects.toThrow();
    await db.exec("delete from handovers");
    const k = await kayitlar();
    expect(k.map((x) => [x.action, x.company_slug, x.changes.contents])).toEqual([
      ["insert", "firma-teslim", [null, ["pk · TR · r1"]]],
      ["delete", "firma-teslim", [["pk · TR · r1"], null]],
    ]);
  });

  it("anon göremez ve yazamaz", async () => {
    await ekle("array['pk · TR · r1']");
    expect(await asAnon(async () => (await db.query("select 1 from handovers").catch(() => ({ rows: [] }))).rows)).toEqual([]);
    await expect(asAnon(() => db.query("insert into handovers (company_id, contents) values (gen_random_uuid(), array['x'])"))).rejects.toThrow();
  });
});

describe("taş showroom'u (A): stone_companies, stone_slabs", () => {
  const plaka = (kod: string, durum = "draft", ek = "null, null") =>
    db.exec(`insert into stone_slabs (company_id, code, name_tr, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, status, photo_url, photo_small_url, evidence_id, stock_evidence_id)
      select c.id, '${kod}', 'Beyaz', 'mermer', 'cilali', 'L-1', 300, 190.5, 20, 4, '${durum}', ${ek}, k.id, k.id from stone_companies c left join lateral (select e.id from stone_evidence e where e.company_id = c.id and '${durum}' <> 'draft' order by created_at desc limit 1) k on true where slug = 'tas-a'`);
  const kanit = () => db.exec("insert into stone_evidence (company_id, kind, informant, channel, stated_on, place) select id, 'full', 'Ali Veli', 'E-posta', current_date - 1, 'Fiyat listesi, satış klasörü' from stone_companies where slug = 'tas-a'");
  const FOTO = "'https://x.test/a.webp', 'https://x.test/b.webp'";

  beforeAll(async () => {
    await db.exec("insert into stone_companies (slug, name) values ('tas-a', 'Taş A')");
    // Yayın ihracatçının kanıtını ister (20270110090000); kuralın kendisi tests/db/tas-kanit.test.ts'te.
    await kanit();
  });

  it("iletişimsiz firma ve fotoğrafsız plaka yayına çıkamaz; ayrılmış adresler verilmez", async () => {
    await expect(db.exec("update stone_companies set published = true where slug = 'tas-a'")).rejects.toThrow(/iletisim/);
    await expect(plaka("p1", "published")).rejects.toThrow(/foto/);
    for (const k of ["teklif", "yeni", "etiketler", "A B"]) await expect(plaka(k), k).rejects.toThrow();
    await expect(db.exec("insert into stone_companies (slug, name) values ('ornek-tas', 'x')")).rejects.toThrow();
  });

  it("anon yalnızca yayındaki firmanın taslak olmayan plakalarını okur, yazamaz", async () => {
    await plaka("taslak");
    await plaka("yayin", "published", FOTO);
    await plaka("satilan", "archived", FOTO);
    const oku = () => asAnon(async () => (await db.query<{ code: string }>("select code from stone_slabs order by code")).rows.map((x) => x.code));
    expect(await oku()).toEqual([]);
    expect(await asAnon(async () => (await db.query("select 1 from stone_companies")).rows)).toEqual([]);
    await db.exec("update stone_companies set email = 'a@b.example', published = true where slug = 'tas-a'");
    expect(await oku()).toEqual(["satilan", "yayin"]);
    await asAnon(() => db.exec("update stone_slabs set stock = 99"));
    expect(await count("select count(*) n from stone_slabs where stock = 99")).toBe(0);
    await expect(asAnon(() => db.exec("insert into stone_companies (slug, name) values ('x', 'x')"))).rejects.toThrow();
  });

  it("basılı QR kalıcıdır: adres değişmez, yayınlanan plaka silinmez; taslak silinir", async () => {
    await expect(db.exec("update stone_companies set slug = 'tas-b' where slug = 'tas-a'")).rejects.toThrow(/adresi değişmez/);
    await expect(db.exec("update stone_slabs set code = 'z' where code = 'yayin'")).rejects.toThrow(/adresi değişmez/);
    await expect(db.exec("update stone_slabs set status = 'draft' where code = 'satilan'")).rejects.toThrow(/taslağa dönmez/);
    await expect(db.exec("delete from stone_slabs where code = 'yayin'")).rejects.toThrow(/silinmez/);
    await expect(db.exec("delete from stone_companies where slug = 'tas-a'")).rejects.toThrow();
    await db.exec("update stone_slabs set code = 'taslak-2' where code = 'taslak'");
    await db.exec("delete from stone_slabs where code = 'taslak-2'");
  });

  it("fiyat değişikliği değişiklik kaydına düşer", async () => {
    await kanit();
    await db.exec("update stone_slabs set m2_cents = 7850, evidence_id = e.id, price_evidence_id = e.id from (select id from stone_evidence order by created_at desc limit 1) e where code = 'yayin'");
    const k = (await db.query<{ record: string; changes: unknown }>("select record, changes from change_log where entity = 'stone_slabs' order by id desc limit 1")).rows[0];
    expect(k).toMatchObject({ record: "Taş A · Beyaz · L-1", changes: { m2_cents: [null, 7850], price_evidence_id: [null, expect.stringMatching(/^Ali Veli · E-posta · /)] } });
  });
});
