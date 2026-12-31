// Tek tıkla yedek: veritabanı + Storage'ı okuyup zip'e koyar (yalnızca sunucu, servis rolü).
import { zipSync } from "fflate";
import { parcaCevirileri } from "@/lib/parca";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Paket } from "@/lib/manual/paket";
import { tumunuOku } from "@/modules/kurulum/oku";
import {
  ISTEK_YOLU,
  KOVALAR,
  suresiGecenleriAt,
  TAS_KANIT_ALANLARI,
  TAS_PLAKA_ALANLARI,
  TAS_PLAKA_KANITLARI,
  YEDEK_BICIMI,
  yedeklenir,
  YEDEK_SURUMU,
  type Atlanan,
  type Kova,
  type Yedek,
  type YedekDosya,
  type YedekFirma,
  type YedekTalep,
  type YedekTasFirmasi,
  type YedekKilavuz,
  type YedekUrun,
} from "./bicim";

type Satir = Record<string, unknown>;
const s = (v: unknown): string => (typeof v === "string" ? v : "");
const sn = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** Tablonun tamamını (sayfa sayfa, kararlı sıra) okur. */
function oku(sb: SupabaseClient, tablo: string, sutunlar: string, sira: string[]): Promise<Satir[]> {
  return tumunuOku<Satir>((bas, son) => {
    let q = sb.from(tablo).select(sutunlar);
    for (const k of sira) q = q.order(k);
    return q.range(bas, son) as unknown as PromiseLike<{ data: Satir[] | null; error: unknown }>;
  });
}

const grupla = <T extends Satir>(satirlar: T[], anahtar: string): Map<string, T[]> => {
  const m = new Map<string, T[]>();
  for (const r of satirlar) {
    const k = s(r[anahtar]);
    const l = m.get(k);
    if (l) l.push(r);
    else m.set(k, [r]);
  }
  return m;
};

/**
 * products.target_locales ayrı okunur: migration (20261213090000_core_hedef_pazar) uygulanmamış bir ortamda
 * yedek yine alınabilsin (masaüstü uygulaması migration'dan önce güncellenebilir). Okunamazsa alan yedeğe girmez.
 */
async function hedefDilleri(sb: SupabaseClient): Promise<Map<string, string[]>> {
  try {
    const r = await oku(sb, "products", "id, target_locales", ["slug"]);
    return new Map(
      r.map((x) => [
        s(x.id),
        Array.isArray(x.target_locales) ? (x.target_locales as unknown[]).filter((d): d is string => typeof d === "string") : [],
      ]),
    );
  } catch {
    return new Map();
  }
}

/** parts.labels ve stok: ayrı okunur (core_parca_bilgisi uygulanmamış ortamda yedek yine alınır). */
async function parcaEkleri(sb: SupabaseClient): Promise<Map<string, Pick<Yedek["firmalar"][number]["urunler"][number]["parcalar"][number], "labels" | "stok">>> {
  try {
    const r = await oku(sb, "parts", "product_id, tag, labels, stock_status, lead_days, stock_date", ["product_id", "tag"]);
    return new Map(
      r.map((x) => {
        const labels = parcaCevirileri(x.labels);
        return [
          `${s(x.product_id)}/${s(x.tag)}`,
          {
            ...(Object.keys(labels).length ? { labels } : {}),
            ...(x.stock_status && x.stock_date
              ? { stok: { durum: s(x.stock_status), gun: typeof x.lead_days === "number" ? x.lead_days : null, tarih: s(x.stock_date) } }
              : {}),
          },
        ];
      }),
    );
  } catch {
    return new Map();
  }
}

/** products.declaration_url: hedefDilleri gibi ayrı okunur (core_uygunluk_beyani uygulanmamış ortamda yedek yine alınır). */
async function beyanlar(sb: SupabaseClient): Promise<Map<string, string>> {
  try {
    const r = await oku(sb, "products", "id, declaration_url", ["slug"]);
    return new Map(r.filter((x) => typeof x.declaration_url === "string").map((x) => [s(x.id), x.declaration_url as string]));
  } catch {
    return new Map();
  }
}

/** products.gtin: aynı kural (core_gtin uygulanmamış ortamda yedek yine alınır). */
async function gtinler(sb: SupabaseClient): Promise<Map<string, string>> {
  try {
    const r = await oku(sb, "products", "id, gtin", ["slug"]);
    return new Map(r.filter((x) => typeof x.gtin === "string").map((x) => [s(x.id), x.gtin as string]));
  } catch {
    return new Map();
  }
}

/** Bayiler ve satış adresi (core_bayi_ilgi uygulanmamış ortamda yedek yine alınır). */
async function bayileri(sb: SupabaseClient): Promise<(firmaId: string) => Pick<YedekFirma, "bayiler" | "satisEposta">> {
  try {
    const [d, a] = await Promise.all([
      oku(sb, "dealers", "company_id, code, name, whatsapp, email, locale, active", ["company_id", "code"]),
      oku(sb, "lead_contacts", "company_id, email", ["company_id"]),
    ]);
    const firma = grupla(d, "company_id");
    const adres = new Map(a.map((x) => [s(x.company_id), sn(x.email)]));
    return (id) => ({
      satisEposta: adres.get(id) ?? null,
      bayiler: (firma.get(id) ?? []).map((b) => ({ kod: s(b.code), ad: s(b.name), whatsapp: sn(b.whatsapp), eposta: sn(b.email), dil: s(b.locale), acik: b.active === true })),
    });
  } catch (e) {
    // Yalnızca tablo yoksa; başka hata yedeği durdurur (eksik yedek sessizce verilmesin).
    if (!["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) throw e;
    return () => ({});
  }
}

/** Seri numarası kayıtları, kılavuza göre (core_teslim_kaydi uygulanmamış ortamda yedek yine alınır). */
async function teslimleri(sb: SupabaseClient): Promise<Map<string, NonNullable<YedekKilavuz["teslimler"]>>> {
  try {
    const r = grupla(await oku(sb, "deliveries", "manual_id, serial, delivered_on, customer", ["manual_id", "serial_key"]), "manual_id");
    return new Map([...r].map(([id, l]) => [id, l.map((x) => ({ seri: s(x.serial), tarih: s(x.delivered_on), musteri: sn(x.customer) }))]));
  } catch (e) {
    // Yalnızca tablo yoksa; başka hata yedeği durdurur (eksik yedek sessizce verilmesin).
    if (!["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) throw e;
    return new Map();
  }
}

/** Firmaya teslim kayıtları (core_firma_teslimi uygulanmamış ortamda yedek yine alınır). */
async function firmaTeslimleri(sb: SupabaseClient): Promise<Map<string, NonNullable<YedekFirma["teslimler"]>>> {
  try {
    const r = grupla(await oku(sb, "handovers", "company_id, handed_at, contents", ["company_id", "handed_at"]), "company_id");
    return new Map([...r].map(([id, l]) => [id, l.map((x) => ({ zaman: s(x.handed_at), icerik: (x.contents as string[]) ?? [] }))]));
  } catch (e) {
    // Yalnızca tablo yoksa; başka hata yedeği durdurur (eksik yedek sessizce verilmesin).
    if (!["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) throw e;
    return new Map();
  }
}

type Uc3dEki = Pick<YedekUrun, "onaylar3d" | "taslak3d">;
/** 3D onayları ve onay bekleyen taslak, ürüne göre (core_3d_onay uygulanmamış ortamda boş). */
async function uc3dEkleri(sb: SupabaseClient): Promise<Map<string, Uc3dEki>> {
  const m = new Map<string, Uc3dEki>();
  const al = (x: Record<string, unknown>) => {
    const k = s(x.product_id);
    if (!m.has(k)) m.set(k, {});
    return m.get(k)!;
  };
  try {
    const [onaylar, taslaklar] = await Promise.all([
      oku(sb, "model_approvals", "*", ["seq"]),
      oku(sb, "model_drafts", "*", ["product_id"]),
    ]);
    for (const x of onaylar) {
      const u = al(x);
      (u.onaylar3d ??= []).push({
        glb: s(x.glb_url),
        usdz: sn(x.usdz_url),
        sha: s(x.glb_sha256),
        boyut: typeof x.size_bytes === "number" ? x.size_bytes : null,
        parcalar: x.parts as unknown[],
        olcu: x.dimensions as Record<string, unknown>,
        onaylayan: s(x.approved_by),
        not: s(x.note),
        tarih: s(x.approved_at),
      });
    }
    for (const x of taslaklar)
      al(x).taslak3d = { yol: sn(x.glb_path), sha: sn(x.glb_sha256), boyut: typeof x.size_bytes === "number" ? x.size_bytes : null, parcalar: (x.parts as unknown[] | null) ?? null };
    return m;
  } catch (e) {
    if (!["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) throw e;
    return new Map();
  }
}

/** Yalnız 3D yayın onayları, ürüne göre (core_yalniz_3d uygulanmamış ortamda yedek yine alınır). */
async function onaylar3d(sb: SupabaseClient): Promise<Map<string, NonNullable<YedekUrun["yalniz3d"]>>> {
  try {
    // Bütün sütunlar: note (core_onay_kaniti) uygulanmamış ortamda yoktur.
    const r = await oku(sb, "showroom_approvals", "*", ["product_id"]);
    return new Map(r.map((x) => [s(x.product_id), { onaylayan: s(x.approved_by), not: sn(x.note), tarih: s(x.approved_at) }]));
  } catch (e) {
    if (!["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) throw e;
    return new Map();
  }
}

/** Talepler, firmaya göre (core_talepler uygulanmamış ortamda yedek yine alınır). `urun` burada ürün kimliğidir. */
async function talepleri(sb: SupabaseClient): Promise<Map<string, YedekTalep[]>> {
  try {
    const r = grupla(await oku(sb, "requests", "no, company_id, product_id, kind, part_tag, error_code, note, file_path, country, locale, created_at, closed_at", ["company_id", "no"]), "company_id");
    return new Map(
      [...r].map(([id, l]) => [
        id,
        l.map((x) => ({ no: s(x.no), tur: s(x.kind), urun: sn(x.product_id), parca: sn(x.part_tag), kod: sn(x.error_code), not: sn(x.note), dosya: sn(x.file_path), ulke: sn(x.country), dil: sn(x.locale), acilis: s(x.created_at), kapanis: sn(x.closed_at) })),
      ]),
    );
  } catch (e) {
    if (!["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) throw e;
    return new Map();
  }
}

/** İhracatçı kanıtları; core_tas_kanit_olcum uygulanmamış ortamda null (yedek yine alınır). */
async function tasKanitlari(sb: SupabaseClient): Promise<Satir[] | null> {
  try {
    return await oku(sb, "stone_evidence", `company_id, ${TAS_KANIT_ALANLARI.join(", ")}`, ["company_id", "created_at", "id"]);
  } catch (e) {
    if (!["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) throw e;
    return null;
  }
}

/** Tarihi düşmüş değerin eski kanıtı alınmaz: geri yüklemede kanıtın günü yeniden "doğrulama tarihi" olurdu. */
const plakaYedegi = (r: Satir, sutunlar: string[]) =>
  Object.fromEntries(
    sutunlar.map((a) => [a, (a === "price_evidence_id" && !r.price_verified_on) || (a === "stock_evidence_id" && !r.stock_verified_on) ? null : (r[a] ?? null)]),
  ) as YedekTasFirmasi["plakalar"][number];

/** Taş showroom'u (core_tas_showroom uygulanmamış ortamda yedek yine alınır). */
async function tasFirmalari(sb: SupabaseClient): Promise<YedekTasFirmasi[]> {
  try {
    const k = await tasKanitlari(sb);
    const sutunlar = [...TAS_PLAKA_ALANLARI, ...(k ? TAS_PLAKA_KANITLARI : [])];
    const kanit = grupla(k ?? [], "company_id");
    const [f, p] = await Promise.all([
      oku(sb, "stone_companies", "id, slug, name, currency, whatsapp, email, published", ["slug"]),
      oku(sb, "stone_slabs", `company_id, ${sutunlar.join(", ")}${k ? ", price_verified_on, stock_verified_on" : ""}`, ["company_id", "code"]),
    ]);
    const plaka = grupla(p, "company_id");
    return f.map((x) => ({
      slug: s(x.slug),
      name: s(x.name),
      currency: s(x.currency),
      whatsapp: sn(x.whatsapp),
      email: sn(x.email),
      published: x.published === true,
      plakalar: (plaka.get(s(x.id)) ?? []).map((r) => plakaYedegi(r, sutunlar)),
      ...(kanit.has(s(x.id)) ? { kanitlar: kanit.get(s(x.id))!.map((r) => Object.fromEntries(TAS_KANIT_ALANLARI.map((a) => [a, r[a] ?? null])) as NonNullable<YedekTasFirmasi["kanitlar"]>[number]) } : {}),
    }));
  } catch (e) {
    // Yalnızca tablo yoksa; başka hata yedeği durdurur (eksik yedek sessizce verilmesin).
    if (!["42P01", "PGRST205"].includes((e as { code?: string }).code ?? "")) throw e;
    return [];
  }
}

/** Açık `yayin` kovasının adres öneki (sonu `/`). */
export function yayinOnegi(sb: SupabaseClient): string {
  const adres = sb.storage.from("yayin").getPublicUrl("x").data.publicUrl;
  return adres.slice(0, adres.length - 1);
}

/** Veritabanı kısmı: firmalar → ürünler → kılavuzlar (+ onaylar), taslaklar. Dosya listesi ayrı. */
export async function veritabaniYedegi(
  sb: SupabaseClient,
): Promise<Omit<Yedek, "dosyalar" | "olusturma" | "yayinOnek" | "bicim" | "surum">> {
  const [onay3d, talep, taslar, firmaTeslim, teslim, bayi, hedef, beyan, gtin, parcaEk, [firmalar, urunler, parcalar, varliklar, kilavuzlar, bolumler, kodlar, onaylar, taslaklar]] = await Promise.all([
    onaylar3d(sb),
    talepleri(sb),
    tasFirmalari(sb),
    firmaTeslimleri(sb),
    teslimleri(sb),
    bayileri(sb),
    hedefDilleri(sb),
    beyanlar(sb),
    gtinler(sb),
    parcaEkleri(sb),
    Promise.all([
    oku(sb, "companies", "id, slug, name, logo_url, service_whatsapp, service_email, custom_domain", ["slug"]),
    oku(
      sb,
      "products",
      "id, company_id, slug, name, model, serial_range, image_url, model_3d_url, status, demo_until",
      ["slug"],
    ),
    oku(sb, "parts", "product_id, tag, label, sku", ["product_id", "tag"]),
    oku(sb, "assets_3d", "product_id, glb_url, usdz_url, size_bytes", ["product_id", "created_at", "id"]),
    oku(sb, "manuals", "id, product_id, locale, revision, published_at, pdf_url, status, created_at, source_locale, source_revision", [
      "product_id",
      "locale",
      "revision",
    ]),
    oku(sb, "manual_chunks", "id, manual_id, section_title, page_start, page_end, part_tag, is_risk, content", [
      "manual_id",
      "page_start",
      "ord",
    ]),
    oku(sb, "error_codes", "manual_id, code, meaning, cause, solution_steps, page", ["manual_id", "code"]),
    // Bütün sütunlar: request_id (core_onay_veritabani) uygulanmamış ortamda yoktur, yedek yine alınır.
    oku(sb, "approvals", "*", ["manual_id", "approved_at"]),
    oku(sb, "kurulum_taslagi", "firma_slug, adim, veri", ["firma_slug"]),
    ]),
  ]);

  const uc3d = await uc3dEkleri(sb);
  const urunFirma = grupla(urunler, "company_id");
  const urunParca = grupla(parcalar, "product_id");
  const urunVarlik = grupla(varliklar, "product_id");
  const urunKilavuz = grupla(kilavuzlar, "product_id");
  const kilavuzBolum = grupla(bolumler, "manual_id");
  const kilavuzKod = grupla(kodlar, "manual_id");
  const kilavuzOnay = grupla(onaylar, "manual_id");

  // Satış demosunun talebi ürünüyle birlikte dışarıda kalır.
  const urunAdresi = new Map(urunler.filter((u) => u.demo_until == null).map((u) => [s(u.id), s(u.slug)]));

  const cikti: YedekFirma[] = firmalar.map((f) => {
    const firmaSlug = s(f.slug);
    const firmaAd = s(f.name);
    const urunListesi: YedekUrun[] = (urunFirma.get(s(f.id)) ?? [])
      // Süreli satış demosu yedeğe girmez.
      .filter((u) => u.demo_until == null)
      .map((u) => {
        const kil: YedekKilavuz[] = (urunKilavuz.get(s(u.id)) ?? []).map((k) => {
          const durum = s(k.status) as YedekKilavuz["durum"];
          const ilkOnay = (kilavuzOnay.get(s(k.id)) ?? [])[0];
          const paket: Paket = {
            surum: 1,
            firma: { slug: firmaSlug, ad: firmaAd },
            urun: {
              slug: s(u.slug),
              ad: s(u.name),
              model: s(u.model),
              ...(sn(u.serial_range) ? { seriAraligi: s(u.serial_range) } : {}),
            },
            kilavuz: {
              dil: s(k.locale) as Paket["kilavuz"]["dil"],
              revizyon: s(k.revision),
              yayinTarihi: sn(k.published_at) ?? s(k.created_at).slice(0, 10),
              pdfUrl: s(k.pdf_url),
              ...(sn(k.source_locale) ? { kaynakDil: s(k.source_locale) as Paket["kilavuz"]["dil"], kaynakRevizyon: s(k.source_revision) } : {}),
            },
            parcalar: (kilavuzBolum.get(s(k.id)) ?? []).map((b) => ({
              baslik: s(b.section_title),
              sayfaBaslangic: Number(b.page_start),
              sayfaBitis: Number(b.page_end),
              metin: s(b.content),
              parcaEtiketi: sn(b.part_tag),
              risk: b.is_risk === true,
            })),
            hataKodlari: (kilavuzKod.get(s(k.id)) ?? []).map((h) => ({
              kod: s(h.code),
              anlam: s(h.meaning),
              ...(sn(h.cause) ? { olasiNeden: s(h.cause) } : {}),
              ...(sn(h.solution_steps) ? { cozumAdimlari: s(h.solution_steps) } : {}),
              sayfa: Number(h.page),
            })),
          };
          return {
            durum,
            onay: ilkOnay
              ? { onaylayan: s(ilkOnay.approved_by), not: sn(ilkOnay.note), tarih: s(ilkOnay.approved_at), ...(ilkOnay.request_id ? { baglanti: true } : {}) }
              : null,
            paket,
            ...(teslim.has(s(k.id)) ? { teslimler: teslim.get(s(k.id)) } : {}),
          };
        });
        return {
          slug: s(u.slug),
          ad: s(u.name),
          model: s(u.model),
          seriAraligi: sn(u.serial_range),
          gorsel: sn(u.image_url),
          model3d: sn(u.model_3d_url),
          ...((hedef.get(s(u.id)) ?? []).length > 0 ? { hedefDiller: hedef.get(s(u.id)) } : {}),
          ...(beyan.has(s(u.id)) ? { beyan: beyan.get(s(u.id)) } : {}),
          ...(gtin.has(s(u.id)) ? { gtin: gtin.get(s(u.id)) } : {}),
          durum: s(u.status) as YedekUrun["durum"],
          parcalar: (urunParca.get(s(u.id)) ?? []).map((p) => ({ tag: s(p.tag), label: s(p.label), sku: sn(p.sku), ...parcaEk.get(`${s(u.id)}/${s(p.tag)}`) })),
          varliklar3d: (urunVarlik.get(s(u.id)) ?? []).map((v) => ({
            glb_url: s(v.glb_url),
            usdz_url: sn(v.usdz_url),
            size_bytes: typeof v.size_bytes === "number" ? v.size_bytes : null,
          })),
          kilavuzlar: kil,
          ...(onay3d.has(s(u.id)) ? { yalniz3d: onay3d.get(s(u.id)) } : {}),
          ...uc3d.get(s(u.id)),
        };
      });
    return {
      slug: firmaSlug,
      ad: firmaAd,
      logo: sn(f.logo_url),
      whatsapp: sn(f.service_whatsapp),
      eposta: sn(f.service_email),
      alanAdi: sn(f.custom_domain),
      ...bayi(s(f.id)),
      ...(firmaTeslim.has(s(f.id)) ? { teslimler: firmaTeslim.get(s(f.id)) } : {}),
      ...(talep.has(s(f.id))
        ? { talepler: talep.get(s(f.id))!.filter((t) => !t.urun || urunAdresi.has(t.urun)).map((t) => ({ ...t, urun: t.urun ? urunAdresi.get(t.urun)! : null })) }
        : {}),
      urunler: urunListesi,
    };
  });

  return {
    ...(taslar.length ? { taslar } : {}),
    firmalar: cikti,
    taslaklar: taslaklar.map((t) => ({ firma_slug: s(t.firma_slug), adim: Number(t.adim), veri: t.veri })),
  };
}

const UZANTI_TIPI: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  glb: "model/gltf-binary",
};

/** Bir kovadaki bütün dosyaların yolu (alt klasörler dahil). */
export async function kovaYollari(sb: SupabaseClient, kova: Kova): Promise<{ yol: string; tip: string; boyut: number }[]> {
  const sonuc: { yol: string; tip: string; boyut: number }[] = [];
  const kuyruk: string[] = [""];
  while (kuyruk.length) {
    const onek = kuyruk.pop() as string;
    for (let bas = 0; ; bas += 100) {
      const r = await sb.storage
        .from(kova)
        .list(onek, { limit: 100, offset: bas, sortBy: { column: "name", order: "asc" } });
      if (r.error) throw r.error;
      const liste = r.data ?? [];
      for (const o of liste) {
        const yol = onek ? `${onek}/${o.name}` : o.name;
        if (o.id === null)
          kuyruk.push(yol); // klasör
        else {
          const uzanti = o.name.split(".").pop()?.toLowerCase() ?? "";
          const m = o.metadata as { mimetype?: string; size?: number } | null;
          sonuc.push({ yol, tip: m?.mimetype ?? UZANTI_TIPI[uzanti] ?? "", boyut: m?.size ?? 0 });
        }
      }
      if (liste.length < 100) break;
    }
  }
  return sonuc;
}

export interface YedekCikti {
  zip: Uint8Array;
  yedek: Yedek;
  atlanan: Atlanan[];
}

/** Bütün veriyi zip'e koyar. `dosyalarla=false` ise dosyaların yalnızca listesi girer (küçük zip). */
export async function yedekOlustur(sb: SupabaseClient, dosyalarla: boolean, an = new Date()): Promise<YedekCikti> {
  const ham: Yedek = { bicim: YEDEK_BICIMI, surum: YEDEK_SURUMU, olusturma: an.toISOString(), yayinOnek: yayinOnegi(sb), ...(await veritabaniYedegi(sb)), dosyalar: [] };
  // Saklama süresi dolan talep silinmeyi beklerken yedeğe yeniden girmez.
  const veri = suresiGecenleriAt(ham, an);
  const istekEkleri = new Set(veri.firmalar.flatMap((f) => (f.talepler ?? []).map((t) => t.dosya)));
  const dosyaBaytlari: Record<string, Uint8Array> = {};
  const dosyalar: YedekDosya[] = [];
  const atlanan: Atlanan[] = [];

  const harita = new Map<string, YedekDosya>();
  for (const kova of KOVALAR) {
    for (const { yol, tip, boyut } of await kovaYollari(sb, kova)) {
      // Kaydı olmayan (ya da süresi dolan) istek eki: sunucu siler (src/modules/talep/saklama.ts), yedekte taşınmaz.
      if (ISTEK_YOLU.test(yol) && !istekEkleri.has(yol)) continue;
      // İçeri alırken de geçerli sayılacak dosyalar: yükleme yolu biçimi ve izinli tür.
      if (!yedeklenir(yol, tip)) {
        atlanan.push({ yol: `${kova}/${yol}`, neden: "tanınmıyor" });
        continue;
      }
      const var_ = harita.get(yol);
      if (var_) var_.kovalar.push(kova);
      else harita.set(yol, { yol, kovalar: [kova], tip, boyut });
    }
  }
  for (const d of harita.values()) {
    if (dosyalarla) {
      // Özel asıl (kaynak) önce; yoksa açık kopya.
      const indir = await sb.storage.from(d.kovalar.includes("kaynak") ? "kaynak" : "yayin").download(d.yol);
      if (indir.error || !indir.data) {
        atlanan.push({ yol: d.yol, neden: "okunamadı" });
        continue;
      }
      const baytlar = new Uint8Array(await indir.data.arrayBuffer());
      d.boyut = baytlar.byteLength;
      dosyaBaytlari[`dosyalar/${d.yol}`] = baytlar;
    }
    dosyalar.push(d);
  }

  const yedek: Yedek = {
    ...veri,
    dosyalar,
    ...(atlanan.length ? { atlanan } : {}),
  };
  const zip = zipSync(
    { "yedek.json": new TextEncoder().encode(JSON.stringify(yedek)), ...dosyaBaytlari },
    // PDF/PNG zaten sıkıştırılmış; yalnızca JSON için sıkıştırma anlamlı, ama tek düzey yeter.
    { level: 6 },
  );
  return { zip, yedek, atlanan };
}
