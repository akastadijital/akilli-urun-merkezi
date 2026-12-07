// Sahip: B. /admin huni paneli verisi. YALNIZCA sunucuda: servis rolüyle huni_ozet / olay_gunluk çağırır
// (migration 20261208090000_ext_huni.sql). Yalnızca sayılar gelir; oturum kimliği panele hiç ulaşmaz.
import { getServiceSupabase } from "../../lib/supabase";

export const ARALIKLAR = [7, 30, 90] as const;
export type Aralik = (typeof ARALIKLAR)[number];

export interface OzetSatir {
  product_id: string;
  acilis: number;
  pdf_indirme: number;
  soru: number;
  aktarim: number;
  goruntu_3d: number;
  ar: number;
  teklif: number;
  acilis_3d: number;
  acilis_3d_teklif: number;
}

export interface UrunAdi {
  id: string;
  slug: string;
  name: string;
  model: string;
}

export interface HuniSatiri extends Omit<OzetSatir, "product_id"> {
  slug: string;
  ad: string;
  /** Açılışların yüzde kaçı 3D'yi açtı; açılış yoksa null. */
  oran3d: number | null;
  /** 3D açanların yüzde kaçı teklif istedi; 3D yoksa null. */
  oranTeklif: number | null;
}

export type Toplam = Omit<HuniSatiri, "slug" | "ad">;

export type HuniVerisi =
  | { durum: "anahtar-yok" }
  | { durum: "hata"; mesaj: string }
  | {
      durum: "tamam";
      /** Supabase bağlı değil: gösterilen sayılar örnektir (src/lib/demo-data.ts ile aynı mantık). */
      ornek: boolean;
      aralik: Aralik;
      satirlar: HuniSatiri[];
      toplam: Toplam;
      gunluk: { gun: string; acilis: number }[];
    };

const SAYILAR = [
  "acilis",
  "pdf_indirme",
  "soru",
  "aktarim",
  "goruntu_3d",
  "ar",
  "teklif",
  "acilis_3d",
  "acilis_3d_teklif",
] as const;

const oran = (pay: number, payda: number) => (payda > 0 ? Math.round((pay / payda) * 1000) / 10 : null);

function oranli<T extends Omit<OzetSatir, "product_id">>(s: T) {
  return { ...s, oran3d: oran(s.acilis_3d, s.acilis), oranTeklif: oran(s.acilis_3d_teklif, s.acilis_3d) };
}

/** Postgres bigint'leri metin gelebilir: sayıya çevirir. */
export function sayiyaCevir(r: Record<string, unknown>): OzetSatir {
  const s = { product_id: String(r.product_id) } as OzetSatir;
  for (const k of SAYILAR) s[k] = Number(r[k] ?? 0);
  return s;
}

/** Özet satırlarını ürün adlarıyla birleştirir, oranları hesaplar, açılışa göre sıralar; toplamı verir. */
export function huniHesapla(ozet: OzetSatir[], urunler: UrunAdi[]): { satirlar: HuniSatiri[]; toplam: Toplam } {
  const adlar = new Map(urunler.map((u) => [u.id, u]));
  const satirlar = ozet
    .map(({ product_id, ...sayilar }) => {
      const u = adlar.get(product_id);
      return { slug: u?.slug ?? product_id, ad: u ? `${u.name} (${u.model})` : product_id, ...oranli(sayilar) };
    })
    .sort((a, b) => b.acilis - a.acilis || b.goruntu_3d - a.goruntu_3d || a.slug.localeCompare(b.slug));

  const bos = Object.fromEntries(SAYILAR.map((k) => [k, 0])) as Omit<OzetSatir, "product_id">;
  const toplamSayi = ozet.reduce((t, s) => {
    for (const k of SAYILAR) t[k] += s[k];
    return t;
  }, bos);
  return { satirlar, toplam: oranli(toplamSayi) };
}

/** Günlük açılışları aralığın her günü için (boş günler 0) eskiden yeniye dizer. gun: YYYY-AA-GG (İstanbul). */
export function gunlukDoldur(
  kayitlar: { gun: string; event: string; oturum: number }[],
  bugun: string,
  gunSayisi: number,
): { gun: string; acilis: number }[] {
  const acilis = new Map(kayitlar.filter((k) => k.event === "open").map((k) => [k.gun, k.oturum]));
  const son = new Date(`${bugun}T00:00:00Z`);
  return Array.from({ length: gunSayisi }, (_, i) => {
    const d = new Date(son);
    d.setUTCDate(son.getUTCDate() - (gunSayisi - 1 - i));
    const gun = d.toISOString().slice(0, 10);
    return { gun, acilis: acilis.get(gun) ?? 0 };
  });
}

/** İstanbul saatine göre bugünün tarihi (YYYY-AA-GG). */
export function istanbulBugun(simdi: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(simdi);
}

/** Supabase hiç bağlı değilken (örnek veri modu) paneli dolduran sabit, gerçek olmayan sayılar. */
export function ornekHuni(aralik: Aralik, bugun: string): Extract<HuniVerisi, { durum: "tamam" }> {
  const k = aralik / 30;
  const r = (n: number) => Math.round(n * k);
  const ozet = [
    sayiyaCevir({
      product_id: "ornek-1",
      acilis: r(240),
      pdf_indirme: r(96),
      soru: r(58),
      aktarim: r(9),
      goruntu_3d: r(104),
      ar: r(12),
      teklif: r(21),
      acilis_3d: r(88),
      acilis_3d_teklif: r(17),
    }),
  ];
  const { satirlar, toplam } = huniHesapla(ozet, [
    { id: "ornek-1", slug: "pk-200", name: "Paketleme Makinesi", model: "PK-200" },
  ]);
  // Hafta içi daha yüksek, sabit desenli günlük açılış.
  const gunluk = gunlukDoldur([], bugun, aralik).map((g, i) => ({ ...g, acilis: 4 + ((i * 7) % 9) + (i % 7 < 5 ? 3 : 0) }));
  return { durum: "tamam", ornek: true, aralik, satirlar, toplam, gunluk };
}

export async function huniVerisi(aralik: Aralik, simdi = new Date()): Promise<HuniVerisi> {
  const bugun = istanbulBugun(simdi);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return ornekHuni(aralik, bugun);
  const db = getServiceSupabase();
  if (!db) return { durum: "anahtar-yok" };

  // Aralığın ilk günü İstanbul gece yarısından başlar (UTC+3, yaz saati yok).
  const ilk = new Date(`${bugun}T00:00:00+03:00`);
  ilk.setUTCDate(ilk.getUTCDate() - (aralik - 1));
  const parametre = { baslangic: ilk.toISOString(), bitis: simdi.toISOString() };

  const [ozet, gunluk, urunler] = await Promise.all([
    db.rpc("huni_ozet", parametre),
    db.rpc("olay_gunluk", parametre),
    db.from("products").select("id, slug, name, model"),
  ]);
  const hata = ozet.error ?? gunluk.error ?? urunler.error;
  if (hata) return { durum: "hata", mesaj: hata.message };

  const { satirlar, toplam } = huniHesapla(
    ((ozet.data ?? []) as Record<string, unknown>[]).map(sayiyaCevir),
    (urunler.data ?? []) as UrunAdi[],
  );
  const gunlukKayit = ((gunluk.data ?? []) as Record<string, unknown>[]).map((r) => ({
    gun: String(r.gun),
    event: String(r.event),
    oturum: Number(r.oturum),
  }));
  return { durum: "tamam", ornek: false, aralik, satirlar, toplam, gunluk: gunlukDoldur(gunlukKayit, bugun, aralik) };
}
