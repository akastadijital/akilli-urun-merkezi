// Sahip: B. Firma kur sihirbazı adım 1–3 form denetimi (saf; sunucu eylemleri kullanır, istemci yalnızca öneri yapar).
import { SLUG_KALIBI, adresDenetle } from "./adres";

export type AlanHatalari = Record<string, string>;

export const DILLER = ["tr", "en", "de"] as const;
export type Dil = (typeof DILLER)[number];
export const DIL_ADI: Record<Dil, string> = { tr: "Türkçe", en: "İngilizce", de: "Almanca" };

const DOLU = "Bu adres kullanılıyor.";
// /admin/kurulum/yeni sabit yoldur; bu adla firma taslağı açılamaz.
const AYRILMIS = new Set(["yeni"]);
const EPOSTA = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHATSAPP = /^[1-9][0-9]{7,14}$/;
const TARIH = /^(\d{4})-(\d{2})-(\d{2})$/;
const EN_COK = 200;
const UZUN = "En çok 200 karakter.";
const uzun = (s: string | undefined) => (s ?? "").trim().length > EN_COK;

/** adresDenetle'nin metnini form diline çevirir (nokta ile biter). */
function adresHatasi(slug: string, dolu: Set<string>): string | null {
  if (!SLUG_KALIBI.test(slug)) return adresDenetle(slug, dolu);
  return dolu.has(slug) ? DOLU : null;
}

export function firmaFormuDenetle(
  g: { ad: string; slug: string; logoVar: boolean; whatsapp?: string; eposta?: string },
  dolu: Set<string>,
  canli: boolean,
): AlanHatalari {
  const h: AlanHatalari = {};
  if (!g.ad.trim()) h.ad = "Firma unvanı gerekli.";
  else if (uzun(g.ad)) h.ad = UZUN;
  const slugHata = AYRILMIS.has(g.slug)
    ? "Bu adres panelde ayrılmış; başka bir adres seçin."
    : adresHatasi(g.slug, dolu);
  if (slugHata) h.slug = slugHata;
  if (!g.logoVar) h.logo = "Logo gerekli.";
  const whatsapp = g.whatsapp?.trim() ?? "";
  const eposta = g.eposta?.trim() ?? "";
  if (whatsapp && !WHATSAPP.test(whatsapp)) h.whatsapp = "Ülke koduyla, yalnızca rakam yazın (ör. 905321234567).";
  if (eposta && !EPOSTA.test(eposta)) h.eposta = "E-posta biçimi geçersiz (ör. servis@firma.com).";
  if (canli && !whatsapp && !eposta) h.whatsapp = "Canlıda en az bir servis kanalı gerekli.";
  return h;
}

/** Anahtarlar: "urunler" (liste boş) ya da "urunler.<i>.<alan>". */
export function urunFormuDenetle(
  urunler: { ad: string; model: string; slug: string; seri?: string }[],
  dolu: Set<string>,
): AlanHatalari {
  const h: AlanHatalari = {};
  if (urunler.length === 0) return { urunler: "En az bir ürün ekleyin." };
  const gorulen = new Set<string>();
  urunler.forEach((u, i) => {
    if (!u.ad.trim()) h[`urunler.${i}.ad`] = "Ürün adı gerekli.";
    else if (uzun(u.ad)) h[`urunler.${i}.ad`] = UZUN;
    if (!u.model.trim()) h[`urunler.${i}.model`] = "Model gerekli.";
    else if (uzun(u.model)) h[`urunler.${i}.model`] = UZUN;
    if (uzun(u.seri)) h[`urunler.${i}.seri`] = UZUN;
    const slugHata = adresHatasi(u.slug, dolu);
    if (slugHata) h[`urunler.${i}.slug`] = slugHata;
    else if (gorulen.has(u.slug)) h[`urunler.${i}.slug`] = "Bu adres başka bir üründe de var.";
    gorulen.add(u.slug);
  });
  return h;
}

function gecerliTarih(t: string): boolean {
  const m = TARIH.exec(t);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === t;
}

export function kilavuzFormuDenetle(g: { dil: string; revizyon: string; tarih: string; pdfVar: boolean }): AlanHatalari {
  const h: AlanHatalari = {};
  if (!(DILLER as readonly string[]).includes(g.dil)) h.dil = "Dil seçin: Türkçe, İngilizce ya da Almanca.";
  if (!g.revizyon.trim()) h.revizyon = "Revizyon gerekli.";
  else if (uzun(g.revizyon)) h.revizyon = UZUN;
  if (!gecerliTarih(g.tarih)) h.tarih = "Tarih YYYY-AA-GG biçiminde olmalı.";
  if (!g.pdfVar) h.pdf = "Kılavuz PDF'i gerekli.";
  return h;
}
