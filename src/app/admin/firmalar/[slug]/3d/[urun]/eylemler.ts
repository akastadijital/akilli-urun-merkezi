"use server";
// Panel "3D model" eylemleri. Her eylem yetkiyi ayrıca denetler (proxy atlanırsa). GLB yayına girmeden önce
// `npm run 3d` araç zinciriyle aynı kurallardan geçer (glbDenetle); hata varsa dosya kovaya hiç yazılmaz.
import { randomBytes } from "node:crypto";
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
import { kovadanGlb, SLUG } from "@/modules/panel/model3d";
import { gorunusHazirla } from "@/modules/parca-tanima/galeri";
import { glbYuzeyleri } from "@/modules/parca-tanima/glb";
import { MODEL_SURUMU, modelVar } from "@/modules/parca-tanima/model";
import { AZAMI_BAYT, ETIKET } from "@/modules/viewer3d/hazirlik";
import { glbDenetle } from "@/modules/viewer3d/yukleme";
import { adminYetkisi } from "../../../../yetki";

export type YuklemeDurumu =
  | { adim: "bos" }
  | { adim: "hata"; hatalar: string[]; uyarilar: string[] }
  | { adim: "tamam"; adres: string; uyarilar: string[]; ozet: string; eksikParcalar: string[] };

export type ParcaDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; eklenen: number };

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
  const p = await sb.from("parts").select("tag").eq("product_id", id);
  if (p.error) return hata("Parça listesi okunamadı.");
  const etiketler = (p.data ?? []).map((x) => x.tag as string);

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
  const yayin = await sb.storage.from("yayin").upload(yol, bayt, secenek);
  if (yayin.error) {
    await sb.storage.from("kaynak").remove([yol]).catch(() => undefined);
    console.error("3D yükleme (yayin):", yayin.error.message);
    return hata("Dosya yüklenemedi.", d.uyarilar);
  }
  const adres = sb.storage.from("yayin").getPublicUrl(yol).data.publicUrl;
  const a = await sb.from("assets_3d").insert({ product_id: id, glb_url: adres, size_bytes: bayt.length });
  if (a.error) {
    console.error("3D kaydı:", a.error.message);
    return hata(/assets_3d_glb_url_bicim/.test(a.error.message) ? "Depo adresi https değil; kaydedilmedi." : "Model kaydedilemedi.", d.uyarilar);
  }
  // Ürün sayfasının "3D var" işareti aynı GLB'yi gösterir (docs/kararlar.md 2026-12-07).
  const u = await sb.from("products").update({ model_3d_url: adres }).eq("id", id);
  if (u.error) {
    console.error("model_3d_url:", u.error.message);
    return hata("Model kaydedildi ama ürün sayfası işareti yazılamadı; yeniden deneyin.", d.uyarilar);
  }
  yenile(firma, urun);
  const o = d.ozet!;
  const olcu = o.boyut ? `, ${o.boyut.map((x) => x.toFixed(2)).join(" × ")} m` : "";
  return {
    adim: "tamam",
    adres,
    uyarilar: d.uyarilar,
    ozet: `${o.parcalar.length} parça, ${o.ucgen.toLocaleString("tr-TR")} üçgen, ${(bayt.length / 1048576).toFixed(2)} MB${olcu}`,
    eksikParcalar: o.parcalar.filter((t) => !etiketler.includes(t)),
  };
}

/** Kılavuzu bizde olmayan ürünü, üreticinin onayıyla yalnız 3D/AR sayfası olarak yayınlar. */
export async function yalniz3dYayinla(_onceki: ParcaBilgiDurumu, fd: FormData): Promise<ParcaBilgiDurumu> {
  const olmadi = (neden: string): ParcaBilgiDurumu => ({ adim: "hata", neden });
  if (!(await yetkili())) return olmadi("Yetkisiz.");
  const [firma, urun, ad, unvan] = ["firma", "urun", "ad", "unvan"].map((a) => String(fd.get(a) ?? ""));
  if (!SLUG.test(firma) || !SLUG.test(urun)) return olmadi("Geçersiz istek.");
  const kanit = { kanitYolu: String(fd.get("kanitYolu") ?? ""), kanitTarihi: String(fd.get("kanitTarihi") ?? ""), kanit: String(fd.get("kanit") ?? "") };
  const h = Object.values({ ...onayDenetle(ad, unvan), ...kanitDenetle(kanit, istanbulBugun(new Date())) });
  if (h.length > 0) return olmadi(h[0]);
  const sb = getServiceSupabase();
  if (!sb) return olmadi("Sunucu anahtarı yok; kaydedilemez.");
  const r = await sb.rpc("yalniz_3d_yayinla", { firma, urun, onaylayan: onaylayanMetni(ortamBilgisi().ortam, ad, unvan), kanit: kanitMetni(kanit) });
  if (r.error) {
    if (r.error.code === "PGRST202") return olmadi("Migration uygulanmamış: 20270105090000_core_onay_kaniti");
    return olmadi(r.error.code === "P0001" ? r.error.message : "Yayınlanamadı.");
  }
  yenile(firma, urun);
  revalidatePath(`/c/${firma}`);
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
  const r = await sb
    .from("parts")
    .upsert(
      satirlar.map((s) => ({ product_id: id, ...s })),
      { onConflict: "product_id,tag", ignoreDuplicates: true },
    )
    .select("tag");
  if (r.error) {
    console.error("parça ekleme:", r.error.message);
    return { adim: "hata", neden: "Parçalar kaydedilemedi." };
  }
  yenile(firma, urun);
  return { adim: "tamam", eklenen: r.data?.length ?? 0 };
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

export type ParcaBilgiDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam" };

/** Parçanın adı, çevirileri, numarası ve stok durumu. Stok her kayıtta bugünün tarihini alır (30 gün sonra gösterilmez). */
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
  const r = await sb
    .from("parts")
    .update({ ...d.deger, stock_date: d.deger.stock_status ? bugunTr() : null })
    .eq("product_id", id)
    .eq("tag", tag)
    .select("tag");
  if (r.error) {
    console.error("parça kaydı:", r.error.message);
    return {
      adim: "hata",
      neden: r.error.code === "42703" || r.error.code === "PGRST204" ? "Veritabanı güncel değil: 20261222090000_core_parca_bilgisi migration'ı uygulanmalı." : "Parça kaydedilemedi.",
    };
  }
  if (!r.data?.length) return { adim: "hata", neden: "Parça bulunamadı; sayfayı yenileyin." };
  yenile(firma, urun);
  return { adim: "tamam" };
}
