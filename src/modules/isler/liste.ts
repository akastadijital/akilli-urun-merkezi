// Sahip: A. İşler: hangi müşteride ne yapılacak, sıra kimde (saf). Görev tablosu yok: liste her açılışta kayıtlardan hesaplanır.
import { dilAdi } from "@/lib/uyum/diller";
import type { KurulumTaslagi, UrunTaslagi } from "@/modules/kurulum/taslak";

export interface IsKilavuzu {
  dil: string;
  revizyon: string;
  durum: "draft" | "published" | "superseded";
  /** Çeviriyse özgün kılavuzun dili ve sürümü */
  kaynak: { dil: string; revizyon: string } | null;
  /** Son onay bağlantısı */
  istek: { durum: "open" | "approved" | "rejected" | "revoked"; olusturma: string; bitis: string; zaman: string | null; not: string | null } | null;
  /** İnsan kontrolü bekleyen çeviri bölümleri (bu kılavuzdan çevrilen): dil → adet */
  kontrol: Record<string, number>;
}
export interface IsUrunu {
  slug: string;
  ad: string;
  yayinda: boolean;
  model3d: string | null;
  /** Onay bekleyen 3D değişikliğinin zamanı */
  taslak3d?: string | null;
  /** Yayındaki 3D modelin üretici onayı kaydı yok (onay kuralından önce yayınlandı) */
  onaysiz3d?: boolean;
  kilavuzlar: IsKilavuzu[];
}
export interface IsFirmasi {
  slug: string;
  ad: string;
  /** Satış demoları ve arşivdekiler girmez. */
  urunler: IsUrunu[];
  taslak: KurulumTaslagi | null;
  /** Açık talepler: adet ve en eskisi */
  talep: { adet: number; enEski: string } | null;
  /** Son teslim; null: hiç teslim edilmedi. */
  teslim: { id: string; zaman: string; icerik: string[] } | null;
}
export interface IsVerisi {
  firmalar: IsFirmasi[];
  /** false: handovers migration'ı uygulanmamış; teslim işleri hesaplanmaz. */
  teslimVar: boolean;
}

export interface Is {
  anahtar: string;
  sira: "biz" | "uretici";
  firma: string;
  firmaAd: string;
  urun: string | null;
  urunAd: string | null;
  ne: string;
  ayrinti: string | null;
  /** Beklenen süre (gün); bilinmiyorsa null */
  gun: number | null;
  dugme: string;
  href: string;
}

const ADIM = ["", "firma bilgileri", "ürünler", "kılavuz yükleme", "kılavuzu işleme", "kontrol", "önizleme", "üretici onayı", "QR"];
const GUN = 86_400_000;
const gunFarki = (a: string, b: number) => Math.max(0, Math.floor((b - Date.parse(a)) / GUN));

/** Teslim edilen içeriğin satırları: yayındaki her kılavuz sürümü ve 3D model. Sıralı; iki teslim böyle karşılaştırılır. */
export function teslimIcerigi(urunler: IsUrunu[]): string[] {
  return urunler
    .filter((u) => u.yayinda)
    .flatMap((u) => [
      ...u.kilavuzlar.filter((k) => k.durum === "published").map((k) => `${u.slug} · ${k.dil.toUpperCase()} · ${k.revizyon}`),
      ...(u.model3d ? [`${u.slug} · 3D · ${u.model3d.split("/").at(-1)}`] : []),
    ])
    .sort();
}

/** Son teslimden sonra değişen satırlar: yeni gelenler, yoksa artık olmayanlar. Boş: değişiklik yok. */
export function teslimdenSonra(once: string[], simdi: string[]): string[] {
  const o = new Set(once);
  const s = new Set(simdi);
  const yeni = simdi.filter((x) => !o.has(x));
  return yeni.length > 0 ? yeni : once.filter((x) => !s.has(x)).map((x) => `${x} (kaldırıldı)`);
}

/**
 * Kılavuzun yeni sürümü yayınlanınca eski sürümün çevirileri yayından düşer (veritabanı kuralı). O dilde yerine hiçbir şey
 * gelmediyse ürün sayfası o dilde kılavuzsuz kalır. Dönen: düşen dil ve çevrileceği özgün kılavuz.
 */
export function dusenCeviriler(u: IsUrunu): { dil: string; kaynak: string }[] {
  const yayinda = u.kilavuzlar.filter((k) => k.durum === "published");
  const guncel = (k: IsKilavuzu) => !k.kaynak || yayinda.some((y) => y.dil === k.kaynak!.dil && y.revizyon === k.kaynak!.revizyon);
  const sonuc = new Map<string, string>();
  for (const k of u.kilavuzlar) {
    if (k.durum !== "superseded" || !k.kaynak || u.kilavuzlar.some((x) => x.dil === k.dil && (x.durum === "published" || (x.durum === "draft" && guncel(x))))) continue;
    const ozgun = yayinda.find((x) => !x.kaynak && x.dil === k.kaynak!.dil);
    if (ozgun) sonuc.set(k.dil, ozgun.dil);
  }
  return [...sonuc].map(([dil, kaynak]) => ({ dil, kaynak }));
}

type Taslak = { is: Omit<Is, "anahtar" | "firma" | "firmaAd">; oncelik: number };

/** Onay bağlantısının durumu bir işe çevrilir; bağlantı yoksa ya da iptal edildiyse null. */
function onayIsi(k: IsKilavuzu, simdi: number): { sira: Is["sira"]; ne: string; ayrinti: string | null; gun: number; dugme: string; oncelik: number } | null {
  const i = k.istek;
  if (!i || k.durum !== "draft") return null;
  if (i.durum === "rejected")
    return { sira: "biz", ne: "Üretici değişiklik istedi", ayrinti: i.not, gun: gunFarki(i.zaman ?? i.olusturma, simdi), dugme: "Notu gör", oncelik: 0 };
  if (i.durum !== "open") return null;
  const kalan = Math.ceil((Date.parse(i.bitis) - simdi) / GUN);
  if (kalan <= 0)
    return { sira: "biz", ne: "Onay bağlantısının süresi doldu", ayrinti: "Yeni bağlantı gönderin", gun: gunFarki(i.bitis, simdi), dugme: "Yenile", oncelik: 2 };
  return { sira: "uretici", ne: "Kılavuz onayı bekleniyor", ayrinti: `Bağlantı ${kalan} gün daha açık`, gun: gunFarki(i.olusturma, simdi), dugme: "Aç", oncelik: 0 };
}

function firmaIsleri(f: IsFirmasi, teslimVar: boolean, simdi: number): Taslak[] {
  const s: Taslak[] = [];
  const urunYolu = (u: UrunTaslagi) => `/admin/kurulum/${f.slug}?urun=${u.slug}&adim=${u.adim}`;
  const t = f.taslak;
  const suren = (t?.veri.urunler ?? []).filter((u) => !u.yayinda);
  const ekle = (oncelik: number, is: Taslak["is"]) => s.push({ oncelik, is });

  if (t && t.veri.urunler.length === 0 && !t.veri.urunEkleme)
    ekle(4, { sira: "biz", urun: null, urunAd: null, ne: "Kurulumu sürdürün", ayrinti: `Sırada: ${ADIM[Math.min(Math.max(t.adim, 1), 2)]}`, gun: gunFarki(t.guncelleme, simdi), dugme: "Sürdür", href: `/admin/kurulum/${f.slug}` });

  for (const u of suren) {
    const urun = { urun: u.slug, urunAd: `${u.ad} ${u.model}`.trim() };
    const k = u.kilavuz && f.urunler.find((x) => x.slug === u.slug)?.kilavuzlar.find((x) => x.dil === u.kilavuz!.dil && x.revizyon === u.kilavuz!.revizyon);
    if (k && u.kilitli && k.durum === "published") {
      ekle(1, { sira: "biz", ...urun, ne: "Üretici onayladı, kılavuz yayında", ayrinti: "Kurulumu tamamlayıp QR'ı alın", gun: k.istek?.zaman ? gunFarki(k.istek.zaman, simdi) : null, dugme: "Tamamla", href: urunYolu(u) });
      continue;
    }
    const o = k && u.kilitli ? onayIsi(k, simdi) : null;
    if (o) {
      ekle(o.oncelik, { ...urun, sira: o.sira, ne: o.ne, ayrinti: o.ayrinti, gun: o.gun, dugme: o.dugme, href: urunYolu(u) });
      continue;
    }
    ekle(4, {
      sira: "biz",
      ...urun,
      ne: u.yeniRevizyon ? "Yeni kılavuz sürümü yarım" : u.adim === 7 ? "Üretici onayına gönderin" : "Kurulumu sürdürün",
      ayrinti: `${u.adim}. adım: ${ADIM[u.adim]}`,
      gun: gunFarki(t!.guncelleme, simdi),
      dugme: "Sürdür",
      href: urunYolu(u),
    });
  }

  for (const u of f.urunler) {
    const urun = { urun: u.slug, urunAd: u.ad };
    const ceviriYolu = (kaynak: string, dil: string) => `/admin/firmalar/${f.slug}/ceviri/${u.slug}?kaynak=${kaynak}&dil=${dil}`;
    for (const k of u.kilavuzlar) {
      for (const [dil, adet] of k.durum === "published" ? Object.entries(k.kontrol) : [])
        ekle(5, { sira: "biz", ...urun, ne: `${dilAdi(dil)} çeviriyi kontrol edin`, ayrinti: `${adet} bölüm bekliyor`, gun: null, dugme: "Kontrol et", href: ceviriYolu(k.dil, dil) });
      if (!k.kaynak) continue;
      // Kaynağı eskiyen çeviri taslağı yayınlanamaz; iş sayılmaz (yeni sürümden yeniden çevrilir).
      if (!u.kilavuzlar.some((x) => x.durum === "published" && x.dil === k.kaynak!.dil && x.revizyon === k.kaynak!.revizyon)) continue;
      const o = onayIsi(k, simdi);
      if (o) ekle(o.oncelik, { ...urun, sira: o.sira, ne: `${dilAdi(k.dil)} çeviri: ${o.ne.toLocaleLowerCase("tr")}`, ayrinti: o.ayrinti, gun: o.gun, dugme: o.dugme, href: ceviriYolu(k.kaynak.dil, k.dil) });
      else if (k.durum === "draft")
        ekle(5, { sira: "biz", ...urun, ne: `${dilAdi(k.dil)} çeviriyi onaya gönderin`, ayrinti: "Taslak hazır", gun: null, dugme: "Aç", href: ceviriYolu(k.kaynak.dil, k.dil) });
    }
    const model = { sira: "biz" as const, ...urun, href: `/admin/firmalar/${f.slug}/3d/${u.slug}` };
    if (u.taslak3d) ekle(5, { ...model, ne: "3D değişikliği üretici onayı bekliyor", ayrinti: "Onay kaydedilene kadar ürün sayfası değişmez", gun: gunFarki(u.taslak3d, simdi), dugme: "Aç" });
    else if (u.onaysiz3d) ekle(5, { ...model, ne: "3D modelin onay kaydı yok", ayrinti: "Onay kuralından önce yayınlandı; üreticinin onayını kaydedin", gun: null, dugme: "Onayı kaydet" });
    if (u.yayinda)
      for (const d of dusenCeviriler(u))
        ekle(5, { sira: "biz", ...urun, ne: `${dilAdi(d.dil)} kılavuz yayından düştü`, ayrinti: "Kılavuzun yeni sürümü çıktı; yeniden çevirin", gun: null, dugme: "Yeniden çevir", href: ceviriYolu(d.kaynak, d.dil) });
  }

  if (f.talep)
    ekle(3, { sira: "biz", urun: null, urunAd: null, ne: `${f.talep.adet} açık talep`, ayrinti: "Servis, yedek parça ya da üreticinin isteği", gun: gunFarki(f.talep.enEski, simdi), dugme: "Taleplere git", href: `/admin/talepler?firma=${f.slug}` });

  const icerik = teslimIcerigi(f.urunler);
  if (teslimVar && icerik.length > 0) {
    const ortak = { sira: "biz" as const, urun: null, urunAd: null, href: `/admin/firmalar/${f.slug}#teslim` };
    if (f.teslim) {
      const fark = teslimdenSonra(f.teslim.icerik, icerik);
      if (fark.length > 0)
        ekle(6, { ...ortak, ne: "Teslimden sonra değişti", ayrinti: fark.slice(0, 3).join(", ") + (fark.length > 3 ? ` ve ${fark.length - 3} değişiklik daha` : ""), gun: null, dugme: "Yeniden teslim et" });
    } else if (suren.length === 0) ekle(6, { ...ortak, ne: "Teslime hazır", ayrinti: "Bütün ürünler yayında, paket henüz verilmedi", gun: null, dugme: "Teslim et" });
  }
  return s;
}

/** Önce acil olan: ret, tamamlanacak onay, süresi dolan bağlantı, talep, yarım kurulum, çeviri, teslim. Aynı öncelikte en çok bekleyen önce. */
export function isListesi(v: IsVerisi, simdi: Date): Is[] {
  return v.firmalar
    .flatMap((f) => firmaIsleri(f, v.teslimVar, simdi.getTime()).map((x, i) => ({ oncelik: x.oncelik, is: { ...x.is, anahtar: `${f.slug}-${i}`, firma: f.slug, firmaAd: f.ad } })))
    .sort((a, b) => a.oncelik - b.oncelik || (b.is.gun ?? -1) - (a.is.gun ?? -1) || a.is.firmaAd.localeCompare(b.is.firmaAd, "tr"))
    .map((x) => x.is);
}
