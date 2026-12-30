// Panel formlarının denetimi (saf): firma ve plaka. Dönen değer doğrudan tabloya yazılır.
import type { FirmaSatiri, PlakaSatiri } from "./depo";
import { sayiOku } from "./hesap";

export type Sonuc<T> = { tamam: true; deger: T } | { tamam: false; neden: string };
const red = (neden: string) => ({ tamam: false, neden }) as const;
const metin = (fd: FormData, ad: string) => {
  const v = fd.get(ad);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
};

const HARF: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
/** "KD 2041/A" → "kd-2041-a" */
export const adresYap = (s: string) =>
  s
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .toLowerCase()
    .replace(/[çğıöşü]/g, (h) => HARF[h])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export function firmaFormu(fd: FormData, iletisim: { whatsapp: string | null; eposta: string | null }): Sonuc<Omit<FirmaSatiri, "slug" | "stone_slabs"> & { published: boolean }> {
  const name = metin(fd, "ad");
  const currency = fd.get("para");
  const published = fd.get("yayinda") === "evet";
  if (!name || name.length > 120) return red("Firma adını yazın (en çok 120 karakter).");
  if (currency !== "EUR" && currency !== "USD") return red("Para birimi EUR ya da USD olmalı.");
  if (published && !iletisim.whatsapp && !iletisim.eposta) return red("Yayın için WhatsApp ya da e-posta gerekli: teklif isteği oraya gider.");
  return { tamam: true, deger: { name, currency, whatsapp: iletisim.whatsapp, email: iletisim.eposta, published } };
}

const TUR: readonly unknown[] = ["mermer", "traverten", "oniks", "granit"];
const YUZEY: readonly unknown[] = ["cilali", "honlu", "dolgulu"];

export type PlakaFormu = Omit<PlakaSatiri, "code" | "status" | "photo_url" | "photo_small_url">;
export function plakaFormu(fd: FormData): Sonuc<PlakaFormu> {
  const [tr, en, ar] = [metin(fd, "ad_tr"), metin(fd, "ad_en"), metin(fd, "ad_ar")];
  if (!tr) return red("Taşın adını yazın.");
  if ([tr, en, ar].some((a) => a.length > 80)) return red("Ad en çok 80 karakter olabilir.");
  const kind = fd.get("tur"), finish = fd.get("yuzey");
  if (!TUR.includes(kind) || !YUZEY.includes(finish)) return red("Taş türünü ve yüzeyi seçin.");
  const lot = metin(fd, "lot");
  if (!lot || lot.length > 40) return red("Lot numarasını yazın (en çok 40 karakter).");
  const olcu = (ad: string, enAz: number, enCok: number) => {
    const n = sayiOku(metin(fd, ad));
    return n !== null && n >= enAz && n <= enCok && Math.abs(n * 10 - Math.round(n * 10)) < 1e-6 ? n : null;
  };
  const width_cm = olcu("en", 10, 1000), height_cm = olcu("boy", 10, 1000), thickness_mm = olcu("kalinlik", 1, 1000);
  if (width_cm === null || height_cm === null) return red("En ve boyu santimetre yazın (10–1000, en çok bir ondalık).");
  if (thickness_mm === null) return red("Kalınlığı milimetre yazın (1–1000).");
  const stock = sayiOku(metin(fd, "stok"));
  if (stock === null || !Number.isInteger(stock) || stock > 100_000) return red("Stoktaki plaka sayısını tam sayı yazın.");
  const fiyatHam = metin(fd, "fiyat");
  // "1.250" binlik mi ondalık mı belli değil: yanlış fiyat yayınlamak yerine sorulur.
  if (/^\d{1,3}[.,]\d{3}$/.test(fiyatHam)) return red("Fiyat iki türlü okunabilir. Binlik ayırıcı kullanmadan yazın (ör. 1250 ya da 78,50).");
  const fiyat = fiyatHam ? sayiOku(fiyatHam) : null;
  if (fiyatHam && (fiyat === null || fiyat <= 0 || fiyat > 1_000_000 || !/^\d+([.,]\d{1,2})?$/.test(fiyatHam))) return red("m² fiyatını sayı olarak yazın (ör. 78,50) ya da boş bırakın.");
  return {
    tamam: true,
    deger: {
      name_tr: tr, name_en: en || null, name_ar: ar || null, kind: kind as PlakaSatiri["kind"], finish: finish as PlakaSatiri["finish"], lot, width_cm, height_cm, thickness_mm,
      stock, m2_cents: fiyat === null ? null : Math.round(fiyat * 100), bookmatch: fd.get("kelebek") === "evet",
    },
  };
}
