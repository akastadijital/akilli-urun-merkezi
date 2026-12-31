"use server";
// Panel "3D model" eylemleri. Her eylem yetkiyi ayrıca denetler (proxy atlanırsa). GLB taslağa girmeden önce
// `npm run 3d` araç zinciriyle aynı kurallardan geçer (glbDenetle); hata varsa dosya kovaya hiç yazılmaz.
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { parcaDenetle } from "@/lib/parca";
import { getServiceSupabase } from "@/lib/supabase";
import { bugunTr } from "@/lib/tarih";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { guvenliAd } from "@/modules/kurulum/dosya";
import { onayDenetle, onaylayanMetni } from "@/modules/kurulum/onay";
import { kanitDenetle, kanitMetni } from "@/lib/onay-kaniti";
import { istanbulBugun } from "@/modules/olcum/huni";
import { kaynakGlb, kovadanGlb, modelOlcusu, parcaListesi, SLUG, tabloYok, type OnayParcasi } from "@/modules/panel/model3d";
import { gorunusHazirla } from "@/modules/parca-tanima/galeri";
import { glbYuzeyleri } from "@/modules/parca-tanima/glb";
import { MODEL_SURUMU, modelVar } from "@/modules/parca-tanima/model";
import { AZAMI_BAYT, ETIKET } from "@/modules/viewer3d/hazirlik";
import { glbDenetle } from "@/modules/viewer3d/yukleme";
import { adminYetkisi } from "../../../../yetki";

export type YuklemeDurumu =
  | { adim: "bos" }
  | { adim: "hata"; hatalar: string[]; uyarilar: string[] }
  | { adim: "tamam"; uyarilar: string[]; ozet: string; eksikParcalar: string[] };

export type ParcaDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; eklenen: number };

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const hata = (neden: string, uyarilar: string[] = []): YuklemeDurumu => ({ adim: "hata", hatalar: [neden], uyarilar });

async function yetkili(): Promise<boolean> {
  return adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) === "izin";
}

/** Ürün bu firmanın mı: kimlik ya da null. */
async function urunBul(firma: string, urun: string) {
  const sb = getServiceSupabase();
  if (!sb) return { sb: null, id: null } as const;
  const r = await sb.from("products").select("id, companies!inner(slug)").eq("slug", urun).eq("companies.slug", firma).maybeSingle();
  return { sb, id: r.error || !r.data ? null : (r.data.id as string) } as const;
}

const MIGRATION = "Migration uygulanmamış: 20270109090000_core_3d_onay. Onay kuralı olmadan 3D değiştirilemez.";
type Sb = NonNullable<ReturnType<typeof getServiceSupabase>>;
interface Icerik {
  /** Yayındaki parçalar */
  canli: OnayParcasi[];
  /** Onay bekleyen parçalar; null: değişiklik yok */
  taslak: OnayParcasi[] | null;
  yol: string | null;
}

/** Yayındaki ve onay bekleyen 3D içerik; okunamazsa hata metni. */
async function icerikOku(sb: Sb, id: string): Promise<Icerik | string> {
  const [p, t] = await Promise.all([
    sb.from("parts").select("tag, label, labels, sku").eq("product_id", id),
    sb.from("model_drafts").select("glb_path, parts").eq("product_id", id).maybeSingle(),
  ]);
  if (t.error) return tabloYok(t.error) ? MIGRATION : "3D taslağı okunamadı.";
  if (p.error) return "Parça listesi okunamadı.";
  return { canli: parcaListesi(p.data), taslak: t.data?.parts ? parcaListesi(t.data.parts) : null, yol: (t.data?.glb_path as string | null) ?? null };
}

/** Parça değişikliğini onay bekleyen taslağa yazar; yayındakiyle aynıysa taslaktan çıkarır. Hata metni ya da null. */
async function parcaTaslagi(sb: Sb, id: string, i: Icerik, yeni: OnayParcasi[]): Promise<string | null> {
  const ayni = JSON.stringify(parcaListesi(yeni)) === JSON.stringify(i.canli);
  const r =
    ayni && !i.yol
      ? await sb.from("model_drafts").delete().eq("product_id", id)
      : ayni
        ? // upsert olmaz: yalnız "parts: null" taşıyan satır tablonun denetimine (yol ya da parça dolu) takılır.
          await sb.from("model_drafts").update({ parts: null, updated_at: new Date().toISOString() }).eq("product_id", id)
        : await sb.from("model_drafts").upsert({ product_id: id, parts: parcaListesi(yeni), updated_at: new Date().toISOString() }, { onConflict: "product_id" });
  if (!r.error) return null;
  console.error("parça taslağı:", r.error.message);
  return "Parça değişikliği kaydedilemedi.";
}

function yenile(firma: string, urun: string) {
  revalidatePath(`/admin/firmalar/${firma}`);
  revalidatePath(`/admin/firmalar/${firma}/3d/${urun}`);
  revalidatePath(`/p/${urun}`);
}

export async function modelYukle(_onceki: YuklemeDurumu, fd: FormData): Promise<YuklemeDurumu> {
  if (!(await yetkili())) return hata("Yetkisiz.");
  const firma = fd.get("firma");
  const urun = fd.get("urun");
  const dosya = fd.get("model");
  if (typeof firma !== "string" || typeof urun !== "string" || !SLUG.test(firma) || !SLUG.test(urun)) return hata("Geçersiz istek.");
  if (!(dosya instanceof File) || dosya.size === 0) return hata("GLB dosyasını seçin.");
  if (!/\.glb$/i.test(dosya.name)) return hata("Yalnızca .glb yüklenebilir (önce `npm run 3d -- hazirla`).");
  if (dosya.size > AZAMI_BAYT) return hata(`Dosya ${(dosya.size / 1048576).toFixed(2)} MB, sınır 5 MB.`);

  const { sb, id } = await urunBul(firma, urun);
  if (!sb) return hata("Sunucu anahtarı yok; kaydedilemez.");
  if (!id) return hata("Ürün bulunamadı.");
  const i = await icerikOku(sb, id);
  if (typeof i === "string") return hata(i);
  const etiketler = (i.taslak ?? i.canli).map((x) => x.tag);

  const bayt = new Uint8Array(await dosya.arrayBuffer());
  const d = await glbDenetle(bayt, etiketler);
  if (d.hatalar.length > 0) return { adim: "hata", hatalar: d.hatalar, uyarilar: d.uyarilar };

  const yol = `${firma}/3d/${randomBytes(6).toString("hex")}-${guvenliAd(dosya.name.replace(/\.glb$/i, ""))}.glb`;
  const secenek = { contentType: "model/gltf-binary", upsert: false };
  const kaynak = await sb.storage.from("kaynak").upload(yol, bayt, secenek);
  if (kaynak.error) {
    console.error("3D yükleme (kaynak):", kaynak.error.message);
    return hata(
      /mime|type/i.test(kaynak.error.message)
        ? "Depo GLB türünü kabul etmiyor: 20261220090000_core_3d_model migration'ı uygulanmalı."
        : "Dosya yüklenemedi.",
      d.uyarilar,
    );
  }
  // Dosya yalnızca özel kovada; ürün sayfası onaya kadar eski modeli gösterir (model_drafts, 20270109090000_core_3d_onay).
  const t = await sb
    .from("model_drafts")
    .upsert({ product_id: id, glb_path: yol, glb_sha256: sha256(bayt), size_bytes: bayt.length, updated_at: new Date().toISOString() }, { onConflict: "product_id" });
  if (t.error) {
    await sb.storage.from("kaynak").remove([yol]).catch(() => undefined);
    console.error("3D taslağı:", t.error.message);
    return hata(tabloYok(t.error) ? MIGRATION : "Model kaydedilemedi.", d.uyarilar);
  }
  yenile(firma, urun);
  const o = d.ozet!;
  const olcu = o.boyut ? `, ${o.boyut.map((x) => x.toFixed(2)).join(" × ")} m` : "";
  return {
    adim: "tamam",
    uyarilar: d.uyarilar,
    ozet: `${o.parcalar.length} parça, ${o.ucgen.toLocaleString("tr-TR")} üçgen, ${(bayt.length / 1048576).toFixed(2)} MB${olcu}`,
    eksikParcalar: o.parcalar.filter((t) => !etiketler.includes(t)),
  };
}

/**
 * Üretici onayını kaydeder ve onaylanan 3D içeriği (model + parçalar) yayınlar. `yalniz3d` işaretliyse kılavuzu bizde olmayan
 * taslak ürün de yalnız 3D/AR sayfası olarak yayına girer. Onay `ozet`e bağlıdır: ekranda gösterilenden sonra değişen içerik yayınlanmaz.
 */
export async function modelOnayla(_onceki: ParcaBilgiDurumu, fd: FormData): Promise<ParcaBilgiDurumu> {
  const olmadi = (neden: string): ParcaBilgiDurumu => ({ adim: "hata", neden });
  if (!(await yetkili())) return olmadi("Yetkisiz.");
  const [firma, urun, ad, unvan, ozet] = ["firma", "urun", "ad", "unvan", "ozet"].map((a) => String(fd.get(a) ?? ""));
  if (!SLUG.test(firma) || !SLUG.test(urun) || !/^[0-9a-f]{64}$/.test(ozet)) return olmadi("Geçersiz istek.");
  const kanit = { kanitYolu: String(fd.get("kanitYolu") ?? ""), kanitTarihi: String(fd.get("kanitTarihi") ?? ""), kanit: String(fd.get("kanit") ?? "") };
  const h = Object.values({ ...onayDenetle(ad, unvan), ...kanitDenetle(kanit, istanbulBugun(new Date())) });
  if (h.length > 0) return olmadi(h[0]);
  if (fd.get("olcu") !== "on") return olmadi("Ölçüyü ve yönü gerçek makineyle karşılaştırıp kutuyu işaretleyin.");

  const { sb, id } = await urunBul(firma, urun);
  if (!sb) return olmadi("Sunucu anahtarı yok; kaydedilemez.");
  if (!id) return olmadi("Ürün bulunamadı.");
  const i = await icerikOku(sb, id);
  if (typeof i === "string") return olmadi(i);
  const canli = i.yol ? null : await sb.from("assets_3d").select("glb_url").eq("product_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1);
  const eskiAdres = canli?.data?.[0]?.glb_url as string | undefined;
  if (!i.yol && !eskiAdres) return olmadi("Önce 3D model yükleyin.");
  const bayt = i.yol ? await kaynakGlb(i.yol) : await kovadanGlb(eskiAdres!);
  if (!bayt) return olmadi("3D model dosyası okunamadı.");
  const d = await glbDenetle(bayt, (i.taslak ?? i.canli).map((x) => x.tag));
  if (d.hatalar.length > 0) return olmadi(d.hatalar[0]);
  const olcu = modelOlcusu(d.ozet?.boyut);
  if (!olcu) return olmadi("Modelin ölçüsü okunamadı.");

  if (i.yol) {
    // Var olan dosyanın üstüne yazılmaz (onaylanan sürümün içeriği değişmesin); aynı dosya zaten oradaysa devam edilir.
    const y = await sb.storage.from("yayin").upload(i.yol, bayt, { contentType: "model/gltf-binary", upsert: false });
    if (y.error) {
      const duran = await kovadanGlb(sb.storage.from("yayin").getPublicUrl(i.yol).data.publicUrl);
      if (!duran || sha256(duran) !== sha256(bayt)) {
        console.error("3D yayını (yayin):", y.error.message);
        return olmadi("Dosya yayın deposuna kopyalanamadı.");
      }
    }
  }
  const adres = i.yol ? sb.storage.from("yayin").getPublicUrl(i.yol).data.publicUrl : eskiAdres!;
  const r = await sb.rpc("model_yayinla", {
    firma,
    urun,
    ozet,
    adres,
    sha: sha256(bayt),
    boyut: bayt.length,
    olcu,
    olcu_dogrulandi: true,
    onaylayan: onaylayanMetni(ortamBilgisi().ortam, ad, unvan),
    kanit: kanitMetni(kanit),
    urunu_yayinla: fd.get("yalniz3d") === "on",
  });
  if (r.error) {
    // Açık kovadaki kopya burada silinmez: aynı anda gelen başka istek onu yayınlıyor olabilir. Günlük temizlik siler (panel/glb-temizlik).
    console.error("3D yayını:", r.error.message);
    if (r.error.code === "PGRST202") return olmadi(MIGRATION);
    return olmadi(r.error.code === "P0001" ? r.error.message : "Yayınlanamadı.");
  }
  // Günlük temizlik, kayıt yazılmadan az önce eski kopyayı kaldırmış olabilir: dosya yerindeyse bu yükleme etkisizdir.
  if (i.yol) await sb.storage.from("yayin").upload(i.yol, bayt, { contentType: "model/gltf-binary", upsert: false }).catch(() => undefined);
  yenile(firma, urun);
  revalidatePath(`/c/${firma}`);
  return { adim: "tamam" };
}

/** Onay bekleyen değişikliği siler; yayındaki 3D aynen kalır. */
export async function taslakSil(_onceki: ParcaBilgiDurumu, fd: FormData): Promise<ParcaBilgiDurumu> {
  if (!(await yetkili())) return { adim: "hata", neden: "Yetkisiz." };
  const [firma, urun] = ["firma", "urun"].map((a) => String(fd.get(a) ?? ""));
  if (!SLUG.test(firma) || !SLUG.test(urun)) return { adim: "hata", neden: "Geçersiz istek." };
  const { sb, id } = await urunBul(firma, urun);
  if (!sb) return { adim: "hata", neden: "Sunucu anahtarı yok; kaydedilemez." };
  if (!id) return { adim: "hata", neden: "Ürün bulunamadı." };
  const r = await sb.from("model_drafts").delete().eq("product_id", id);
  if (r.error) return { adim: "hata", neden: "Silinemedi." };
  yenile(firma, urun);
  return { adim: "tamam" };
}

/** 3D'yi ürün sayfasından kaldırır: model kayıtları silinir, işaret boşalır. Dosyalar depoda kalır (adres kırılmasın). */
export async function modelKaldir(_onceki: YuklemeDurumu, fd: FormData): Promise<YuklemeDurumu> {
  if (!(await yetkili())) return hata("Yetkisiz.");
  const firma = fd.get("firma");
  const urun = fd.get("urun");
  if (typeof firma !== "string" || typeof urun !== "string" || !SLUG.test(firma) || !SLUG.test(urun)) return hata("Geçersiz istek.");
  const { sb, id } = await urunBul(firma, urun);
  if (!sb) return hata("Sunucu anahtarı yok; kaydedilemez.");
  if (!id) return hata("Ürün bulunamadı.");
  const u = await sb.from("products").update({ model_3d_url: null }).eq("id", id);
  if (u.error) return hata("Kaldırılamadı.");
  const a = await sb.from("assets_3d").delete().eq("product_id", id);
  if (a.error) return hata("Ürün sayfasından kaldırıldı ama model kaydı silinemedi.");
  yenile(firma, urun);
  return { adim: "bos" };
}

/** Modeldeki parçaları parça listesine ekler (etiket + görünen ad). Var olan etikete dokunulmaz. */
export async function parcalariEkle(_onceki: ParcaDurumu, fd: FormData): Promise<ParcaDurumu> {
  if (!(await yetkili())) return { adim: "hata", neden: "Yetkisiz." };
  const firma = fd.get("firma");
  const urun = fd.get("urun");
  if (typeof firma !== "string" || typeof urun !== "string" || !SLUG.test(firma) || !SLUG.test(urun)) return { adim: "hata", neden: "Geçersiz istek." };
  const satirlar: { tag: string; label: string }[] = [];
  for (const tag of fd.getAll("tag")) {
    if (typeof tag !== "string" || !ETIKET.test(tag)) return { adim: "hata", neden: "Geçersiz parça etiketi." };
    const ad = fd.get(`ad:${tag}`);
    const label = typeof ad === "string" ? ad.trim() : "";
    if (label === "") continue;
    if (label.length > 80) return { adim: "hata", neden: `"${tag}" adı en çok 80 karakter olabilir.` };
    satirlar.push({ tag, label });
  }
  if (satirlar.length === 0) return { adim: "hata", neden: "En az bir parçaya ad yazın." };
  const { sb, id } = await urunBul(firma, urun);
  if (!sb) return { adim: "hata", neden: "Sunucu anahtarı yok; kaydedilemez." };
  if (!id) return { adim: "hata", neden: "Ürün bulunamadı." };
  const i = await icerikOku(sb, id);
  if (typeof i === "string") return { adim: "hata", neden: i };
  const simdiki = i.taslak ?? i.canli;
  const yeni = satirlar.filter((s) => !simdiki.some((x) => x.tag === s.tag));
  if (yeni.length > 0) {
    const h = await parcaTaslagi(sb, id, i, [...simdiki, ...yeni.map((s) => ({ ...s, labels: {}, sku: null }))]);
    if (h) return { adim: "hata", neden: h };
  }
  yenile(firma, urun);
  return { adim: "tamam", eklenen: yeni.length };
}

/** Tek parçanın görünüşlerini 3D modelden çizip parmak izlerini kaydeder (~5 sn). Panel parçaları sırayla gönderir. */
export async function tanimaHazirla(firma: string, urun: string, tag: string): Promise<ParcaBilgiDurumu> {
  const olmadi = (neden: string): ParcaBilgiDurumu => ({ adim: "hata", neden });
  if (!(await yetkili())) return olmadi("Yetkisiz.");
  if (![firma, urun].every((x) => typeof x === "string" && SLUG.test(x)) || typeof tag !== "string" || !ETIKET.test(tag)) return olmadi("Geçersiz istek.");
  if (!modelVar()) return olmadi("Parça tanıma modeli bu kurulumda yok (model/parca-tanima.onnx).");
  const { sb, id } = await urunBul(firma, urun);
  if (!sb) return olmadi("Sunucu anahtarı yok; kaydedilemez.");
  if (!id) return olmadi("Ürün bulunamadı.");
  const a = await sb.from("assets_3d").select("glb_url").eq("product_id", id).order("created_at", { ascending: false }).limit(1);
  const adres = a.data?.[0]?.glb_url as string | undefined;
  const glb = adres ? await kovadanGlb(adres) : null;
  if (!adres || !glb) return olmadi("3D model okunamadı.");
  try {
    const yuzeyler = (await glbYuzeyleri(glb)).get(tag);
    if (!yuzeyler) return olmadi("Bu parça 3D modelde yok.");
    const g = await gorunusHazirla(yuzeyler);
    const r = await sb
      .from("part_looks")
      .upsert({ product_id: id, tag, glb_url: adres, model_version: MODEL_SURUMU, vectors: g.izler, image: g.resim, created_at: new Date().toISOString() }, { onConflict: "product_id,tag" });
    if (r.error) {
      console.error("parça görünüşü:", r.error.message);
      return olmadi(r.error.code === "PGRST205" || r.error.code === "42P01" ? "Migration uygulanmamış: 20270101090000_core_parca_gorunusleri" : "Kaydedilemedi.");
    }
  } catch (e) {
    console.error("parça görünüşü:", e instanceof Error ? e.message : e);
    return olmadi("Parça hazırlanamadı.");
  }
  revalidatePath(`/admin/firmalar/${firma}/3d/${urun}`);
  return { adim: "tamam" };
}

export type ParcaBilgiDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; not?: string };

/** Parçanın adı, çevirileri, numarası (üretici onayı bekler) ve stok durumu (hemen görünür). Stok her kayıtta bugünün tarihini alır (30 gün sonra gösterilmez). */
export async function parcaKaydet(_onceki: ParcaBilgiDurumu, fd: FormData): Promise<ParcaBilgiDurumu> {
  if (!(await yetkili())) return { adim: "hata", neden: "Yetkisiz." };
  const al = (alan: string) => {
    const v = fd.get(alan);
    return typeof v === "string" ? v : "";
  };
  const [firma, urun, tag] = [al("firma"), al("urun"), al("tag")];
  if (!SLUG.test(firma) || !SLUG.test(urun) || !ETIKET.test(tag)) return { adim: "hata", neden: "Geçersiz istek." };
  const d = parcaDenetle(al);
  if ("hata" in d) return { adim: "hata", neden: d.hata };
  const { sb, id } = await urunBul(firma, urun);
  if (!sb) return { adim: "hata", neden: "Sunucu anahtarı yok; kaydedilemez." };
  if (!id) return { adim: "hata", neden: "Ürün bulunamadı." };
  const i = await icerikOku(sb, id);
  if (typeof i === "string") return { adim: "hata", neden: i };
  const simdiki = i.taslak ?? i.canli;
  if (!simdiki.some((x) => x.tag === tag)) return { adim: "hata", neden: "Parça bulunamadı; sayfayı yenileyin." };
  const { label, labels, sku, ...stok } = d.deger;

  if (i.canli.some((x) => x.tag === tag)) {
    const r = await sb.from("parts").update({ ...stok, stock_date: stok.stock_status ? bugunTr() : null }).eq("product_id", id).eq("tag", tag);
    if (r.error) {
      console.error("stok kaydı:", r.error.message);
      return { adim: "hata", neden: "Stok kaydedilemedi." };
    }
  } else if (stok.stock_status) return { adim: "hata", neden: "Yeni parçanın stoku, parça onaylanıp yayınlanınca girilir." };

  const yeni = simdiki.map((x) => (x.tag === tag ? { tag, label, labels: labels as Record<string, string>, sku } : x));
  const degisti = JSON.stringify(parcaListesi(yeni)) !== JSON.stringify(simdiki);
  const h = degisti ? await parcaTaslagi(sb, id, i, yeni) : null;
  if (h) return { adim: "hata", neden: h };
  yenile(firma, urun);
  return degisti ? { adim: "tamam", not: "Kaydedildi. Ad ve numara, üretici onayı kaydedilince görünür." } : { adim: "tamam" };
}
