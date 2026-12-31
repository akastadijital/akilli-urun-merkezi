// Sahip: A. Tek tıkla yedek, dışa aktarma (disa-aktar.ts). Asıl kural: alınan yedek içe aktarmanın denetiminden
// (yedekDenetle) aynen geçer; bin satırı aşan tablo eksiksiz okunur; satış demosu ve geçersiz dosya yedeğe girmez;
// migration'ı uygulanmamış isteğe bağlı sütun yedeği bozmaz.
import { denetle } from "@/lib/manual/paket";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { atlananOzeti, yedekDenetle } from "./bicim";
import { yedekOlustur } from "./disa-aktar";

type Satir = Record<string, unknown>;
const YAYIN = "https://a.supabase.co/storage/v1/object/public/yayin/";

interface Kurulum {
  tablolar: Record<string, Satir[]>;
  /** Bu sütunu seçen sorgu "column does not exist" hatası alır (migration uygulanmamış). */
  eksikSutunlar?: string[];
  kovalar?: Record<string, { yol: string; tip?: string; icerik?: string }[]>;
}

function sahteDb(k: Kurulum) {
  const sayac = { sorgu: 0, indirilen: [] as string[] };
  const db = {
    from(tablo: string) {
      let sutunlar = "";
      const zincir = {
        select: (c: string) => ((sutunlar = c), zincir),
        order: () => zincir,
        range: async (bas: number, son: number) => {
          sayac.sorgu++;
          const eksik = (k.eksikSutunlar ?? []).find((s) => sutunlar.split(/,\s*/).includes(s));
          if (eksik) return { data: null, error: { message: `column ${tablo}.${eksik} does not exist` } };
          return { data: (k.tablolar[tablo] ?? []).slice(bas, son + 1), error: null };
        },
      };
      return zincir;
    },
    storage: {
      from(kova: string) {
        const dosyalar = k.kovalar?.[kova] ?? [];
        return {
          getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://a.supabase.co/storage/v1/object/public/${kova}/${yol}` } }),
          list: async (onek: string, s: { limit: number; offset: number }) => {
            const altlar = new Map<string, { name: string; id: string | null; metadata: { mimetype?: string } | null }>();
            for (const d of dosyalar) {
              if (onek && !d.yol.startsWith(`${onek}/`)) continue;
              const kalan = onek ? d.yol.slice(onek.length + 1) : d.yol;
              const [ilk, ...gerisi] = kalan.split("/");
              altlar.set(ilk, gerisi.length ? { name: ilk, id: null, metadata: null } : { name: ilk, id: "1", metadata: d.tip ? { mimetype: d.tip } : null });
            }
            const liste = [...altlar.values()].sort((a, b) => a.name.localeCompare(b.name));
            return { data: liste.slice(s.offset, s.offset + s.limit), error: null };
          },
          download: async (yol: string) => {
            const d = dosyalar.find((x) => x.yol === yol);
            sayac.indirilen.push(`${kova}/${yol}`);
            return d ? { data: new Blob([d.icerik ?? kova]), error: null } : { data: null, error: { message: "yok" } };
          },
        };
      },
    },
  };
  return { sb: db as unknown as SupabaseClient, sayac };
}

const bolum = (i: number, manual_id = "m1") => ({
  id: `c${i}`,
  manual_id,
  section_title: `Bölüm ${i}`,
  page_start: 1 + Math.floor(i / 100),
  page_end: 1 + Math.floor(i / 100),
  part_tag: null,
  is_risk: false,
  content: `Filtreyi temizleyin ve yerine takın (${i}).`,
});

const temel = (): Kurulum => ({
  tablolar: {
    companies: [{ id: "f1", slug: "firma", name: "Firma A.Ş.", logo_url: null, service_whatsapp: "905000000000", service_email: null, custom_domain: null }],
    products: [
      { id: "p1", company_id: "f1", slug: "urun-1", name: "Ürün", model: "U-1", serial_range: null, image_url: null, model_3d_url: null, status: "published", demo_until: null, target_locales: ["tr", "en"], declaration_url: `${YAYIN}firma/0123456789ab-beyan.pdf`, gtin: "00012345678905" },
      { id: "p2", company_id: "f1", slug: "demo-1", name: "Demo", model: "D-1", serial_range: null, image_url: null, model_3d_url: null, status: "draft", demo_until: "2999-01-01", target_locales: [], declaration_url: null },
    ],
    parts: [{ product_id: "p1", tag: "filtre", label: "Filtre", sku: "F-10", labels: { en: "Filter" }, stock_status: "stokta", lead_days: 2, stock_date: "2026-12-10" }],
    assets_3d: [],
    manuals: [
      { id: "m1", product_id: "p1", locale: "tr", revision: "1", published_at: "2026-12-01T00:00:00Z", pdf_url: `${YAYIN}firma/0123456789ab-kilavuz.pdf`, status: "published", created_at: "2026-11-30T00:00:00Z" },
      { id: "m2", product_id: "p2", locale: "tr", revision: "D", published_at: null, pdf_url: "", status: "draft", created_at: "2026-12-01T00:00:00Z" },
    ],
    manual_chunks: [bolum(0), bolum(1)],
    error_codes: [{ manual_id: "m1", code: "E-1", meaning: "Filtre tıkalı", cause: null, solution_steps: "Filtreyi temizleyin.", page: 1 }],
    approvals: [{ manual_id: "m1", approved_by: "Üretici A.Ş.", approved_at: "2026-12-01T00:00:00Z", note: null }],
    kurulum_taslagi: [{ firma_slug: "firma", adim: 3, veri: { a: 1 } }],
  },
});

describe("yedekOlustur", () => {
  it("kılavuz çevirisi kaynağıyla yedeklenir ve içe aktarma denetiminden geçer; başka yoldan aktarılamaz", async () => {
    const k = temel();
    k.tablolar.manuals.push({ id: "m3", product_id: "p1", locale: "ar", revision: "1", published_at: "2026-12-02", pdf_url: `${YAYIN}firma/0123456789ab-ar.pdf`, status: "published", created_at: "2026-12-02T00:00:00Z", source_locale: "tr", source_revision: "1" });
    k.tablolar.manual_chunks.push({ ...bolum(0), id: "ar0", manual_id: "m3", section_title: "تنظيف", content: "نظّف" });
    const { yedek } = await yedekOlustur(sahteDb(k).sb, false, new Date("2026-12-12T00:00:00Z"));
    const paket = yedek.firmalar[0].urunler[0].kilavuzlar.map((x) => x.paket).find((x) => (x.kilavuz.dil as string) === "ar")!;
    expect(paket.kilavuz).toMatchObject({ kaynakDil: "tr", kaynakRevizyon: "1" });
    expect(denetle(paket, { ceviri: true }).hatalar).toEqual([]);
    expect(denetle(paket).hatalar.join(" ")).toMatch(/Kılavuzu çevir/);
    expect(denetle({ ...paket, kilavuz: { ...paket.kilavuz, kaynakDil: undefined, kaynakRevizyon: undefined } }, { ceviri: true }).paket).toBeNull();
  });
  it("yedek içe aktarma denetiminden aynen geçer; satış demosu girmez; onay, hedef diller, beyan taşınır", async () => {
    const { sb } = sahteDb(temel());
    const { yedek, zip } = await yedekOlustur(sb, false, new Date("2026-12-12T00:00:00Z"));
    const d = yedekDenetle(JSON.parse(strFromU8(unzipSync(zip)["yedek.json"])));
    expect(d.hatalar).toEqual([]);
    expect(yedek.yayinOnek).toBe(YAYIN);
    const urunler = yedek.firmalar[0].urunler;
    expect(urunler.map((u) => u.slug)).toEqual(["urun-1"]);
    expect(urunler[0].hedefDiller).toEqual(["tr", "en"]);
    expect(urunler[0].beyan).toMatch(/beyan\.pdf$/);
    expect(urunler[0].gtin).toBe("00012345678905");
    expect(urunler[0].parcalar).toEqual([{ tag: "filtre", label: "Filtre", sku: "F-10", labels: { en: "Filter" }, stok: { durum: "stokta", gun: 2, tarih: "2026-12-10" } }]);
    expect(urunler[0].kilavuzlar[0].onay?.onaylayan).toBe("Üretici A.Ş.");
    expect(urunler[0].kilavuzlar[0].paket.hataKodlari[0]).toMatchObject({ kod: "E-1", cozumAdimlari: "Filtreyi temizleyin." });
    expect(yedek.taslaklar).toEqual([{ firma_slug: "firma", adim: 3, veri: { a: 1 } }]);
  });

  it("bayiler ve satış adresi yedeklenir; denetimden geçer", async () => {
    const k = temel();
    k.tablolar.dealers = [{ company_id: "f1", code: "berlin", name: "Berlin", whatsapp: null, email: "x@y.example", locale: "de", active: false }];
    k.tablolar.lead_contacts = [{ company_id: "f1", email: "satis@y.example" }];
    const { zip } = await yedekOlustur(sahteDb(k).sb, false);
    const d = yedekDenetle(JSON.parse(strFromU8(unzipSync(zip)["yedek.json"])));
    expect(d.hatalar).toEqual([]);
    expect(d.yedek!.firmalar[0]).toMatchObject({ satisEposta: "satis@y.example", bayiler: [{ kod: "berlin", ad: "Berlin", whatsapp: null, eposta: "x@y.example", dil: "de", acik: false }] });
  });

  it("seri numarası kayıtları kılavuzuyla yedeklenir; denetimden geçer; bozuk tarih reddedilir", async () => {
    const k = temel();
    k.tablolar.deliveries = [{ manual_id: "m1", serial: "U-1/7", delivered_on: "2026-12-05", customer: "Alfa GmbH" }];
    const { yedek } = await yedekOlustur(sahteDb(k).sb, false);
    const kil = yedek.firmalar[0].urunler[0].kilavuzlar[0];
    expect(kil.teslimler).toEqual([{ seri: "U-1/7", tarih: "2026-12-05", musteri: "Alfa GmbH" }]);
    expect(yedekDenetle(yedek).hatalar).toEqual([]);
    kil.teslimler![0].tarih = "dün";
    expect(yedekDenetle(yedek).hatalar.join()).toMatch(/teslim kaydı geçersiz/);
  });

  it("firmaya teslim kayıtları yedeklenir; denetimden geçer; boş içerik reddedilir", async () => {
    const k = temel();
    k.tablolar.handovers = [{ company_id: "f1", handed_at: "2026-12-30T10:00:00Z", contents: ["u · TR · r1"] }];
    const { yedek } = await yedekOlustur(sahteDb(k).sb, false);
    expect(yedek.firmalar[0].teslimler).toEqual([{ zaman: "2026-12-30T10:00:00Z", icerik: ["u · TR · r1"] }]);
    expect(yedekDenetle(yedek).hatalar).toEqual([]);
    yedek.firmalar[0].teslimler![0].icerik = [];
    expect(yedekDenetle(yedek).hatalar.join()).toMatch(/teslim kaydı geçersiz/);
  });

  const KANIT = "0b9f6c1e-0000-4000-8000-000000000001";
  it("taş showroom'u fiyatsız ve satılmış plakasıyla yedeklenir; bozuk kayıt reddedilir", async () => {
    const k = temel();
    k.tablolar.stone_companies = [{ id: "t1", slug: "tas-a", name: "Taş A", currency: "USD", whatsapp: null, email: "a@b.example", published: true }];
    k.tablolar.stone_slabs = [{ company_id: "t1", code: "p1", name_tr: "Beyaz", stock: 0, bookmatch: false, m2_cents: null, status: "archived", evidence_id: KANIT, price_evidence_id: KANIT, price_verified_on: null, stock_evidence_id: KANIT, stock_verified_on: "2026-12-01" }];
    k.tablolar.stone_evidence = [{ company_id: "t1", id: KANIT, kind: "full", informant: "Ali Veli", channel: "E-posta", stated_on: "2026-12-01", place: "Fiyat listesi, satış klasörü", created_at: "2026-12-02T00:00:00Z" }];
    const { yedek } = await yedekOlustur(sahteDb(k).sb, false);
    expect(yedek.taslar).toMatchObject([{ slug: "tas-a", published: true, plakalar: [{ code: "p1", stock: 0, bookmatch: false, m2_cents: null, status: "archived", evidence_id: KANIT, price_evidence_id: null, stock_evidence_id: KANIT }], kanitlar: [{ id: KANIT, informant: "Ali Veli", stated_on: "2026-12-01" }] }]);
    expect(yedekDenetle(yedek).hatalar).toEqual([]);
    yedek.taslar![0].kanitlar![0].id = "x";
    expect(yedekDenetle(yedek).hatalar.join()).toMatch(/Taş showroom kaydı geçersiz/);
    yedek.taslar![0].kanitlar = undefined;
    expect(yedekDenetle(yedek).hatalar).toEqual([]);
    yedek.taslar![0].plakalar[0].code = "../x";
    expect(yedekDenetle(yedek).hatalar.join()).toMatch(/Taş showroom kaydı geçersiz/);
  });

  it("bin satırı aşan kılavuz bölümleri eksiksiz ve sırasıyla okunur", async () => {
    const k = temel();
    k.tablolar.manual_chunks = Array.from({ length: 2345 }, (_, i) => bolum(i));
    const { sb } = sahteDb(k);
    const { yedek } = await yedekOlustur(sb, false);
    const parcalar = yedek.firmalar[0].urunler[0].kilavuzlar[0].paket.parcalar;
    expect(parcalar).toHaveLength(2345);
    expect(parcalar.at(-1)?.baslik).toBe("Bölüm 2344");
  });

  it("hedef dil ve beyan sütunu yoksa (migration uygulanmamış) yedek yine alınır, alanlar boş kalır", async () => {
    const { sb } = sahteDb({ ...temel(), eksikSutunlar: ["target_locales", "declaration_url", "gtin"] });
    const { yedek } = await yedekOlustur(sb, false);
    const u = yedek.firmalar[0].urunler[0];
    expect(u.gtin).toBeUndefined();
    expect(u.hedefDiller).toBeUndefined();
    expect(u.beyan).toBeUndefined();
    expect(yedekDenetle(JSON.parse(JSON.stringify(yedek))).hatalar).toEqual([]);
  });

  it("zorunlu tablo okunamazsa yarım yedek vermez, hata fırlatır", async () => {
    const { sb } = sahteDb({ ...temel(), eksikSutunlar: ["content"] });
    await expect(yedekOlustur(sb, false)).rejects.toBeTruthy();
  });

  it("dosyalar: alt klasörler gezilir, asıl özel kovadan indirilir, geçersiz yol/tür atlanır; dosyasız seçenekte hiç indirilmez", async () => {
    const t = temel();
    const istek = (no: string, closed_at: string | null) => ({ no, company_id: "f1", product_id: null, kind: "istek", note: "Yeni revizyon", file_path: `firma/istek/${no}.pdf`, created_at: "2020-01-01T00:00:00Z", closed_at });
    t.tablolar.requests = [istek("T-ACXK22", null), istek("T-ESKYYY", "2020-02-01T00:00:00Z")];
    const k: Kurulum = {
      ...t,
      kovalar: {
        kaynak: [
          { yol: "firma/0123456789ab-kilavuz.pdf", tip: "application/pdf", icerik: "asil" },
          { yol: "firma/0123456789ab-betik.html", tip: "text/html" },
          { yol: "firma/istek/T-ACXK22.pdf", tip: "application/pdf", icerik: "istek" },
          // Süresi dolmuş ve kaydı olmayan istek eki yedeğe girmez.
          { yol: "firma/istek/T-ESKYYY.pdf", tip: "application/pdf", icerik: "eski" },
          { yol: "firma/istek/T-KAYTSZ.pdf", tip: "application/pdf", icerik: "sahipsiz" },
        ],
        yayin: [
          { yol: "firma/0123456789ab-kilavuz.pdf", tip: "application/pdf", icerik: "kopya" },
          { yol: "firma/0123456789ab-beyan.pdf", icerik: "beyan" },
          { yol: "../kacak.pdf", tip: "application/pdf" },
          { yol: "firma/3d/0123456789ab-model.glb", tip: "model/gltf-binary", icerik: "glTF" },
          { yol: "firma/3d/0123456789ab-model.exe", tip: "model/gltf-binary" },
        ],
      },
    };
    const dosyasiz = sahteDb(k);
    const liste = await yedekOlustur(dosyasiz.sb, false);
    // İçerik girmez, liste girer: geri yüklemede eksikler tek tek yazılabilsin.
    expect(liste.yedek.dosyalar.map((x) => x.yol).sort()).toEqual(["firma/0123456789ab-beyan.pdf", "firma/0123456789ab-kilavuz.pdf", "firma/3d/0123456789ab-model.glb", "firma/istek/T-ACXK22.pdf"]);
    expect(Object.keys(unzipSync(liste.zip))).toEqual(["yedek.json"]);
    expect(dosyasiz.sayac.indirilen).toEqual([]);

    const { sb, sayac } = sahteDb(k);
    const { yedek, zip, atlanan } = await yedekOlustur(sb, true);
    const z = unzipSync(zip);
    expect(strFromU8(z["dosyalar/firma/0123456789ab-kilavuz.pdf"])).toBe("asil");
    expect(strFromU8(z["dosyalar/firma/0123456789ab-beyan.pdf"])).toBe("beyan");
    expect(yedek.dosyalar.find((d) => d.yol.endsWith("kilavuz.pdf"))?.kovalar).toEqual(["kaynak", "yayin"]);
    expect(sayac.indirilen).not.toContain("yayin/firma/0123456789ab-kilavuz.pdf");
    expect(strFromU8(z["dosyalar/firma/istek/T-ACXK22.pdf"])).toBe("istek");
    expect(atlananOzeti(atlanan)).toMatch(/^3 dosyanın adı ya da türü tanınmıyor \(kaynak\/firma\/0123456789ab-betik\.html, /);
    expect(atlanan.map((a) => a.yol).sort()).toEqual(["kaynak/firma/0123456789ab-betik.html", "yayin/../kacak.pdf", "yayin/firma/3d/0123456789ab-model.exe"]);
    expect(strFromU8(z["dosyalar/firma/3d/0123456789ab-model.glb"])).toBe("glTF");
    expect(Object.keys(z).some((a) => a.includes("betik") || a.includes("kacak"))).toBe(false);
    expect(yedekDenetle(JSON.parse(strFromU8(z["yedek.json"]))).hatalar).toEqual([]);
  });
});
