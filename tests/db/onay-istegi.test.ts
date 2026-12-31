// Üretici onay bağlantısı (migration 20261211090000_core_onay_istegi): gerçek Postgres'te (PGlite) kurallar.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Paket } from "../../src/lib/manual/paket";

const dir = join(process.cwd(), "supabase");
const migrationFiles = readdirSync(join(dir, "migrations")).filter((f) => f.endsWith(".sql")).sort();
const withoutVector = (sql: string) =>
  sql
    .replace(/create extension if not exists vector;/g, "")
    .replace(/vector\(\d+\)/g, "text")
    .replace(/^create index .* using hnsw .*;$/gm, "");

const OZET = (n: number) => n.toString(16).padStart(64, "0");
const paketYolu = join(process.cwd(), "musteriler", "ornek-makine", "pk-200", "islenmis", "paket.tr.json");

let d: PGlite;
let paket: Paket;

const asRole = async <T>(rol: string, fn: () => Promise<T>): Promise<T> => {
  await d.exec(`set role ${rol}`);
  try {
    return await fn();
  } finally {
    await d.exec("reset role");
  }
};
const cagir = async <T = unknown>(sql: string, par: unknown[] = []): Promise<T> => (await d.query<{ r: T }>(sql, par)).rows[0].r;
const olustur = (ozet: string, gun = 14) =>
  cagir<{ id: string; bitis: string }>("select public.onay_istegi_olustur($1, $2, $3, $4, $5) as r", [
    paket.urun.slug,
    paket.kilavuz.dil,
    paket.kilavuz.revizyon,
    ozet,
    gun,
  ]);
const karar = (ozet: string, k: string, ad: string | null, unvan: string | null, not: string | null = null, metin: string | null = null) =>
  cagir<{ durum: string }>("select public.onay_istegi_karar($1, $2, $3, $4, $5, $6) as r", [ozet, k, ad, unvan, not, metin]);

beforeAll(async () => {
  d = new PGlite({ extensions: { pgcrypto } });
  await d.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
  `);
  for (const f of migrationFiles) await d.exec(withoutVector(readFileSync(join(dir, "migrations", f), "utf8")));
  await d.exec(`
    grant usage on schema public to anon, authenticated, service_role;
    grant all on all tables in schema public to anon, authenticated, service_role;
  `);
  paket = JSON.parse(readFileSync(paketYolu, "utf8")) as Paket;
  paket.firma.slug = "onay-firma";
  paket.urun.slug = "onay-urun";
  await d.query("select public.kilavuz_aktar($1::jsonb, '{}'::jsonb)", [JSON.stringify(paket)]);
});
afterAll(async () => d.close());

describe("onay bağlantısı: erişim", () => {
  it("anon ve authenticated ne tabloyu okuyabilir ne fonksiyonları çağırabilir", async () => {
    for (const rol of ["anon", "authenticated"]) {
      await asRole(rol, async () => {
        await expect(d.query("select public.onay_istegi_oku($1)", [OZET(1)])).rejects.toThrow();
        await expect(
          d.query("select public.onay_istegi_olustur('x','tr','r',$1,14)", [OZET(1)]),
        ).rejects.toThrow();
        await expect(d.query("select public.onay_istegi_karar($1,'onay','Ad','Unvan')", [OZET(1)])).rejects.toThrow();
        await expect(d.query("select public.onay_istegi_durumu('x','tr','r')")).rejects.toThrow();
      });
    }
  });
  it("service_role çağırabilir; RLS açık", async () => {
    await asRole("service_role", async () => {
      expect((await cagir<{ durum: string }>("select public.onay_istegi_oku($1) as r", [OZET(2)])).durum).toBe("yok");
    });
    const r = await d.query<{ rowsecurity: boolean }>("select rowsecurity from pg_tables where tablename = 'approval_requests'");
    expect(r.rows[0].rowsecurity).toBe(true);
  });
});

describe("onay bağlantısı: yaşam döngüsü", () => {
  it("oluşturur; veritabanı yalnızca özeti saklar; okunan içerik risk işaretini taşır", async () => {
    const o = await olustur(OZET(10));
    expect(o.id).toMatch(/^[0-9a-f-]{36}$/);
    const oku = await cagir<{
      durum: string;
      icerik_degisti: boolean;
      firma: { ad: string };
      parcalar: { risk: boolean; baslik: string; metin: string }[];
      hata_kodlari: { kod: string }[];
    }>("select public.onay_istegi_oku($1) as r", [OZET(10)]);
    expect(oku.durum).toBe("open");
    expect(oku.icerik_degisti).toBe(false);
    expect(oku.parcalar.length).toBe(paket.parcalar.length);
    expect(oku.parcalar.some((p) => p.risk)).toBe(true);
    expect(oku.hata_kodlari.length).toBe(paket.hataKodlari.length);
    const satir = (await d.query<{ token_hash: string }>("select token_hash from approval_requests")).rows;
    expect(satir.every((s) => /^[0-9a-f]{64}$/.test(s.token_hash))).toBe(true);
  });

  it("geçersiz özet, bilinmeyen kılavuz ve geçersiz süre reddedilir", async () => {
    await expect(olustur("yanlis")).rejects.toThrow(/Jeton özeti geçersiz/);
    await expect(olustur(OZET(11), 0)).rejects.toThrow(/1–30 gün/);
    await expect(olustur(OZET(11), 31)).rejects.toThrow(/1–30 gün/);
    await expect(
      cagir("select public.onay_istegi_olustur('yok-urun','tr','r1',$1,14) as r", [OZET(11)]),
    ).rejects.toThrow(/Taslak kılavuz bulunamadı/);
  });

  it("yeni bağlantı eskisini iptal eder", async () => {
    await olustur(OZET(20));
    await olustur(OZET(21));
    expect((await cagir<{ durum: string }>("select public.onay_istegi_oku($1) as r", [OZET(20)])).durum).toBe("revoked");
    await expect(karar(OZET(20), "onay", "Ad Soyad", "Müdür")).rejects.toThrow(/artık geçerli değil/);
    expect((await cagir<{ durum: string }>("select public.onay_istegi_oku($1) as r", [OZET(21)])).durum).toBe("open");
  });

  it("süresi dolan bağlantı onaylanamaz ve 'suresi_doldu' görünür", async () => {
    await olustur(OZET(30));
    await d.exec(`update approval_requests set expires_at = now() - interval '1 minute' where token_hash = '${OZET(30)}'`);
    expect((await cagir<{ durum: string }>("select public.onay_istegi_oku($1) as r", [OZET(30)])).durum).toBe("suresi_doldu");
    await expect(karar(OZET(30), "onay", "Ad Soyad", "Müdür")).rejects.toThrow(/süresi dolmuş/);
  });

  it("onay: ad ve unvan zorunlu; red için not zorunlu", async () => {
    await olustur(OZET(40));
    await expect(karar(OZET(40), "onay", "", "Müdür")).rejects.toThrow(/Adınızı yazın/);
    await expect(karar(OZET(40), "onay", "Ad Soyad", " ")).rejects.toThrow(/Unvanınızı yazın/);
    await expect(karar(OZET(40), "red", "Ad Soyad", "Müdür", "kısa")).rejects.toThrow(/en az 5 karakter/);
    await expect(karar(OZET(40), "belki", "Ad Soyad", "Müdür")).rejects.toThrow(/onay ya da red/);
    expect((await cagir<{ durum: string }>("select public.onay_istegi_oku($1) as r", [OZET(40)])).durum).toBe("open");
  });

  it("içerik bağlantıdan sonra değiştiyse onaylanamaz (başka içerik onaylanmaz)", async () => {
    await olustur(OZET(50));
    await d.exec(`update manual_chunks set content = content || ' EK' where id = (select id from manual_chunks limit 1)`);
    const oku = await cagir<{ icerik_degisti: boolean }>("select public.onay_istegi_oku($1) as r", [OZET(50)]);
    expect(oku.icerik_degisti).toBe(true);
    await expect(karar(OZET(50), "onay", "Ad Soyad", "Müdür")).rejects.toThrow(/değişti/);
    expect(await cagir<{ n: string }>("select count(*)::text as r from approvals")).toBe("0");
    // Değişiklik isteği (red) içerik değişse de gönderilebilir.
    expect((await karar(OZET(50), "red", "Ad Soyad", "Müdür", "Bölüm 3 yanlış, düzeltin")).durum).toBe("reddedildi");
    await d.exec(`update manual_chunks set content = replace(content, ' EK', '')`);
  });

  it("red: kayıt tutulur, kılavuz taslak kalır; tek kullanımlık", async () => {
    await olustur(OZET(60));
    expect((await karar(OZET(60), "red", "Ayşe Yılmaz", "Kalite Müdürü", "Sayfa 12 yanlış")).durum).toBe("reddedildi");
    const oku = await cagir<{ durum: string; karar: { ad: string; unvan: string; not: string } }>(
      "select public.onay_istegi_oku($1) as r",
      [OZET(60)],
    );
    expect(oku.durum).toBe("rejected");
    expect(oku.karar).toMatchObject({ ad: "Ayşe Yılmaz", unvan: "Kalite Müdürü", not: "Sayfa 12 yanlış" });
    expect(await cagir<{ n: string }>("select count(*)::text as r from manuals where status <> 'draft'")).toBe("0");
    await expect(karar(OZET(60), "onay", "Ayşe Yılmaz", "Kalite Müdürü")).rejects.toThrow(/artık geçerli değil/);
  });

  it("onay: kılavuz yayınlanır, approvals kaydı yazılır, bağlantı kapanır; ikinci onay olmaz", async () => {
    await olustur(OZET(70));
    const r = await karar(OZET(70), "onay", "Mehmet Demir", "Teknik Müdür", "Okudum", "Mehmet Demir, Teknik Müdür");
    expect(r.durum).toBe("onaylandi");
    const k = await d.query<{ status: string }>("select status from manuals");
    expect(k.rows.map((x) => x.status)).toEqual(["published"]);
    const a = await d.query<{ approved_by: string; note: string }>("select approved_by, note from approvals");
    expect(a.rows).toEqual([{ approved_by: "Mehmet Demir, Teknik Müdür", note: "Okudum" }]);
    expect((await cagir<{ durum: string }>("select public.onay_istegi_oku($1) as r", [OZET(70)])).durum).toBe("approved");
    // Süre dolunca bağlantı ad, unvan ve notu vermez; karar ve zamanı kalır.
    const okuKarar = async () => (await cagir<{ karar: Record<string, unknown> }>("select public.onay_istegi_oku($1) as r", [OZET(70)])).karar;
    expect(await okuKarar()).toMatchObject({ ad: "Mehmet Demir", unvan: "Teknik Müdür", not: "Okudum" });
    await d.query("update approval_requests set expires_at = now() - interval '1 minute' where token_hash = $1", [OZET(70)]);
    expect(await okuKarar()).toEqual({ zaman: expect.any(String), ad: null, unvan: null, not: null });
    await expect(karar(OZET(70), "onay", "Mehmet Demir", "Teknik Müdür")).rejects.toThrow(/artık geçerli değil/);
    expect(await cagir<{ n: string }>("select count(*)::text as r from approvals")).toBe("1");
  });

  it("yayınlanmış kılavuza yeni bağlantı oluşturulamaz", async () => {
    await expect(olustur(OZET(80))).rejects.toThrow(/Taslak kılavuz bulunamadı/);
  });

  it("RLS: anon ve authenticated tabloda hiçbir satır göremez/yazamaz (varsayılan yetki verilmiş olsa bile)", async () => {
    expect(Number((await d.query<{ n: string }>("select count(*) n from approval_requests")).rows[0].n)).toBeGreaterThan(0);
    for (const rol of ["anon", "authenticated"]) {
      await asRole(rol, async () => {
        expect((await d.query("select * from approval_requests")).rows).toEqual([]);
        await expect(d.query("update approval_requests set status = 'approved'")).resolves.toMatchObject({ affectedRows: 0 });
        await expect(d.query("delete from approval_requests")).resolves.toMatchObject({ affectedRows: 0 });
      });
    }
  });

  it("onay_istegi_durumu: son isteğin durumu, jeton özeti dönmez", async () => {
    const s = await cagir<Record<string, unknown>>("select public.onay_istegi_durumu($1,$2,$3) as r", [
      paket.urun.slug,
      paket.kilavuz.dil,
      paket.kilavuz.revizyon,
    ]);
    expect(s.durum).toBe("approved");
    expect(JSON.stringify(s)).not.toMatch(/[0-9a-f]{64}/);
    const yok = await cagir<{ durum: string }>("select public.onay_istegi_durumu('yok','tr','r') as r");
    expect(yok.durum).toBe("yok");
  });
});
