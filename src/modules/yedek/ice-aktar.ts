// Tek tıkla yedek: zip'i okuyup hedef ortama BİRLEŞTİRİR (yalnızca sunucu, servis rolü).
// İlke: var olana dokunmaz, eksik olanı ekler. Yayındaki kılavuz asla ezilmez; onay kilidi korunur
// (kılavuzlar kilavuz_aktar / kilavuz_yayinla ile girer, yayın yalnızca yedekteki onay kaydıyla).
import { unzipSync } from "fflate";
import type { SupabaseClient } from "@supabase/supabase-js";
import { icerikDenetle } from "@/modules/kurulum/dosya";
import { GLB_YOLU } from "@/lib/glb-yolu";
import { testOnayiMi } from "@/lib/test-onayi";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { denetle } from "@/lib/manual/paket";
import { kovaYollari, yayinOnegi } from "./disa-aktar";
import {
  adresleriCevir,
  adresYollari,
  KOVALAR,
  onayliKilavuzVar,
  suresiGecenleriAt,
  bosRapor,
  asilOnay,
  kilavuzSirasi,
  TAS_KANIT_ALANLARI,
  TAS_PLAKA_ALANLARI,
  TAS_PLAKA_KANITLARI,
  yedekDenetle,
  type HedefYayinli,
  type Rapor,
  type Yedek,
  type YedekFirma,
  type YedekKilavuz,
  type YedekUrun,
} from "./bicim";

export const ZIP_SINIRI = 60 * 1024 * 1024;
const ACILMIS_SINIR = 400 * 1024 * 1024;
const DOSYA_SINIRI = 50 * 1024 * 1024;
const SORUN_SINIRI = 30;

type Satir = Record<string, unknown>;
const hataMetni = (e: unknown): string => {
  const m = (e as { message?: unknown } | null)?.message;
  return typeof m === "string" && m ? m : "bilinmeyen hata";
};

/**
 * asil_tarih'i tanımayan (eski) veritabanında onaylı kılavuz alınmaz: yarım kalan taslak, sonraki yüklemede "zaten var" sayılırdı.
 * Geçersiz ürün adıyla yoklanır: yeni fonksiyon "urunSlug geçersiz" der, hiçbir şey yazılmaz.
 */
async function onayFonksiyonuEksik(sb: SupabaseClient, y: Yedek): Promise<string | null> {
  if (onayliKilavuzVar(y)) {
    const r = await sb.rpc("kilavuz_yayinla", { urun: "-", dil: "", revizyon: "", onaylayan: "", not_: null, asil_tarih: y.olusturma });
    if (r.error?.code === "PGRST202") return "20270107090000_core_onay_veritabani";
  }
  // 3D onayını tanımayan veritabanında model onaysız yayına çıkardı.
  if (y.firmalar.some((f) => f.urunler.some((u) => u.model3d || u.varliklar3d.length > 0 || u.taslak3d))) {
    const r = await sb.from("model_drafts").select("product_id").limit(1);
    if (["42P01", "PGRST205"].includes((r.error as { code?: string } | null)?.code ?? "")) return "20270109090000_core_3d_onay";
  }
  return null;
}

/**
 * Yedekteki 3D modelin hedefteki yeri: üretici onayı olan model olduğu gibi,
 * onaysız model (onay kuralından önce yayınlanmış olsa da) yalnızca onay bekleyen taslak olarak girer. TEST onayı TEST dışında onay sayılmaz.
 */
function uc3dKarari(u: YedekUrun) {
  const asset = u.varliklar3d.at(-1) ?? (u.model3d ? { glb_url: u.model3d, usdz_url: null, size_bytes: null } : null);
  const onaylar = (u.onaylar3d ?? []).filter((o) => ortamBilgisi().ortam === "TEST" || !testOnayiMi(o.onaylayan, o.not));
  const sonGecerli = onaylar.length > 0 && onaylar.at(-1) === u.onaylar3d!.at(-1);
  return { asset, onaylar, canli: asset !== null && sonGecerli };
}

/** Modelin taslak kaydı: yedekte onay bekleyen değişiklik varsa o, yoksa yayına alınmayan modelin kendisi. */
async function taslak3dEkle(sb: SupabaseClient, urunId: string, u: YedekUrun, asset: { glb_url: string; size_bytes: number | null } | null, r: Rapor) {
  const onek = yayinOnegi(sb);
  const yol = asset?.glb_url.startsWith(onek) ? asset.glb_url.slice(onek.length) : null;
  if (asset && !(yol && GLB_YOLU.test(yol)) && !u.taslak3d) return sorun(r, `${u.slug}: 3D modelin üretici onayı yok ve dosyası bizim depomuzda değil; alınmadı.`);
  // Bekleyen değişiklik yalnız parçaysa yayına alınmayan modelin dosyası da taslağa girer.
  const t = u.taslak3d?.yol || !yol ? u.taslak3d : { yol, sha: null, boyut: asset!.size_bytes, parcalar: u.taslak3d?.parcalar ?? null };
  if (!t) return;
  const e = await sb.from("model_drafts").insert({ product_id: urunId, glb_path: t.yol, glb_sha256: t.sha, size_bytes: t.boyut, parts: t.parcalar });
  if (e.error) sorun(r, `${u.slug}: 3D taslağı yazılamadı (${e.error.message}).`);
  else if (asset) sorun(r, `${u.slug}: 3D modelin üretici onayı yok; onay bekleyen taslak olarak alındı.`);
}

/** Zip'i açar; yedek.json'u ve dosyaları döndürür. Hatalı/bomba zip için Türkçe neden. */
export function zipAc(
  baytlar: Uint8Array,
): { ok: true; json: string; dosyalar: Map<string, Uint8Array> } | { ok: false; neden: string } {
  let toplam = 0;
  let acilmis: Record<string, Uint8Array>;
  try {
    acilmis = unzipSync(baytlar, {
      filter: (d) => {
        toplam += d.originalSize;
        if (d.originalSize > DOSYA_SINIRI + 16 * 1024 * 1024 || toplam > ACILMIS_SINIR) throw new Error("boyut");
        return d.name === "yedek.json" || d.name.startsWith("dosyalar/");
      },
    });
  } catch (e) {
    return { ok: false, neden: hataMetni(e) === "boyut" ? "Yedek çok büyük." : "Dosya geçerli bir zip değil." };
  }
  const json = acilmis["yedek.json"];
  if (!json) return { ok: false, neden: "Zip içinde yedek.json yok; Ürün Merkezi yedeği değil." };
  const dosyalar = new Map<string, Uint8Array>();
  for (const [ad, b] of Object.entries(acilmis))
    if (ad.startsWith("dosyalar/")) dosyalar.set(ad.slice("dosyalar/".length), b);
  return { ok: true, json: new TextDecoder().decode(json), dosyalar };
}

function sorun(r: Rapor, m: string) {
  if (r.sorunlar.length < SORUN_SINIRI) r.sorunlar.push(m);
  else if (r.sorunlar.length === SORUN_SINIRI) r.sorunlar.push("… ve başka sorunlar (liste kısaltıldı).");
}

/**
 * Yedeğe göre onaysız modellerin dosyaları. Parçalı yedekte dosyalar kayıtlardan ayrı zip'lerdedir ve burada tanınmaz; onların açık
 * kovadaki kopyasını günlük temizlik kaldırır (panel/glb-temizlik).
 */
function onaysizGlbYollari(sb: SupabaseClient, y: Yedek): Set<string> {
  const onek = yayinOnegi(sb);
  const acik = new Set<string>();
  const onaysiz = new Set<string>();
  for (const u of y.firmalar.flatMap((f) => f.urunler)) {
    const k = uc3dKarari(u);
    for (const o of k.onaylar) acik.add(o.glb);
    if (k.asset) (k.canli ? acik : onaysiz).add(k.asset.glb_url);
  }
  return new Set([...onaysiz].filter((a) => !acik.has(a) && a.startsWith(onek)).map((a) => a.slice(onek.length)));
}

async function dosyalariYukle(sb: SupabaseClient, y: Yedek, baytlar: Map<string, Uint8Array>, r: Rapor) {
  const onaysizGlb = onaysizGlbYollari(sb, y);
  for (const d of y.dosyalar) {
    const b = baytlar.get(d.yol);
    if (!b) continue; // eksikleriYaz: hedefte de yoksa rapora girer
    if (b.byteLength > DOSYA_SINIRI) {
      sorun(r, `Dosya çok büyük, atlandı: ${d.yol}`);
      continue;
    }
    const icerik = icerikDenetle(b, d.tip);
    if (icerik) {
      sorun(r, `Dosya atlandı (${d.yol}): ${icerik}`);
      continue;
    }
    let yeni = false;
    // Onaysız 3D model herkese açık kovaya konmaz; taslağın dosyası özel kovadadır.
    const kovalar = onaysizGlb.has(d.yol) ? (["kaynak"] as const) : d.kovalar;
    for (const kova of kovalar) {
      const x = await sb.storage.from(kova).upload(d.yol, b, { contentType: d.tip, upsert: false });
      if (!x.error) yeni = true;
      else if (
        !/already exists|Duplicate|409/i.test(
          `${x.error.message} ${(x.error as { statusCode?: string }).statusCode ?? ""}`,
        )
      ) {
        sorun(r, `Dosya yüklenemedi (${kova}/${d.yol}): ${x.error.message}`);
      }
    }
    if (yeni) r.dosyaYeni++;
    else r.dosyaVar++;
  }
}

/** Zip'te olmayan ve hedefin deposunda da bulunmayan dosyalar tek tek rapora yazılır. `adresler`: kayıtlarda geçen dosya yolları. */
async function eksikleriYaz(sb: SupabaseClient, y: Yedek, adresler: string[], baytlar: Map<string, Uint8Array>, r: Rapor) {
  const aday = [...new Set([...y.dosyalar.map((d) => d.yol), ...adresler])].filter((yol) => !baytlar.has(yol));
  if (aday.length) {
    try {
      const var_ = new Set((await Promise.all(KOVALAR.map((k) => kovaYollari(sb, k)))).flat().map((x) => x.yol));
      r.eksikDosyalar.push(...aday.filter((yol) => !var_.has(yol)));
    } catch (e) {
      sorun(r, `Eksik dosya denetimi yapılamadı (${hataMetni(e)}); ${aday.length} dosya bu yüklemede yoktu.`);
    }
  }
  for (const a of y.atlanan ?? []) r.eksikDosyalar.push(`${a.yol} (yedeğe hiç girmemişti: ${a.neden === "okunamadı" ? "depodan okunamadı" : "adı ya da türü tanınmıyor"})`);
}

/** Talepler: numarası hedefte varsa dokunulmaz. Ürünü gelmeyen talep eklenmez. */
async function talepleriEkle(sb: SupabaseClient, firmaId: string, f: YedekFirma, urunler: Map<string, string>, r: Rapor) {
  const hepsi = f.talepler ?? [];
  const l = hepsi.filter((t) => !t.urun || urunler.has(t.urun));
  if (l.length < hepsi.length) sorun(r, `${f.slug}: ürünü alınamayan ${hepsi.length - l.length} talep eklenmedi.`);
  for (let i = 0; i < l.length; i += 500) {
    const satirlar = l.slice(i, i + 500).map((t) => ({
      no: t.no,
      company_id: firmaId,
      product_id: t.urun ? urunler.get(t.urun) : null,
      kind: t.tur,
      part_tag: t.parca,
      error_code: t.kod,
      note: t.not,
      file_path: t.dosya,
      country: t.ulke,
      locale: t.dil,
      created_at: t.acilis,
      closed_at: t.kapanis,
    }));
    const e = await sb.from("requests").upsert(satirlar, { onConflict: "no", ignoreDuplicates: true }).select("no");
    if (e.error) return sorun(r, `${f.slug}: talepler yazılamadı (${e.error.message}).`);
    r.talepYeni += (e.data ?? []).length;
  }
}

/** Hedefte olmayan bayiler eklenir (kod aynıysa dokunulmaz); satış adresi yalnızca boşsa yazılır. */
async function bayileriEkle(sb: SupabaseClient, firmaId: string, f: YedekFirma, r: Rapor) {
  const e1 = f.bayiler?.length
    ? (
        await sb.from("dealers").upsert(
          f.bayiler.map((b) => ({ company_id: firmaId, code: b.kod, name: b.ad, whatsapp: b.whatsapp, email: b.eposta, locale: b.dil, active: b.acik })),
          { onConflict: "company_id,code", ignoreDuplicates: true },
        )
      ).error
    : null;
  const e2 = f.satisEposta ? (await sb.from("lead_contacts").upsert({ company_id: firmaId, email: f.satisEposta }, { onConflict: "company_id", ignoreDuplicates: true })).error : null;
  if (e1 || e2) sorun(r, `${f.slug}: bayiler alınamadı: ${(e1 ?? e2)!.message}`);
}

/** Firmaya teslim kayıtları: aynı andaki kayıt varsa dokunulmaz. */
async function firmaTeslimleriEkle(sb: SupabaseClient, firmaId: string, f: YedekFirma, r: Rapor) {
  if (!f.teslimler?.length) return;
  const e = await sb.from("handovers").upsert(
    f.teslimler.map((t) => ({ company_id: firmaId, handed_at: t.zaman, contents: t.icerik })),
    { onConflict: "company_id,handed_at", ignoreDuplicates: true },
  );
  if (e.error) sorun(r, `${f.slug}: teslim kayıtları yazılamadı (${e.error.message}).`);
}

async function firmaEkle(sb: SupabaseClient, f: YedekFirma, r: Rapor): Promise<string | null> {
  const var_ = await sb
    .from("companies")
    .select("id, logo_url, service_whatsapp, service_email, custom_domain")
    .eq("slug", f.slug)
    .maybeSingle();
  if (var_.error) throw var_.error;
  if (!var_.data) {
    const e = await sb
      .from("companies")
      .insert({
        slug: f.slug,
        name: f.ad,
        logo_url: f.logo,
        service_whatsapp: f.whatsapp,
        service_email: f.eposta,
        custom_domain: f.alanAdi,
      })
      .select("id")
      .single();
    if (e.error) throw e.error;
    r.firmaYeni++;
    return (e.data as Satir).id as string;
  }
  // Var olan firma: yalnızca boş alanlar doldurulur.
  const mevcut = var_.data as Satir;
  const bos: Satir = {};
  if (!mevcut.logo_url && f.logo) bos.logo_url = f.logo;
  if (!mevcut.service_whatsapp && f.whatsapp) bos.service_whatsapp = f.whatsapp;
  if (!mevcut.service_email && f.eposta) bos.service_email = f.eposta;
  if (!mevcut.custom_domain && f.alanAdi) bos.custom_domain = f.alanAdi;
  if (Object.keys(bos).length) await sb.from("companies").update(bos).eq("slug", f.slug);
  return mevcut.id as string;
}

async function urunEkle(
  sb: SupabaseClient,
  firmaId: string,
  u: YedekUrun,
  r: Rapor,
): Promise<{ id: string; yeni: boolean; durum: string | null } | null> {
  const var_ = await sb
    .from("products")
    .select("id, company_id, image_url, model_3d_url, status")
    .eq("slug", u.slug)
    .maybeSingle();
  if (var_.error) throw var_.error;
  let urunId: string;
  let yeni = false;
  let durum: string | null = null;
  const uc3d = uc3dKarari(u);
  let model3dBos = false;
  if (!var_.data) {
    const e = await sb
      .from("products")
      .insert({
        company_id: firmaId,
        slug: u.slug,
        name: u.ad,
        model: u.model,
        serial_range: u.seriAraligi,
        image_url: u.gorsel,
        model_3d_url: uc3d.canli ? u.model3d : null,
        status: "draft",
      })
      .select("id")
      .single();
    if (e.error) throw e.error;
    urunId = (e.data as Satir).id as string;
    yeni = true;
    r.urunYeni++;
  } else {
    const m = var_.data as Satir;
    // /p/<slug> kalıcı ve tek firmaya bağlı: başka firmaya aitse dokunma.
    if (m.company_id !== firmaId) {
      sorun(r, `${u.slug}: bu adres hedefte başka bir firmaya ait; ürün atlandı.`);
      return null;
    }
    urunId = m.id as string;
    durum = (m.status as string | null) ?? null;
    const bos: Satir = {};
    if (!m.image_url && u.gorsel) bos.image_url = u.gorsel;
    model3dBos = !m.model_3d_url;
    if (Object.keys(bos).length) await sb.from("products").update(bos).eq("id", urunId);
  }

  // Hedef pazar dilleri: yalnızca hedefte boşsa doldurulur (birleştirme kuralı: dolu alana dokunulmaz). Ayrı güncelleme:
  // migration (core_hedef_pazar) uygulanmamış ortamda ürün yine aktarılır, yalnızca bu alan atlanır ve rapora yazılır.
  if (u.hedefDiller && u.hedefDiller.length > 0) {
    const h = await sb.from("products").update({ target_locales: u.hedefDiller }).eq("id", urunId).eq("target_locales", "{}");
    if (h.error) sorun(r, `${u.slug}: hedef pazar dilleri yazılamadı (${h.error.message}).`);
  }
  // Uygunluk beyanı: aynı kural (yalnızca hedefte boşsa; migration'sız ortamda atlanır ve rapora yazılır).
  if (u.beyan) {
    const b = await sb.from("products").update({ declaration_url: u.beyan }).eq("id", urunId).is("declaration_url", null);
    if (b.error) sorun(r, `${u.slug}: uygunluk beyanı yazılamadı (${b.error.message}).`);
  }
  // GTIN: aynı kural. Hedefte başka ürün aynı GTIN'i taşıyorsa (tekil indeks) yazılmaz, ürün yine aktarılır.
  if (u.gtin) {
    const g = await sb.from("products").update({ gtin: u.gtin }).eq("id", urunId).is("gtin", null);
    if (g.error) sorun(r, `${u.slug}: GTIN yazılamadı (${g.error.message}); basılı GS1 etiketleri bu ürüne yönlenmez.`);
  }

  if (u.parcalar.length) {
    const temel = u.parcalar.map((x) => ({ product_id: urunId, tag: x.tag, label: x.label, sku: x.sku }));
    const secenek = { onConflict: "product_id,tag", ignoreDuplicates: true };
    // Çeviri ve stok yalnızca yedekte varsa yazılır: migration'sız hedefte ya da bozuk değerde parça temel alanlarıyla yine gelir.
    const ekli = u.parcalar.some((x) => x.labels || x.stok);
    let p = await sb.from("parts").upsert(
      ekli
        ? u.parcalar.map((x, i) => ({
            ...temel[i],
            labels: x.labels ?? {},
            stock_status: x.stok?.durum ?? null,
            lead_days: x.stok?.gun ?? null,
            stock_date: x.stok?.tarih ?? null,
          }))
        : temel,
      secenek,
    );
    if (p.error && ekli) {
      sorun(r, `${u.slug}: parça çevirileri ve stok yazılamadı (${p.error.message}).`);
      p = await sb.from("parts").upsert(temel, secenek);
    }
    if (p.error) sorun(r, `${u.slug}: parçalar yazılamadı: ${p.error.message}`);
  }
  if (yeni) {
    if (uc3d.canli) {
      const a = await sb.from("assets_3d").insert({ product_id: urunId, ...uc3d.asset! });
      if (a.error) sorun(r, `${u.slug}: 3D model yazılamadı: ${a.error.message}`);
    }
    for (const o of uc3d.onaylar) {
      const e = await sb.from("model_approvals").insert({
        product_id: urunId,
        glb_url: o.glb,
        usdz_url: o.usdz,
        glb_sha256: o.sha,
        size_bytes: o.boyut,
        parts: o.parcalar,
        dimensions: o.olcu,
        approved_by: o.onaylayan,
        note: o.not,
        approved_at: o.tarih,
        restored_at: new Date().toISOString(),
      });
      if (e.error) sorun(r, `${u.slug}: 3D onayı yazılamadı (${e.error.message}).`);
    }
    await taslak3dEkle(sb, urunId, u, uc3d.canli ? null : uc3d.asset, r);
  } else if (model3dBos && (uc3d.asset || u.taslak3d)) {
    // Var olan ürünün 3D'si yedekle değişmez; hiç modeli yoksa yedekteki model onay bekleyen taslak olur.
    const [v, t] = await Promise.all([
      sb.from("assets_3d").select("id").eq("product_id", urunId).limit(1),
      sb.from("model_drafts").select("product_id").eq("product_id", urunId).limit(1),
    ]);
    if (!v.error && !t.error && !v.data?.length && !t.data?.length) await taslak3dEkle(sb, urunId, u, uc3d.asset, r);
  }
  return { id: urunId, yeni, durum };
}

async function hedefYayinlilar(sb: SupabaseClient, urunId: string): Promise<Map<string, HedefYayinli>> {
  const m = await sb
    .from("manuals")
    .select("locale, revision, published_at")
    .eq("product_id", urunId)
    .eq("status", "published");
  const harita = new Map<string, HedefYayinli>();
  for (const x of (m.data ?? []) as Satir[]) {
    harita.set(x.locale as string, {
      revizyon: x.revision as string,
      tarih: (x.published_at as string | null) ?? null,
    });
  }
  return harita;
}

/** Yalnız 3D yayının onayı, asıl tarihiyle; yalnızca bu yüklemede açılan ürüne. TEST onayı TEST dışında yazılmaz (ürün taslak kalır). */
async function onay3dEkle(sb: SupabaseClient, urunId: string, u: YedekUrun, r: Rapor) {
  const o = u.yalniz3d;
  if (!o) return;
  if (ortamBilgisi().ortam !== "TEST" && testOnayiMi(o.onaylayan, o.not))
    return sorun(r, `${u.slug}: TEST onaylı 3D sayfa yalnızca TEST ortamında yayınlanır; onayı alınmadı.`);
  const e = await sb.from("showroom_approvals").insert({ product_id: urunId, approved_by: o.onaylayan, approved_at: o.tarih, ...(o.not ? { note: o.not } : {}) });
  if (e.error) sorun(r, `${u.slug}: 3D onayı yazılamadı (${e.error.message}).`);
}

/**
 * TEST onayıyla (üretici onayı değildir) alınmış kılavuz yalnızca açıkça TEST ortamına (UYGULAMA_ORTAMI=test) yayın/eski
 * olarak girer; başka her ortamda (CANLI, değişken tanımsız) taslak kalır. Değişkeni unutulmuş bir üretim sunucusu
 * TEST onayını son kullanıcıya yayınlamasın.
 */

/** Teslim kayıtları: hedefte yayınlanmış aynı revizyona eklenir; kayıtlı makineye dokunulmaz. */
async function teslimleriEkle(sb: SupabaseClient, kilavuzId: string, k: YedekKilavuz, etiket: string, r: Rapor) {
  const l = k.teslimler ?? [];
  for (let i = 0; i < l.length; i += 500) {
    const e = await sb.from("deliveries").upsert(
      l.slice(i, i + 500).map((t) => ({ manual_id: kilavuzId, serial: t.seri, delivered_on: t.tarih, customer: t.musteri })),
      { onConflict: "manual_id,serial_key", ignoreDuplicates: true },
    );
    if (e.error) return sorun(r, `${etiket}: seri numarası kayıtları yazılamadı (${e.error.message}).`);
  }
}

/** Onayı yazılamayan kılavuzun az önce eklenen taslağı geri alınır; yoksa yedek yeniden yüklendiğinde "zaten var" diye atlanır. */
async function yarimSil(sb: SupabaseClient, aktarilan: unknown, e: { message: string }): Promise<Error> {
  const id = (aktarilan as { kilavuz_id?: string } | null)?.kilavuz_id;
  const g = id ? await sb.from("manuals").delete().eq("id", id).eq("status", "draft") : null;
  return new Error(`alınmadı: ${e.message}${g?.error ? " (yarım kalan taslak silinemedi; panelden kontrol edin)" : ""}`);
}

async function kilavuzlariEkle(sb: SupabaseClient, urunId: string, firmaSlug: string, u: YedekUrun, r: Rapor) {
  const testOrtami = ortamBilgisi().ortam === "TEST";
  const adimlar = kilavuzSirasi(u.kilavuzlar, await hedefYayinlilar(sb, urunId));
  for (const { kilavuz: k, yol } of adimlar) {
    const dil = k.paket.kilavuz.dil;
    const rev = k.paket.kilavuz.revizyon;
    const etiket = `${u.slug} ${dil}/${rev}`;
    try {
      const mevcut = await sb
        .from("manuals")
        .select("id, status")
        .eq("product_id", urunId)
        .eq("locale", dil)
        .eq("revision", rev)
        .maybeSingle();
      if (mevcut.error) throw mevcut.error;
      const durum = (mevcut.data as Satir | null)?.status;
      if (durum) {
        r.kilavuzVar++; // hedefte var olana (taslak dahil) dokunulmaz: birleştirme yalnızca ekler
        // Yedekte onaylı ama hedefte taslak (ör. önceki yüklemede yayınlama adımı düştü): sessizce "vardı" sayılmaz.
        // Taslağın içeriği yedektekinden farklı olabilir; kendiliğinden onaylanmaz.
        if (durum === "draft" && yol !== "taslak") {
          sorun(r, `${etiket}: hedefte taslak olarak var, yayınlanmadı; panelden kontrol edip onaylayın.`);
        }
        if (durum !== "draft") await teslimleriEkle(sb, (mevcut.data as Satir).id as string, k, etiket, r);
        else if (k.teslimler?.length) sorun(r, `${etiket}: taslak kılavuzun seri numarası kayıtları alınmadı.`);
        continue;
      }
      if (k.paket.parcalar.length === 0) throw new Error("kılavuzda bölüm yok (boş kılavuz içeri alınmaz)");
      const dn = denetle(k.paket, { ceviri: true });
      if (!dn.paket) throw new Error(`paket geçersiz: ${dn.hatalar.slice(0, 2).join(" ")}`);
      if (k.paket.firma.slug !== firmaSlug || k.paket.urun.slug !== u.slug) {
        throw new Error("paketin firma/ürün adresi yedekteki kayıtla uyuşmuyor");
      }
      let yol2 = yol;
      if (
        yol !== "taslak" &&
        !testOrtami &&
        k.onay &&
        testOnayiMi(k.onay.onaylayan, k.onay.not)
      ) {
        yol2 = "taslak";
        sorun(r, `${etiket}: TEST onaylı kılavuz yalnızca TEST ortamında yayınlanır; taslak olarak eklendi.`);
      }
      const a = await sb.rpc("kilavuz_aktar", { paket: k.paket, ek: {} });
      if (a.error) throw a.error;
      if (yol2 !== "taslak") {
        if (!k.onay) throw new Error("onay kaydı yok");
        const asil = asilOnay(k.onay);
        if (yol2 === "yayinla") {
          const y = await sb.rpc("kilavuz_yayinla", {
            urun: u.slug,
            dil,
            revizyon: rev,
            onaylayan: k.onay.onaylayan,
            not_: asil.not,
            asil_tarih: asil.tarih,
          });
          if (y.error) throw await yarimSil(sb, a.data, y.error);
        } else {
          // Eski sürüm: onay kaydı + "superseded"; hedefteki yayına dokunulmaz.
          const o = await sb.rpc("kilavuz_eskit", {
            urun: u.slug,
            dil,
            revizyon: rev,
            onaylayan: k.onay.onaylayan,
            not_: asil.not,
            asil_tarih: asil.tarih,
          });
          if (o.error) throw await yarimSil(sb, a.data, o.error);
        }
      }
      r.kilavuzYeni++;
      if (k.teslimler?.length) {
        const id = (a.data as { kilavuz_id?: string } | null)?.kilavuz_id;
        if (yol2 === "taslak" || !id) sorun(r, `${etiket}: taslak kılavuzun seri numarası kayıtları alınmadı.`);
        else await teslimleriEkle(sb, id, k, etiket, r);
      }
    } catch (e) {
      sorun(r, `${etiket}: ${hataMetni(e)}`);
    }
  }
}

async function taslaklariEkle(sb: SupabaseClient, y: Yedek, r: Rapor) {
  for (const t of y.taslaklar) {
    try {
      const var_ = await sb.from("kurulum_taslagi").select("firma_slug").eq("firma_slug", t.firma_slug).maybeSingle();
      if (var_.error) throw var_.error;
      if (var_.data) continue;
      const e = await sb.from("kurulum_taslagi").insert({ firma_slug: t.firma_slug, adim: t.adim, veri: t.veri });
      if (e.error) throw e.error;
      r.taslakYeni++;
    } catch (e) {
      sorun(r, `Kurulum taslağı ${t.firma_slug}: ${hataMetni(e)}`);
    }
  }
}

/**
 * Taş showroom'u: hedefte olmayan firma, kanıt ve plaka eklenir; var olana dokunulmaz. Yayındaki plaka kanıtıyla döner;
 * kanıtı olmayan (eski) plaka taslak eklenir ve rapora yazılır: veritabanı kanıtsız yayını reddeder, uydurma kanıt yazılmaz.
 */
async function taslariEkle(sb: SupabaseClient, y: Yedek, r: Rapor) {
  if (!y.taslar?.length) return;
  const yok = await sb.from("stone_evidence").select("id").limit(1);
  const kanitVar = !["42P01", "PGRST205"].includes((yok.error as { code?: string } | null)?.code ?? "");
  for (const t of y.taslar) {
    try {
      const { plakalar, kanitlar = [], slug, name, currency, whatsapp, email, published } = t;
      const e = await sb.from("stone_companies").upsert({ slug, name, currency, whatsapp, email, published }, { onConflict: "slug", ignoreDuplicates: true });
      if (e.error) throw e.error;
      const f = await sb.from("stone_companies").select("id, currency").eq("slug", slug).single();
      if (f.error) throw f.error;
      const company_id = (f.data as Satir).id;
      // TEST kanıtı ihracatçının bildirimi değildir (kılavuz onayıyla aynı kural): TEST dışına hiç alınmaz.
      const testKaniti = new Set(ortamBilgisi().ortam === "TEST" ? [] : kanitlar.filter((k) => testOnayiMi(k.informant as string | null, k.place as string)).map((k) => k.id));
      if (kanitlar.some((x) => !testKaniti.has(x.id))) {
        if (!kanitVar) sorun(r, `Taş firması ${slug}: kanıt kayıtları alınamadı; önce 20270110090000_core_tas_kanit_olcum uygulanmalı.`);
        else {
          const k = await sb.from("stone_evidence").upsert(
            kanitlar.filter((x) => !testKaniti.has(x.id)).map((x) => ({ company_id, ...Object.fromEntries(TAS_KANIT_ALANLARI.map((a) => [a, x[a] ?? null])) })),
            { onConflict: "id", ignoreDuplicates: true },
          );
          if (k.error) throw k.error;
        }
      }
      const var_ = await sb.from("stone_slabs").select("code").eq("company_id", company_id);
      if (var_.error) throw var_.error;
      const eskiler = new Set((var_.data as Satir[]).map((x) => x.code));
      const eksikler = plakalar.filter((x) => !eskiler.has(x.code));
      if (eksikler.length === 0) continue;
      const kanitsiz = kanitVar ? eksikler.filter((x) => x.status === "published" && (!x.evidence_id || !x.stock_evidence_id || (x.m2_cents != null && !x.price_evidence_id))) : [];
      if (kanitsiz.length > 0) sorun(r, `Taş firması ${slug}: ihracatçı kanıtı olmayan ${kanitsiz.length} plaka taslak eklendi (${kanitsiz.map((x) => x.code).join(", ")}); panelden kanıtını girip yayınlayın.`);
      const testli = eksikler.filter((x) => x.status !== "draft" && !kanitsiz.includes(x) && TAS_PLAKA_KANITLARI.some((a) => testKaniti.has(x[a] as string)));
      if (testli.length > 0) sorun(r, `Taş firması ${slug}: TEST kanıtlı ${testli.length} plaka yalnızca TEST ortamında yayınlanır; taslak eklendi (${testli.map((x) => x.code).join(", ")}).`);
      // Hedefteki firma başka para birimindeyse aynı sayı başka fiyat olurdu.
      const birim = (f.data as Satir).currency as string;
      const baskaBirim = birim === currency ? [] : eksikler.filter((x) => x.status !== "draft" && x.m2_cents != null);
      if (baskaBirim.length > 0) sorun(r, `Taş firması ${slug}: hedefte para birimi ${birim}, yedekte ${currency}; fiyatlı ${baskaBirim.length} plaka taslak eklendi (${baskaBirim.map((x) => x.code).join(", ")}). Fiyatı panelden düzeltin.`);
      const sutunlar = [...TAS_PLAKA_ALANLARI, ...(kanitVar ? TAS_PLAKA_KANITLARI : [])];
      const p = await sb.from("stone_slabs").upsert(
        eksikler.map((x) => ({ company_id, ...Object.fromEntries(sutunlar.map((a) => [a, testKaniti.has(x[a] as string) ? null : (x[a] ?? null)])), ...(kanitsiz.includes(x) || testli.includes(x) || baskaBirim.includes(x) ? { status: "draft" } : {}) })),
        { onConflict: "company_id,code", ignoreDuplicates: true },
      );
      if (p.error) throw p.error;
    } catch (e) {
      sorun(r, `Taş firması ${t.slug}: ${hataMetni(e)}`);
    }
  }
}

export type IceAktarSonucu = { tamam: true; rapor: Rapor } | { tamam: false; neden: string };

/** Zip baytlarını hedefe birleştirir. */
export async function yedegiYukle(sb: SupabaseClient, zip: Uint8Array): Promise<IceAktarSonucu> {
  const acilan = zipAc(zip);
  if (!acilan.ok) return { tamam: false, neden: acilan.neden };
  let ham: unknown;
  try {
    // Kaynak adresler hedefinkiyle değiştirilmeden önce yalnızca önek okunur.
    const onek = (JSON.parse(acilan.json) as { yayinOnek?: unknown }).yayinOnek;
    const cevrilmis = typeof onek === "string" ? adresleriCevir(acilan.json, onek, yayinOnegi(sb)) : acilan.json;
    ham = JSON.parse(cevrilmis);
  } catch {
    return { tamam: false, neden: "yedek.json okunamadı." };
  }
  const { yedek: okunan, hatalar } = yedekDenetle(ham);
  if (!okunan) return { tamam: false, neden: hatalar.join(" ") };
  const yedek = suresiGecenleriAt(okunan);

  const eksik = await onayFonksiyonuEksik(sb, yedek);
  if (eksik) return { tamam: false, neden: `Hiçbir şey yüklenmedi: migration uygulanmamış (${eksik}).` };

  const r = bosRapor();
  try {
    await dosyalariYukle(sb, yedek, acilan.dosyalar, r);
    await eksikleriYaz(sb, yedek, adresYollari(JSON.stringify([yedek.firmalar, yedek.taslaklar, yedek.taslar]), yayinOnegi(sb)), acilan.dosyalar, r);
    for (const f of yedek.firmalar) {
      try {
        const firmaId = await firmaEkle(sb, f, r);
        if (!firmaId) continue;
        await bayileriEkle(sb, firmaId, f, r);
        await firmaTeslimleriEkle(sb, firmaId, f, r);
        const urunler = new Map<string, string>();
        for (const u of f.urunler) {
          try {
            const urun = await urunEkle(sb, firmaId, u, r);
            if (!urun) continue;
            urunler.set(u.slug, urun.id);
            await kilavuzlariEkle(sb, urun.id, f.slug, u, r);
            // Var olan ürünün durumuna dokunulmaz (arşivlenmiş ürün yeniden açılmaz, yayındaki arşivlenmez).
            // kilavuz_yayinla ürünü her zaman yayına alır: hedefte arşivli/taslak ürün ya da yedekte taslak yeni ürün
            // böyle yayına çıkmasın diye durum geri yazılır.
            if (urun.yeni) {
              await onay3dEkle(sb, urun.id, u, r);
              if (u.durum === "draft") await durumuGeriYaz(sb, urun.id, "draft", r, u.slug);
              else await urunDurumu(sb, urun.id, u.durum, r, u.slug);
            } else if (urun.durum === "archived" || urun.durum === "draft") {
              await durumuGeriYaz(sb, urun.id, urun.durum, r, u.slug);
            }
          } catch (e) {
            sorun(r, `${u.slug}: ${hataMetni(e)}`);
          }
        }
        await talepleriEkle(sb, firmaId, f, urunler, r);
      } catch (e) {
        sorun(r, `Firma ${f.slug}: ${hataMetni(e)}`);
      }
    }
    await taslaklariEkle(sb, yedek, r);
    await taslariEkle(sb, yedek, r);
  } catch (e) {
    return { tamam: false, neden: `Yükleme yarıda kaldı: ${hataMetni(e)}` };
  }
  return { tamam: true, rapor: r };
}

/** Kılavuz yayını ürünü yayına aldıysa ürünü önceki (ya da yedekteki) taslak/arşiv durumuna geri yazar. */
async function durumuGeriYaz(sb: SupabaseClient, urunId: string, durum: "draft" | "archived", r: Rapor, slug: string) {
  const g = await sb.from("products").update({ status: durum }).eq("id", urunId).eq("status", "published");
  if (g.error) sorun(r, `${slug}: ürün durumu geri yazılamadı (${g.error.message}); ürün yayında olabilir, panelden kontrol edin.`);
}

/** Ürün durumu: yedekte "archived" ise arşivler; "published" ise yalnızca yayında kılavuzu ya da 3D onayı olan ürünü yayına alır. */
async function urunDurumu(sb: SupabaseClient, urunId: string, durum: "published" | "archived", r: Rapor, slug: string) {
  if (durum === "archived") {
    const g = await sb.from("products").update({ status: "archived" }).eq("id", urunId);
    if (g.error) sorun(r, `${slug}: ürün durumu yazılamadı: ${g.error.message}`);
    return;
  }
  const yayinda = await sb.from("manuals").select("id").eq("product_id", urunId).eq("status", "published").limit(1);
  const onay3d = await sb.from("showroom_approvals").select("product_id").eq("product_id", urunId).limit(1);
  if ((yayinda.data ?? []).length > 0 || (onay3d.data ?? []).length > 0) {
    const g = await sb.from("products").update({ status: "published" }).eq("id", urunId);
    if (g.error) sorun(r, `${slug}: ürün durumu yazılamadı: ${g.error.message}`);
  }
}
