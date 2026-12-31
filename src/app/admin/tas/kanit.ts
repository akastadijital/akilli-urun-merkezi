// Sahip: A. İhracatçının bildirdiği plaka bilgisinin kanıtı (saf): ne zaman istenir, geçerli mi. Aynı kural veritabanında da
// durur (tas_plaka_kaniti, 20270110090000); burası anlaşılır hata verir. Kanıt biçimi üretici onayıyla aynı: src/lib/onay-kaniti.ts.
import { kanitDenetle } from "@/lib/onay-kaniti";
import type { PanelSatiri } from "@/modules/tas/depo";

export interface KanitKaydi {
  kind: "full" | "stock";
  informant: string | null;
  channel: string | null;
  stated_on: string;
  place: string;
}
export type KanitSatiri = KanitKaydi & { id: string };
/** Kanıtsız istek: yok; var olan kayıt: numarası; yeni kayıt: yazılacak değer. */
export type KanitSecimi = { tur: "yok" } | { tur: "var"; id: string } | { tur: "yeni"; kayit: KanitKaydi };
type Sonuc = { tamam: true; secim: KanitSecimi } | { tamam: false; neden: string };

const metin = (fd: FormData, ad: string) => String(fd.get(ad) ?? "").replace(/[\s\p{Cc}]+/gu, " ").trim();
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const KANIT_KURULU_DEGIL = "Kanıt kaydı bu veritabanında kurulu değil (20270110090000_core_tas_kanit_olcum); yayındaki plaka ve doğrulama kaydedilemez.";

/** Yalnız stok ya da "hâlâ geçerli" bilgisi: kısa kaynak ve gün. */
export function kisaKaynak(kaynak: string, gun: string, bugun: string): Sonuc {
  const place = kaynak.replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (place.length < 3 || place.length > 500) return { tamam: false, neden: "Bilginin kaynağını yazın (ör. Ali Bey, WhatsApp; en az 3 karakter)." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gun) || Number.isNaN(Date.parse(`${gun}T00:00:00Z`))) return { tamam: false, neden: "Bilginin verildiği tarihi yazın." };
  if (gun > bugun) return { tamam: false, neden: "Tarih ileride olamaz." };
  return { tamam: true, secim: { tur: "yeni", kayit: { kind: "stock", informant: null, channel: null, stated_on: gun, place } } };
}

export function kanitOku(fd: FormData, bugun: string): Sonuc {
  const s = metin(fd, "kanit_secim");
  if (!s) return { tamam: true, secim: { tur: "yok" } };
  if (UUID.test(s)) return { tamam: true, secim: { tur: "var", id: s } };
  if (s === "kisa") return kisaKaynak(metin(fd, "kaynak"), metin(fd, "kaynakTarihi"), bugun);
  if (s !== "yeni") return { tamam: false, neden: "Geçersiz istek." };
  const informant = metin(fd, "bildiren");
  if (informant.length < 3 || informant.length > 120) return { tamam: false, neden: "Bilgiyi ihracatçıdan kimin verdiğini yazın (ad ve görev)." };
  const g = { kanitYolu: metin(fd, "kanitYolu"), kanitTarihi: metin(fd, "kanitTarihi"), kanit: metin(fd, "kanit") };
  const h = Object.values(kanitDenetle(g, bugun));
  if (h.length > 0) return { tamam: false, neden: h.join(" ") };
  return { tamam: true, secim: { tur: "yeni", kayit: { kind: "full", informant, channel: g.kanitYolu, stated_on: g.kanitTarihi, place: g.kanit } } };
}

const ICERIK = ["name_tr", "name_en", "name_ar", "lot", "kind", "finish", "bookmatch"] as const;
const OLCU = ["width_cm", "height_cm", "thickness_mm"] as const;
type Eski = Pick<PanelSatiri, (typeof ICERIK)[number] | (typeof OLCU)[number] | "stock" | "m2_cents" | "status">;

/** Bu kayıt ihracatçının neyi bildirmiş olmasını gerektirir? Taslak ve satılmış plaka kanıt istemez. */
export function kanitGereken(eski: Eski | null, yeni: Omit<Eski, "status">, durum: unknown, yeniFoto: boolean): { icerik: boolean; fiyat: boolean; stok: boolean } {
  if (durum !== "published") return { icerik: false, fiyat: false, stok: false };
  if (eski?.status !== "published") return { icerik: true, fiyat: true, stok: true };
  const fiyat = eski.m2_cents !== yeni.m2_cents;
  return {
    icerik: fiyat || yeniFoto || ICERIK.some((a) => eski[a] !== yeni[a]) || OLCU.some((a) => Number(eski[a]) !== yeni[a]),
    fiyat,
    stok: eski.stock !== yeni.stock,
  };
}

export const kanitOzeti = (k: KanitKaydi) => [k.stated_on.split("-").reverse().join("."), k.informant, k.channel, k.place].filter(Boolean).join(" · ");
/** Formdan dönen değer; bozuksa null. */
export function dogrulamaOku(v: string): { code: string; stock: number; m2_cents: number | null } | null {
  const m = /^([a-z0-9][a-z0-9-]{0,39})\|(\d{1,6})\|(\d{1,9})?$/.exec(v);
  return m && { code: m[1], stock: Number(m[2]), m2_cents: m[3] ? Number(m[3]) : null };
}
/** Doğrulama listesinde plakayı ve ekranda görülen değerlerini taşır. */
export const dogrulamaDegeri = (p: Pick<PanelSatiri, "code" | "stock" | "m2_cents">) => `${p.code}|${p.stock}|${p.m2_cents ?? ""}`;
