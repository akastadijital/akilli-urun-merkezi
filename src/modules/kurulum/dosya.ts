// Sahip: B. Kurulum sihirbazı dosya yükleme: denetim + Storage (kaynak: özel asıl, yayin: açık kopya).
import { randomBytes } from "node:crypto";
import { kendiPdfYolu, yayinOneki } from "@/lib/export/pdf-depo";
import { getServiceSupabase } from "@/lib/supabase";
import { PDF_KUCULTME, PDF_SINIRI } from "./sinir";

export type DosyaTuru = "pdf" | "gorsel" | "paket";

const MB = 1024 * 1024;
export const SINIRLAR: Record<DosyaTuru, { bayt: number; tipler: string[] }> = {
  pdf: { bayt: PDF_SINIRI, tipler: ["application/pdf"] },
  gorsel: { bayt: 5 * MB, tipler: ["image/png", "image/jpeg", "image/webp", "image/svg+xml"] },
  paket: { bayt: 20 * MB, tipler: ["application/json"] },
};

const TUR_METNI: Record<DosyaTuru, { buyuk: string; tip: string }> = {
  pdf: { buyuk: "PDF", tip: "Yalnızca PDF yüklenebilir." },
  gorsel: { buyuk: "Görsel", tip: "Yalnızca PNG, JPG, WebP ya da SVG yüklenebilir." },
  paket: { buyuk: "Paket", tip: "Yalnızca JSON paket yüklenebilir." },
};

/** Hata metni ya da null (geçerli). */
export function dosyaDenetle(d: { ad: string; tip: string; boyut: number }, tur: DosyaTuru): string | null {
  const sinir = SINIRLAR[tur];
  if (d.boyut <= 0) return "Dosya boş.";
  // Windows bazı makinelerde .json için boş tip bildirir: paket için ada bakılır (içerik sunucuda JSON olarak denetlenir).
  const bosTipJson = tur === "paket" && d.tip === "" && /\.json$/i.test(d.ad);
  if (!sinir.tipler.includes(d.tip) && !bosTipJson) return TUR_METNI[tur].tip;
  if (d.boyut > sinir.bayt)
    return `${TUR_METNI[tur].buyuk} en çok ${sinir.bayt / MB} MB olabilir.${tur === "pdf" ? ` ${PDF_KUCULTME}` : ""}`;
  return null;
}

/**
 * Dosyanın İÇERİĞİ bildirilen türle uyuşmalı (tarayıcının bildirdiği tür yalnızca ipucudur): PDF/PNG/JPEG/WebP imzası;
 * SVG metin olmalı, betik ve olay işleyicisi taşımamalı. Hata metni ya da null (geçerli).
 */
export function icerikDenetle(b: Uint8Array, tip: string): string | null {
  const basi = (...x: number[]) => x.every((v, i) => b[i] === v);
  const ok =
    tip === "application/pdf"
      ? basi(0x25, 0x50, 0x44, 0x46, 0x2d)
      : tip === "image/png"
        ? basi(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
        : tip === "image/jpeg"
          ? basi(0xff, 0xd8, 0xff)
          : tip === "image/webp"
            ? basi(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
            : tip === "image/svg+xml"
              ? new RegExp(
                  "^\\s*(\\<\\?xml[^>]*>\\s*)?(\\<!--[^]*?-->\\s*)*(\\<!DOCTYPE[^>]*>\\s*)?\\<svg[ \\t\\r\\n/>]",
                  "i",
                ).test(new TextDecoder("utf-8").decode(b.subarray(0, 2048)).replace(/^\uFEFF/, ""))
              : tip === "model/gltf-binary"
                ? basi(0x67, 0x6c, 0x54, 0x46)
                : false;
  if (!ok) return "Dosya içeriği türüyle uyuşmuyor.";
  if (tip === "image/svg+xml") {
    const m = new TextDecoder("utf-8").decode(b);
    if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:|<iframe|<embed|<object/i.test(m)) {
      return "SVG betik ya da gömülü içerik taşıyor; yüklenemez.";
    }
  }
  return null;
}

const HARFLER: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

export function guvenliAd(ad: string): string {
  const temiz = ad
    .replace(/İ/g, "i")
    .toLowerCase()
    .replace(/[çğıöşü]/g, (h) => HARFLER[h] ?? h)
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return temiz || "dosya";
}

/**
 * kaynak kovasına <firmaSlug>/<12 hex>-<güvenli ad> yazar; `acik` ise (varsayılan) yayin kovasına da aynı baytları.
 * Adres her durumda yayin'in açık adres biçimidir. Kılavuz PDF'i `acik: false` ile yüklenir: onaydan önce açık kopyası
 * olmaz, adres yalnızca kimliktir (dosya imzalı adresle verilir, `@/lib/export/pdf-depo`).
 */
export async function dosyaYukle(
  d: File,
  tur: "pdf" | "gorsel",
  firmaSlug: string,
  { acik = true }: { acik?: boolean } = {},
): Promise<{ tamam: true; adres: string } | { tamam: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: "Sunucu anahtarı yok" };
  const hata = dosyaDenetle({ ad: d.name, tip: d.type, boyut: d.size }, tur);
  if (hata) return { tamam: false, neden: hata };
  const yol = `${firmaSlug}/${randomBytes(6).toString("hex")}-${guvenliAd(d.name)}`;
  try {
    const baytlar = new Uint8Array(await d.arrayBuffer());
    const icerikHata = icerikDenetle(baytlar, d.type);
    if (icerikHata) return { tamam: false, neden: icerikHata };
    const secenek = { contentType: d.type, upsert: false };
    const kaynak = await sb.storage.from("kaynak").upload(yol, baytlar, secenek);
    if (kaynak.error) return { tamam: false, neden: "Dosya yüklenemedi" };
    if (!acik) return { tamam: true, adres: `${yayinOneki(sb)}${yol}` };
    const yayin = await sb.storage.from("yayin").upload(yol, baytlar, secenek);
    if (yayin.error) {
      // En iyi çaba: kaynakta yetim kopya kalmasın (silme de düşerse sessiz geçilir).
      await sb.storage
        .from("kaynak")
        .remove([yol])
        .catch(() => undefined);
      return { tamam: false, neden: "Dosya yüklenemedi" };
    }
    return { tamam: true, adres: sb.storage.from("yayin").getPublicUrl(yol).data.publicUrl };
  } catch {
    return { tamam: false, neden: "Dosya yüklenemedi" };
  }
}

/**
 * 3. adımda yüklenen PDF'in baytlarını özel `kaynak` kovasından okur. Verilen adres kendi `yayin` kovamızın adres
 * biçiminde olmalı; dışarıya hiçbir istek atılmaz (SSRF yok), yalnızca servis anahtarıyla kovadan indirilir.
 */
export async function kaynakPdfOku(
  adres: string,
  firmaSlug: string,
): Promise<{ tamam: true; bayt: Uint8Array } | { tamam: false; neden: string }> {
  const sb = getServiceSupabase();
  if (!sb) return { tamam: false, neden: "Sunucu anahtarı yok" };
  const onek = yayinOneki(sb);
  if (!adres.startsWith(onek))
    return { tamam: false, neden: "Kılavuz PDF'i bu sistemde yüklü değil; 3. adımda yeniden yükleyin." };
  const yol = kendiPdfYolu(adres, onek);
  // Yol dosyaYukle'nin biçiminde ve bu firmanın klasöründe olmalı (başka firmanın PDF'i okunmaz).
  if (!yol || !yol.startsWith(`${firmaSlug}/`)) return { tamam: false, neden: "PDF adresi geçersiz." };
  try {
    const r = await sb.storage.from("kaynak").download(yol);
    if (r.error || !r.data) return { tamam: false, neden: "PDF kaynak kovasından okunamadı." };
    if (r.data.size > SINIRLAR.pdf.bayt) return { tamam: false, neden: "PDF çok büyük." };
    return { tamam: true, bayt: new Uint8Array(await r.data.arrayBuffer()) };
  } catch {
    return { tamam: false, neden: "PDF kaynak kovasından okunamadı." };
  }
}
