// Yedek uçtan uca, sahte veriyle: gerçek migration'lı veritabanından (PGlite) yedek al, boş ortama yükle, yeniden yedekle, karşılaştır.
// Supabase istemcisinin yerine geçen küçük taklit yalnızca yedek kodunun kullandığı çağrıları bilir; bilmediği çağrıda düşer.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { unzipSync, zipSync } from "fflate";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Paket } from "../../src/lib/manual/paket";
import type { Yedek } from "../../src/modules/yedek/bicim";
import { yedekOlustur } from "../../src/modules/yedek/disa-aktar";
import { yedegiYukle } from "../../src/modules/yedek/ice-aktar";
import { parcala } from "../../src/modules/yedek/parcala";

const dir = join(process.cwd(), "supabase", "migrations");
const PDF = "%PDF-1.4 ";
const METIN = "Filtreyi temizleyin ve yerine takın, kapağı kapatın.";

type Depo = Map<string, { bayt: Uint8Array; tip: string }>;
interface Ortam {
  db: PGlite;
  sb: SupabaseClient;
  depo: Depo;
  onek: string;
}

function taklit(db: PGlite, ad: string): Ortam {
  const onek = `https://${ad}.example/storage/v1/object/public/yayin/`;
  const depo: Depo = new Map();
  const tipler = new Map<string, string>();
  const calis = async (q: string, p: unknown[]) => {
    try {
      return { data: (await db.query<{ j: unknown }>(q, p)).rows.map((r) => r.j), error: null };
    } catch (e) {
      const x = e as { message: string; code?: string };
      return { data: null, error: { message: x.message, code: x.code } };
    }
  };
  const from = (tablo: string) => {
    let is = "select";
    let sutun = "*";
    let veri: Record<string, unknown>[] = [];
    let cakisma = "";
    let sinir = "";
    let don = true;
    const kosul: [string, string, unknown][] = [];
    const sira: string[] = [];
    const deger = (k: string, v: unknown) => (v !== null && typeof v === "object" && tipler.get(`${tablo}.${k}`) === "jsonb" ? JSON.stringify(v) : v);
    const yurut = async () => {
      if (tipler.size === 0)
        for (const r of (await db.query<{ k: string; t: string }>("select table_name || '.' || column_name as k, data_type as t from information_schema.columns where table_schema = 'public'")).rows) tipler.set(r.k, r.t);
      const p: unknown[] = [];
      const par = (v: unknown) => `$${p.push(v)}`;
      const nerede = () => (kosul.length ? ` where ${kosul.map(([k, o, v]) => (o === "is" ? `${k} is null` : `${k} = ${par(v)}`)).join(" and ")}` : "");
      const donus = don ? ` returning ${sutun === "*" ? `to_jsonb(${tablo})` : `jsonb_build_object(${sutun.split(/,\s*/).map((c) => `'${c}', ${c}`).join(", ")})`} as j` : "";
      if (is === "select") return calis(`select to_jsonb(x) as j from (select ${sutun} from public.${tablo}${nerede()}${sira.length ? ` order by ${sira.join(", ")}` : ""}${sinir}) x`, p);
      if (is === "delete") return calis(`delete from public.${tablo}${nerede()}${donus}`, p);
      if (is === "update") return calis(`update public.${tablo} set ${Object.entries(veri[0]).map(([k, v]) => `${k} = ${par(deger(k, v))}`).join(", ")}${nerede()}${donus}`, p);
      const k = Object.keys(veri[0]);
      return calis(`insert into public.${tablo} (${k.join(", ")}) values ${veri.map((r) => `(${k.map((a) => par(deger(a, r[a] ?? null))).join(", ")})`).join(", ")}${cakisma}${donus}`, p);
    };
    const tek = async (zorunlu: boolean) => {
      const r = await yurut();
      if (r.error) return r;
      if (zorunlu && r.data!.length !== 1) return { data: null, error: { message: `${r.data!.length} satır` } };
      return { data: r.data![0] ?? null, error: null };
    };
    const yaz = (ne: string, v: unknown, ek = "") => {
      is = ne;
      veri = (Array.isArray(v) ? v : [v]) as Record<string, unknown>[];
      cakisma = ek;
      don = false;
      return b;
    };
    const b = {
      select: (c = "*") => ((sutun = c), (don = true), b),
      order: (k: string) => (sira.push(k), b),
      range: (x: number, y: number) => ((sinir = ` limit ${y - x + 1} offset ${x}`), b),
      limit: (n: number) => ((sinir = ` limit ${n}`), b),
      eq: (k: string, v: unknown) => (kosul.push([k, "=", v]), b),
      is: (k: string) => (kosul.push([k, "is", null]), b),
      insert: (v: unknown) => yaz("insert", v),
      update: (v: unknown) => yaz("update", v),
      delete: () => yaz("delete", {}),
      upsert: (v: unknown, o: { onConflict: string; ignoreDuplicates: true }) => {
        expect(o.ignoreDuplicates).toBe(true);
        return yaz("insert", v, ` on conflict (${o.onConflict}) do nothing`);
      },
      single: () => tek(true),
      maybeSingle: () => tek(false),
      then: (ok: (v: unknown) => unknown, hata?: (e: unknown) => unknown) => yurut().then(ok, hata),
    };
    return b;
  };
  const sb = {
    from,
    rpc: async (f: string, a: Record<string, unknown>) => {
      const k = Object.keys(a);
      const r = await calis(`select public.${f}(${k.map((x, i) => `${x} => $${i + 1}${x === "paket" || x === "ek" ? "::jsonb" : ""}`).join(", ")}) as j`, k.map((x) => (x === "paket" || x === "ek" ? JSON.stringify(a[x]) : a[x])));
      return { data: r.data?.[0] ?? null, error: r.error };
    },
    storage: {
      from: (kova: string) => ({
        getPublicUrl: (yol: string) => ({ data: { publicUrl: `${onek}${yol}` } }),
        list: async (on: string, s: { limit: number; offset: number }) => {
          const alt = new Map<string, { name: string; id: string | null; metadata: { mimetype: string; size: number } | null }>();
          for (const [yol, d] of depo) {
            const tam = `${kova}/${on ? `${on}/` : ""}`;
            if (!yol.startsWith(tam)) continue;
            const [ilk, ...geri] = yol.slice(tam.length).split("/");
            alt.set(ilk, geri.length ? { name: ilk, id: null, metadata: null } : { name: ilk, id: "1", metadata: { mimetype: d.tip, size: d.bayt.length } });
          }
          return { data: [...alt.values()].sort((x, y) => (x.name < y.name ? -1 : 1)).slice(s.offset, s.offset + s.limit), error: null };
        },
        download: async (yol: string) => {
          const d = depo.get(`${kova}/${yol}`);
          return d ? { data: new Blob([d.bayt as BlobPart]), error: null } : { data: null, error: { message: "yok" } };
        },
        upload: async (yol: string, bayt: Uint8Array, o: { contentType: string }) => {
          if (depo.has(`${kova}/${yol}`)) return { data: null, error: { message: "The resource already exists" } };
          depo.set(`${kova}/${yol}`, { bayt, tip: o.contentType });
          return { data: {}, error: null };
        },
      }),
    },
  };
  return { db, sb: sb as unknown as SupabaseClient, depo, onek };
}

let sablon: PGlite;
/** Migration'lı boş veritabanı bir kez kurulur, ortamlar onun kopyasıdır. */
async function sablonKur() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort())
    await db.exec(readFileSync(join(dir, f), "utf8").replace(/create extension if not exists vector;/g, "").replace(/vector\(\d+\)/g, "text").replace(/^create index .* using hnsw .*;$/gm, ""));
  return db;
}
const kur = async (ad: string): Promise<Ortam> => taklit((await sablon.clone()) as PGlite, ad);

/** Yedeğe giren her tabloda en az bir kayıt. */
async function doldur(o: Ortam) {
  const { db, onek } = o;
  const adres = (x: string) => `${onek}${x}`;
  const dosya = (kovalar: string[], yol: string, icerik: string, tip: string) => kovalar.forEach((k) => o.depo.set(`${k}/${yol}`, { bayt: new TextEncoder().encode(icerik), tip }));
  dosya(["kaynak"], "alfa/aaaaaaaaaaaa-kilavuz.pdf", `${PDF}kilavuz`, "application/pdf");
  dosya(["kaynak"], "alfa/istek/T-ACXK22.pdf", `${PDF}istek eki`, "application/pdf");
  dosya(["kaynak"], "alfa/istek/T-ESKYYY.pdf", `${PDF}eski ek`, "application/pdf");
  dosya(["kaynak", "yayin"], "alfa/3d/bbbbbbbbbbbb-model.glb", "glTF model", "model/gltf-binary");
  dosya(["kaynak"], "alfa/3d/eeeeeeeeeeee-yeni.glb", "glTF taslak", "model/gltf-binary");
  dosya(["kaynak", "yayin"], "alfa/cccccccccccc-logo.png", "\u0089PNG", "image/png");
  o.depo.get("kaynak/alfa/cccccccccccc-logo.png")!.bayt = o.depo.get("yayin/alfa/cccccccccccc-logo.png")!.bayt = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await db.query("insert into companies (slug, name, logo_url, service_whatsapp, service_email) values ('alfa', 'Alfa Makine', $1, '905000000000', 'servis@alfa.example')", [adres("alfa/cccccccccccc-logo.png")]);
  await db.query(
    `insert into products (company_id, slug, name, model, model_3d_url, status) select id, x.s, x.n, x.m, x.u, 'draft' from companies,
      (values ('alfa-k', 'Kesici', 'K-1', null), ('alfa-3d', 'Pres', 'P-3', $1::text), ('alfa-t', 'Taslak', 'T-1', null)) x(s, n, m, u)`,
    [adres("alfa/3d/bbbbbbbbbbbb-model.glb")],
  );
  const paket = (dil: string, rev: string, ek = "", kaynak = {}): Paket =>
    ({
      surum: 1,
      firma: { slug: "alfa", ad: "Alfa Makine" },
      urun: { slug: "alfa-k", ad: "Kesici", model: "K-1" },
      kilavuz: { dil, revizyon: rev, yayinTarihi: `2026-11-0${rev.slice(1)}`, pdfUrl: adres("alfa/aaaaaaaaaaaa-kilavuz.pdf"), ...kaynak },
      parcalar: [
        { baslik: "Bakım", sayfaBaslangic: 3, sayfaBitis: 4, metin: METIN + ek, parcaEtiketi: "filtre", risk: false },
        { baslik: "Elektrik", sayfaBaslangic: 5, sayfaBitis: 5, metin: "Panoyu açmadan önce gücü kesin ve kilitleyin.", parcaEtiketi: null, risk: true },
      ],
      hataKodlari: [{ kod: "E-1", anlam: "Filtre tıkalı", cozumAdimlari: "Filtreyi temizleyin.", sayfa: 4 }],
    }) as unknown as Paket;
  const aktar = (p: Paket) => db.query("select public.kilavuz_aktar($1::jsonb, '{}'::jsonb)", [JSON.stringify(p)]);
  // r1: panelden kanıtla; r2: onay bağlantısıyla; r3: taslak; fr: çeviri
  await aktar(paket("tr", "r1"));
  await db.query("select public.kilavuz_yayinla('alfa-k', 'tr', 'r1', 'Ali Veli, Müdür', 'Kanıt: E-posta, 2026-11-01. Firma klasöründe duruyor')");
  await aktar(paket("tr", "r2", " Yeni."));
  await db.query("select public.onay_istegi_olustur('alfa-k', 'tr', 'r2', $1)", ["a".repeat(64)]);
  await db.query("select public.onay_istegi_karar($1, 'onay', 'Ayşe Kaya', 'Teknik Müdür', null, 'Ayşe Kaya, Teknik Müdür (onay bağlantısıyla)')", ["a".repeat(64)]);
  await aktar(paket("tr", "r3", " Taslak."));
  await aktar(paket("fr", "r2", "", { kaynakDil: "tr", kaynakRevizyon: "r2" }));
  await db.exec(`
    alter table approvals disable trigger approvals_degismez;
    update approvals set approved_at = timestamptz '2026-11-05 08:00+00';
    alter table approvals enable trigger approvals_degismez;
    insert into parts (product_id, tag, label, sku, labels, stock_status, lead_days, stock_date) select id, 'filtre', 'Filtre', 'F-1', '{"en":"Filter"}', 'stokta', 2, '2026-12-20' from products where slug = 'alfa-k';
    insert into assets_3d (product_id, glb_url, size_bytes) select id, model_3d_url, 10 from products where slug = 'alfa-3d';
    insert into showroom_approvals (product_id, approved_by, approved_at, note) select id, 'Ali Veli, Müdür', '2026-10-01T09:00:00Z', 'Kanıt: Toplantı, 2026-10-01. Tutanak klasörde' from products where slug = 'alfa-3d';
    insert into model_approvals (product_id, glb_url, glb_sha256, size_bytes, parts, dimensions, approved_by, note)
      select id, 'https://eski.example/a.glb', repeat('a', 64), 9, '[]', '{"en": 1}', 'Ali Veli, Müdür', 'Kanıt: Toplantı, 2026-10-01. Tutanak klasörde' from products where slug = 'alfa-3d';
    insert into model_approvals (product_id, glb_url, glb_sha256, size_bytes, parts, dimensions, approved_by, note)
      select id, model_3d_url, repeat('b', 64), 10, public.uc3d_parcalari(id), '{"en": 1.2, "boy": 1, "yukseklik": 2}', 'Ali Veli, Müdür', 'Kanıt: E-posta, 2026-11-01. Firma klasöründe duruyor' from products where slug = 'alfa-3d';
    update products set status = 'published' where slug = 'alfa-3d';
    insert into model_drafts (product_id, glb_path, glb_sha256, size_bytes, parts) select id, 'alfa/3d/eeeeeeeeeeee-yeni.glb', repeat('e', 64), 11, '[{"tag": "pompa", "label": "Pompa", "labels": {}, "sku": null}]' from products where slug = 'alfa-3d';
    insert into dealers (company_id, code, name, email, locale) select id, 'berlin', 'Berlin GmbH', 'x@berlin.example', 'de' from companies;
    insert into lead_contacts (company_id, email) select id, 'satis@alfa.example' from companies;
    insert into deliveries (manual_id, serial, delivered_on, customer) select id, 'K-1/7', '2026-12-01', 'Beta' from manuals where revision = 'r1';
    insert into handovers (company_id, handed_at, contents) select id, '2026-12-02T10:00:00Z', '{"alfa-k · TR · r2"}' from companies;
    insert into kurulum_taslagi (firma_slug, adim, veri) values ('gama', 3, '{"a": 1}');
    insert into requests (no, company_id, product_id, kind, part_tag, country, locale, created_at, closed_at) select 'T-SERVXX', company_id, id, 'parca', 'filtre', 'DE', 'de', '2026-12-03T00:00:00Z', '2026-12-04T00:00:00Z' from products where slug = 'alfa-k';
    insert into requests (no, company_id, kind, note, file_path, created_at) select 'T-ACXK22', id, 'istek', 'Yeni revizyon ektedir', 'alfa/istek/T-ACXK22.pdf', '2026-12-05T00:00:00Z' from companies;
    insert into requests (no, company_id, kind, note, file_path, created_at, closed_at) select 'T-ESKYYY', id, 'istek', 'Süresi dolmuş istek', 'alfa/istek/T-ESKYYY.pdf', '2020-01-01', now() - interval '25 months' from companies;
    insert into stone_companies (slug, name, currency, email, published) values ('tas-a', 'Taş A', 'EUR', 'a@tas.example', false);
    insert into stone_evidence (id, company_id, kind, informant, channel, stated_on, place, created_at) select x.id::uuid, c.id, x.k, x.i, x.n, x.g::date, x.y, x.z::timestamptz from stone_companies c, (values
      ('0b9f6c1e-0000-4000-8000-000000000001', 'full', 'Ali Veli', 'E-posta', '2026-11-01', 'Fiyat listesi, satış klasörü', '2026-11-02T00:00:00Z'),
      ('0b9f6c1e-0000-4000-8000-000000000002', 'stock', null, null, '2026-12-01', 'Depo sayımı', '2026-12-02T00:00:00Z')) x(id, k, i, n, g, y, z);
    insert into stone_slabs (company_id, code, name_tr, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, m2_cents, status, photo_url, photo_small_url, evidence_id, price_evidence_id, stock_evidence_id)
      select id, 'p1', 'Beyaz', 'mermer', 'cilali', 'L-1', 300, 190.5, 20, 4, 7850, 'published', 'https://x.test/a.webp', 'https://x.test/b.webp',
        '0b9f6c1e-0000-4000-8000-000000000001', '0b9f6c1e-0000-4000-8000-000000000002', '0b9f6c1e-0000-4000-8000-000000000002' from stone_companies;
  `);
}

/** Karşılaştırma: ortama özgü olanlar (açık adres öneki, zaman) çıkar; süresi dolan talep beklenmez; bağlantı onayı nota geçer. */
const sade = (y: Yedek) => {
  const k = JSON.parse(JSON.stringify(y).split(y.yayinOnek).join("ONEK/")) as Yedek;
  const { olusturma: _o, yayinOnek: _y, ...kalan } = k;
  kalan.dosyalar = kalan.dosyalar.filter((d) => !d.yol.includes("T-ESKYYY")).sort((a, b) => (a.yol < b.yol ? -1 : 1));
  for (const f of kalan.firmalar) {
    f.talepler = f.talepler?.filter((t) => t.no !== "T-ESKYYY");
    for (const u of f.urunler)
      for (const m of u.kilavuzlar)
        if (m.onay) {
          const { baglanti, not, ...o } = m.onay;
          m.onay = { ...o, not: baglanti || not?.startsWith("Kanıt: üretici onay bağlantısı") ? "BAĞLANTI" : not };
        }
  }
  return kalan;
};

let a: Ortam;
let hedef: Ortam;
let dolu: Awaited<ReturnType<typeof yedekOlustur>>;
beforeAll(async () => {
  sablon = await sablonKur();
  a = await kur("kaynak");
  await doldur(a);
  dolu = await yedekOlustur(a.sb, true);
}, 60_000);
beforeEach(async () => {
  await hedef?.db.close();
  hedef = await kur("hedef");
}, 60_000);
afterAll(async () => {
  await sablon.close();
  await a.db.close();
  await hedef.db.close();
});

it("dolu yedek boş ortama yüklenince aynı veri çıkar; ikinci yükleme hiçbir şeyi değiştirmez", async () => {
  expect(dolu.atlanan).toEqual([]);
  const s = await yedegiYukle(hedef.sb, dolu.zip);
  expect(s).toMatchObject({ tamam: true, rapor: { sorunlar: [], eksikDosyalar: [], firmaYeni: 1, urunYeni: 3, kilavuzYeni: 4, talepYeni: 2 } });
  const b = await yedekOlustur(hedef.sb, true);
  expect(sade(b.yedek)).toEqual(sade(dolu.yedek));
  for (const d of b.yedek.dosyalar) expect(unzipSync(b.zip)[`dosyalar/${d.yol}`], d.yol).toEqual(unzipSync(dolu.zip)[`dosyalar/${d.yol}`]);

  const iki = await yedegiYukle(hedef.sb, dolu.zip);
  expect(iki).toMatchObject({ tamam: true, rapor: { sorunlar: [], eksikDosyalar: [], firmaYeni: 0, urunYeni: 0, kilavuzYeni: 0, dosyaYeni: 0, talepYeni: 0, taslakYeni: 0 } });
  expect(sade((await yedekOlustur(hedef.sb, false)).yedek)).toEqual(sade(b.yedek));
}, 60_000);

it("yalnız 3D ürün onayıyla yayında döner; istek PDF'i yalnızca özel kovada; süresi dolan talep ve eki dönmez", async () => {
  await yedegiYukle(hedef.sb, dolu.zip);
  const u = await hedef.db.query("select p.status, s.approved_by, s.approved_at = timestamptz '2026-10-01T09:00:00Z' as asil from products p join showroom_approvals s on s.product_id = p.id");
  expect(u.rows).toEqual([{ status: "published", approved_by: "Ali Veli, Müdür", asil: true }]);
  const yollar = [...hedef.depo.keys()].filter((x) => x.includes("/istek/"));
  expect(yollar).toEqual(["kaynak/alfa/istek/T-ACXK22.pdf"]);
  expect((await hedef.db.query("select no from requests order by no")).rows).toEqual([{ no: "T-ACXK22" }, { no: "T-SERVXX" }]);
}, 60_000);

it("taş plakası kanıtıyla ve kanıtın günüyle yayında döner; numarası bilinen ama kaydı olmayan kanıt kabul edilmez", async () => {
  await yedegiYukle(hedef.sb, dolu.zip);
  const oku = async (o: Ortam) => (await o.db.query("select s.status, s.price_verified_on::text as fiyat, s.stock_verified_on::text as stok, e.informant, e.created_at from stone_slabs s join stone_evidence e on e.id = s.evidence_id")).rows;
  expect(await oku(hedef)).toMatchObject([{ status: "published", fiyat: "2026-12-01", stok: "2026-12-01", informant: "Ali Veli" }]);
  expect(await oku(hedef)).toEqual(await oku(a));
  const y = structuredClone(dolu.yedek);
  Object.assign(y.taslar![0], { slug: "tas-b", kanitlar: [] });
  const bos = await kur("bos");
  const s = await yedegiYukle(bos.sb, zipSync({ "yedek.json": new TextEncoder().encode(JSON.stringify({ ...y, dosyalar: [] })) }));
  expect(s.tamam && s.rapor.sorunlar.join()).toMatch(/Taş firması tas-b/);
  expect((await bos.db.query("select 1 from stone_slabs")).rows).toEqual([]);
  // Hedefte aynı firma başka para biriminde: aynı sayı başka fiyat olurdu, fiyatlı plaka taslak girer.
  const tas = dolu.yedek.taslar![0];
  const baska = tas.currency === "EUR" ? "USD" : "EUR";
  await bos.db.query("insert into stone_companies (slug, name, currency, email) values ($1, 'Taş', $2, 'a@b.example')", [tas.slug, baska]);
  const p = await yedegiYukle(bos.sb, dolu.zip);
  expect(p.tamam && p.rapor.sorunlar.join()).toMatch(new RegExp(`hedefte para birimi ${baska}, yedekte ${tas.currency}`));
  expect((await bos.db.query("select status from stone_slabs where m2_cents is not null")).rows).toEqual([{ status: "draft" }]);
  await bos.db.close();
}, 60_000);

/** Kaynak yedeğin 3D ürünü değiştirilmiş hâli, dosyasız. */
const degisik = (is: (u: Yedek["firmalar"][number]["urunler"][number]) => void) => {
  const y = structuredClone(dolu.yedek);
  is(y.firmalar[0].urunler.find((x) => x.slug === "alfa-3d")!);
  return zipSync({ "yedek.json": new TextEncoder().encode(JSON.stringify({ ...y, dosyalar: [] })) });
};
const uc3dHedef = async () =>
  (await hedef.db.query("select p.status, p.model_3d_url is not null as model, (select count(*)::int from assets_3d a where a.product_id = p.id) as asset, (select glb_path from model_drafts t where t.product_id = p.id) as taslak, (select count(*)::int from model_approvals o where o.product_id = p.id) as onay from products p where slug = 'alfa-3d'")).rows[0];

it("3D: onaylar asıl tarihiyle döner, bekleyen taslak yayına çıkmaz ve yalnızca özel kovadadır", async () => {
  await yedegiYukle(hedef.sb, dolu.zip);
  expect(await uc3dHedef()).toEqual({ status: "published", model: true, asset: 1, taslak: "alfa/3d/eeeeeeeeeeee-yeni.glb", onay: 2 });
  expect([...hedef.depo.keys()].filter((x) => x.includes("eeee"))).toEqual(["kaynak/alfa/3d/eeeeeeeeeeee-yeni.glb"]);
  expect((await hedef.db.query("select 1 from model_approvals where restored_at is null")).rows).toEqual([]);
  // Yedekten dönen üründe de kilit çalışır.
  await expect(hedef.db.exec("update assets_3d set glb_url = 'https://x.co/z.glb'")).rejects.toThrow(/onay/);
}, 60_000);

it("3D: onayı olmayan (eski yedek), onayı içeriğe uymayan ve TEST onaylı model yayına çıkmaz; dosyası yalnız özel kovaya girer", async () => {
  const tasi = async (zip: Uint8Array) => {
    await hedef.db.close();
    hedef = await kur("hedef");
    return yedegiYukle(hedef.sb, zip);
  };
  const dosyali = unzipSync(dolu.zip);
  dosyali["yedek.json"] = new TextEncoder().encode(JSON.stringify({ ...JSON.parse(new TextDecoder().decode(unzipSync(degisik((u) => (delete u.onaylar3d, delete u.taslak3d)))["yedek.json"])), dosyalar: dolu.yedek.dosyalar }));
  const eski = await tasi(zipSync(dosyali));
  expect(eski.tamam && eski.rapor.sorunlar.join()).toMatch(/onay bekleyen taslak olarak alındı/);
  expect(await uc3dHedef()).toEqual({ status: "draft", model: false, asset: 0, taslak: "alfa/3d/bbbbbbbbbbbb-model.glb", onay: 0 });
  // Onaysız modelin dosyası yedekte açık kovadan gelse de hedefte yalnız özel kovaya konur.
  expect([...hedef.depo.keys()].filter((x) => x.includes("bbbb"))).toEqual(["kaynak/alfa/3d/bbbbbbbbbbbb-model.glb"]);

  const uymaz = await tasi(degisik((u) => (u.onaylar3d!.at(-1)!.glb = "https://x.co/baska.glb")));
  expect(uymaz.tamam && uymaz.rapor.sorunlar.join()).toMatch(/onaylanan sürüm değil/);
  expect(await uc3dHedef()).toMatchObject({ status: "draft" });

  vi.stubEnv("UYGULAMA_ORTAMI", "canli");
  await tasi(degisik((u) => (delete u.taslak3d, (u.onaylar3d!.at(-1)!.onaylayan = "TEST — üretici onayı değildir: Ali"))));
  vi.unstubAllEnvs();
  expect(await uc3dHedef()).toMatchObject({ status: "draft", asset: 0, taslak: "alfa/3d/bbbbbbbbbbbb-model.glb" });

  // Bekleyen değişiklik yalnız parça: onaysız modelin dosyası da taslağa girer, sessizce düşmez.
  await tasi(degisik((u) => (delete u.onaylar3d, (u.taslak3d = { yol: null, sha: null, boyut: null, parcalar: [{ tag: "x", label: "X", labels: {}, sku: null }] }))));
  expect(await uc3dHedef()).toMatchObject({ taslak: "alfa/3d/bbbbbbbbbbbb-model.glb" });
}, 60_000);

it("TEST onaylı 3D sayfa TEST dışında yayınlanmaz", async () => {
  vi.stubEnv("UYGULAMA_ORTAMI", "canli");
  const y = structuredClone(dolu.yedek);
  y.firmalar[0].urunler.find((x) => x.slug === "alfa-3d")!.yalniz3d!.onaylayan = "TEST — üretici onayı değildir: Ali";
  const s = await yedegiYukle(hedef.sb, zipSync({ "yedek.json": new TextEncoder().encode(JSON.stringify({ ...y, dosyalar: [] })) }));
  vi.unstubAllEnvs();
  expect(s.tamam && s.rapor.sorunlar.join()).toMatch(/alfa-3d: TEST onaylı 3D sayfa/);
  expect((await hedef.db.query("select status from products where slug = 'alfa-3d'")).rows).toEqual([{ status: "draft" }]);
}, 60_000);

it("dosyasız yedek: hedefte olmayan her dosya tek tek yazılır; sonra dolu yedekten yalnız dosyalar tamamlanır", async () => {
  const kucuk = await yedekOlustur(a.sb, false);
  const s = await yedegiYukle(hedef.sb, kucuk.zip);
  expect(s.tamam && [...s.rapor.eksikDosyalar].sort()).toEqual(["alfa/3d/bbbbbbbbbbbb-model.glb", "alfa/3d/eeeeeeeeeeee-yeni.glb", "alfa/aaaaaaaaaaaa-kilavuz.pdf", "alfa/cccccccccccc-logo.png", "alfa/istek/T-ACXK22.pdf"]);
  // Eski sürümün dosyasız yedeğinde liste yoktur: kayıtlarda geçen adreslerden bulunur.
  const eski = await yedegiYukle(hedef.sb, zipSync({ "yedek.json": new TextEncoder().encode(JSON.stringify({ ...kucuk.yedek, dosyalar: [] })) }));
  expect(eski.tamam && eski.rapor.eksikDosyalar).toHaveLength(3);
  const d = await yedegiYukle(hedef.sb, dolu.zip);
  expect(d).toMatchObject({ tamam: true, rapor: { dosyaYeni: 5, eksikDosyalar: [], sorunlar: [] } });
}, 60_000);

it("sınırdan büyük yedek parça parça yüklenince sonuç aynıdır; hiçbir parça sınırı aşmaz, sığmayan dosya raporda yazar", async () => {
  const sinir = 3_000;
  const buyuk = new Map(a.depo);
  const buyukler = [2_000, 2_000, 2_500, 9_000].map((n, i) => [`kaynak/alfa/dddddddddd0${i}-ek.pdf`, { bayt: new TextEncoder().encode(PDF + "x".repeat(n)), tip: "application/pdf" }] as const);
  buyukler.forEach(([k, v]) => a.depo.set(k, v));
  const y = await yedekOlustur(a.sb, true);
  a.depo.clear();
  buyuk.forEach((v, k) => a.depo.set(k, v));
  const parcalar = [...parcala(y.zip, sinir)];
  expect(parcalar.length).toBeGreaterThan(3);
  expect(parcalar.map((p) => p.sira)).toEqual(parcalar.map((_, i) => i + 1));
  const eksik: string[] = [];
  for (const p of parcalar) {
    const icerik = Object.entries(unzipSync(p.zip)).filter(([ad]) => ad !== "yedek.json").reduce((t, [, b]) => t + b.length, 0);
    expect(icerik).toBeLessThanOrEqual(sinir);
    const s = await yedegiYukle(hedef.sb, p.zip);
    expect(s.tamam && s.rapor.sorunlar).toEqual([]);
    if (s.tamam) eksik.push(...s.rapor.eksikDosyalar);
  }
  expect(eksik).toEqual(["alfa/dddddddddd03-ek.pdf"]);
  const b = sade((await yedekOlustur(hedef.sb, false)).yedek);
  const beklenen = sade(y.yedek);
  beklenen.dosyalar = beklenen.dosyalar.filter((d) => !d.yol.includes("dd03"));
  expect(b).toEqual(beklenen);
}, 60_000);
