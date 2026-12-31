// Sahip: B. Firma bazlı dönem raporu (aylık rapor + pilot dönem sonu raporu). YALNIZCA sunucuda:
// servis rolüyle rapor_ozet (migration 20261208110000_ext_aylik_rapor.sql). Yalnızca sayı ve konu özeti; kişisel veri yok.
import { olcumBasi } from "../../lib/saklama";
import { getServiceSupabase } from "../../lib/supabase";
import { istanbulBugun } from "./huni";

// Türkiye 2016'dan beri sabit UTC+3 (yaz saati yok): dönem sınırları İstanbul gece yarısı.
const TR = "+03:00";
const AY = /^(\d{4})-(0[1-9]|1[0-2])$/;
const GUN = /^\d{4}-\d{2}-\d{2}$/;

export interface Donem {
  tur: "ay" | "pilot";
  /** YYYY-AA-GG, dahil */
  bas: string;
  /** YYYY-AA-GG, hariç */
  bit: string;
  etiket: string;
}

const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

function gecerliGun(t: string): boolean {
  if (!GUN.test(t)) return false;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

function gunEkle(t: string, n: number): string {
  const d = new Date(`${t}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function tarihYaz(t: string): string {
  const [y, m, g] = t.split("-").map(Number);
  return `${g} ${AYLAR[m - 1]} ${y}`;
}

/** "2026-12" → Aralık 2026 (aylık rapor). */
export function ayDonemi(ay: string): Donem | null {
  const m = AY.exec(ay);
  if (!m) return null;
  const y = Number(m[1]);
  const a = Number(m[2]);
  const bas = `${m[1]}-${m[2]}-01`;
  const bit = a === 12 ? `${y + 1}-01-01` : `${m[1]}-${String(a + 1).padStart(2, "0")}-01`;
  return { tur: "ay", bas, bit, etiket: `${AYLAR[a - 1]} ${y}` };
}

/** Pilot dönemi: bas ve son dahil (en fazla 366 gün). */
export function pilotDonemi(bas: string, son: string): Donem | null {
  if (!gecerliGun(bas) || !gecerliGun(son) || son < bas) return null;
  const bit = gunEkle(son, 1);
  if ((Date.parse(bit) - Date.parse(bas)) / 86_400_000 > 366) return null;
  return { tur: "pilot", bas, bit, etiket: `${tarihYaz(bas)} – ${tarihYaz(son)}` };
}

/**
 * Süren dönem bugünle kırpılır (bugün dahil): yarım ay tam bir önceki ayla karşılaştırılmasın. Bitmiş ya da henüz
 * başlamamış dönem aynen döner. bugun: İstanbul tarihi, YYYY-AA-GG.
 */
export function kirpilmisDonem(d: Donem, bugun: string): Donem {
  const yarin = gunEkle(bugun, 1);
  if (!gecerliGun(bugun) || bugun < d.bas || yarin >= d.bit) return d;
  const sonGun = tarihYaz(bugun);
  const etiket = d.tur === "ay" ? `${d.etiket} (${tarihYaz(d.bas).split(" ")[0]}–${sonGun}, sürüyor)` : `${tarihYaz(d.bas)} – ${sonGun} (sürüyor)`;
  return { ...d, bit: yarin, etiket };
}

/** Dönemin son günü (dahil); `bit` hariç tutulan gündür. */
export const sonGun = (d: Donem): string => gunEkle(d.bit, -1);

/** Aynı uzunlukta bir önceki dönem (aylıkta bir önceki takvim ayı; kırpılmış ayda o ayın aynı sayıda ilk günü). */
export function oncekiDonem(d: Donem): Donem {
  if (d.tur === "ay") {
    const [y, m] = d.bas.split("-").map(Number);
    const onceki = ayDonemi(m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`)!;
    const tam = ayDonemi(d.bas.slice(0, 7))!;
    if (d.bit === tam.bit) return onceki;
    const gun = Math.round((Date.parse(d.bit) - Date.parse(d.bas)) / 86_400_000);
    const bit = gunEkle(onceki.bas, gun) < onceki.bit ? gunEkle(onceki.bas, gun) : onceki.bit;
    return { ...onceki, bit, etiket: `${tarihYaz(onceki.bas)} – ${tarihYaz(gunEkle(bit, -1))}` };
  }
  const gun = Math.round((Date.parse(d.bit) - Date.parse(d.bas)) / 86_400_000);
  const bas = gunEkle(d.bas, -gun);
  return { tur: "pilot", bas, bit: d.bas, etiket: `${tarihYaz(bas)} – ${tarihYaz(gunEkle(d.bas, -1))}` };
}

export interface RaporUrun {
  slug: string;
  ad: string;
  model: string;
  acilis: number;
  pdf: number;
  soru_oturum: number;
  aktarim_oturum: number;
  goruntu_3d: number;
  ar: number;
  teklif: number;
}

export interface RaporHam {
  firma: { slug: string; ad: string };
  urunler: RaporUrun[];
  ulkeler: { ulke: string; oturum: number }[];
  diller: { dil: string; oturum: number }[];
  sohbet: { soru: number; kaynakli: number; aktarim: number; riskli: number; yabanci_dil: number };
  konular: { konu: string; soru: number }[];
  aktarim_konulari: { konu: string; soru: number }[];
  kilavuzlar: { urun: string; dil: string; revizyon: string; yayin: string | null; durum: "published" | "superseded" }[];
}

export interface BolumSatiri {
  urun: string;
  model: string;
  /** Kılavuzun dili (çeviride açılan bölüm kaynak kılavuza yazılır) */
  dil: string;
  /** null = arıza kodları tablosu */
  bolum: string | null;
  sayfa: number | null;
  oturum: number;
}

/** Sayfada okunan kılavuz bölümleri (migration 20261227090000_core_bolum_olcumu.sql, rapor_bolumleri). */
export interface BolumOzeti {
  /** En az bir bölüm açan oturum */
  okuyan: number;
  bolumler: BolumSatiri[];
}

export interface BayiSatiri {
  ad: string;
  ar: number;
  teklif: number;
}

/** Bayi bağlantısından gelen ilgi, çoktan aza (oturum ve ürün başına bir ilgi). */
export function bayiKirilimi(satirlar: { kind: string; dealers: { name: string } | null }[]): BayiSatiri[] {
  const m = new Map<string, BayiSatiri>();
  for (const s of satirlar) {
    if (!s.dealers) continue;
    const b = m.get(s.dealers.name) ?? { ad: s.dealers.name, ar: 0, teklif: 0 };
    if (s.kind === "teklif") b.teklif++;
    else b.ar++;
    m.set(b.ad, b);
  }
  return [...m.values()].sort((a, b) => b.teklif - a.teklif || b.ar - a.ar || a.ad.localeCompare(b.ad, "tr"));
}

export interface Gosterge {
  ad: string;
  deger: number;
  /** null: önceki dönem okunamadı ya da saklama süresi dolduğu için silindi */
  onceki: number | null;
  /** Önceki döneme göre yüzde değişim; önceki 0 ya da yoksa null. */
  degisim: number | null;
}

export interface Rapor extends RaporHam {
  donem: Donem;
  oncekiDonem: Donem;
  toplam: Omit<RaporUrun, "slug" | "ad" | "model">;
  /** Önceki dönemin toplamları; okunamadıysa null. */
  onceki: { toplam: Omit<RaporUrun, "slug" | "ad" | "model">; sohbet: RaporHam["sohbet"] } | null;
  /** null: ölçüm okunamadı (migration uygulanmamış ortam) */
  bolumler: BolumOzeti | null;
  /** Bayi bağlantısından gelen ilgi; bayisi olmayan firmada boş */
  bayiler: BayiSatiri[];
  gostergeler: Gosterge[];
  ozet: string[];
}

const sayilar = ["acilis", "pdf", "soru_oturum", "aktarim_oturum", "goruntu_3d", "ar", "teklif"] as const;

function toplamAl(u: RaporUrun[]): Rapor["toplam"] {
  const t = Object.fromEntries(sayilar.map((k) => [k, 0])) as Rapor["toplam"];
  for (const x of u) for (const k of sayilar) t[k] += Number(x[k]) || 0;
  return t;
}

/** Postgres jsonb sayıları number gelir, ama savunmacı olalım. */
function normalize(r: RaporHam): RaporHam {
  const n = (v: unknown) => Number(v) || 0;
  return {
    ...r,
    urunler: r.urunler.map((u) => ({ ...u, ...Object.fromEntries(sayilar.map((k) => [k, n(u[k])])) }) as RaporUrun),
    ulkeler: r.ulkeler.map((x) => ({ ...x, oturum: n(x.oturum) })),
    diller: r.diller.map((x) => ({ ...x, oturum: n(x.oturum) })),
    sohbet: {
      soru: n(r.sohbet.soru),
      kaynakli: n(r.sohbet.kaynakli),
      aktarim: n(r.sohbet.aktarim),
      riskli: n(r.sohbet.riskli),
      yabanci_dil: n(r.sohbet.yabanci_dil),
    },
    konular: r.konular.map((x) => ({ ...x, soru: n(x.soru) })),
    aktarim_konulari: r.aktarim_konulari.map((x) => ({ ...x, soru: n(x.soru) })),
  };
}

const yuzdeDegisim = (simdi: number, once: number) => (once > 0 ? Math.round(((simdi - once) / once) * 100) : null);
const fmt = new Intl.NumberFormat("tr-TR");

/** Ham veriden raporu kurar: toplam, önceki dönemle 3 gösterge, üstteki 3 satırlık özet. */
export function raporKur(ham: RaporHam, onceki: RaporHam | null, donem: Donem, bolumler: BolumOzeti | null = null, bayiler: BayiSatiri[] = []): Rapor {
  const r = normalize(ham);
  const o = onceki ? normalize(onceki) : null;
  const toplam = toplamAl(r.urunler);
  const oT = o ? toplamAl(o.urunler) : null;

  const gostergeler: Gosterge[] = [
    { ad: "QR açılışı", deger: toplam.acilis, onceki: oT ? oT.acilis : null },
    { ad: "Kılavuzdan cevaplanan soru", deger: r.sohbet.kaynakli, onceki: o ? o.sohbet.kaynakli : null },
    { ad: "Teklif isteği", deger: toplam.teklif, onceki: oT ? oT.teklif : null },
  ].map((g) => ({ ...g, degisim: g.onceki === null ? null : yuzdeDegisim(g.deger, g.onceki) }));

  const s = r.sohbet;
  const donemAdi = donem.tur === "ay" ? "Bu ay" : "Pilot döneminde";
  const ozet: string[] = [];
  if (s.soru === 0) {
    ozet.push(`${donemAdi} asistana soru sorulmadı; QR ${fmt.format(toplam.acilis)} kez açıldı.`);
  } else {
    ozet.push(
      `${donemAdi} asistan ${fmt.format(s.kaynakli)} soruyu kılavuzdan, sayfa numarasıyla cevapladı` +
        (s.yabanci_dil > 0 ? ` (sorulan ${fmt.format(s.soru)} sorunun ${fmt.format(s.yabanci_dil)} tanesi yabancı dilde).` : "."),
    );
  }
  ozet.push(
    s.aktarim > 0
      ? `${fmt.format(s.aktarim)} soru uydurulmadan servisinize aktarıldı (kılavuzda olmayan bilgi, fiyat ya da çözülemeyen arıza).`
      : "Servise aktarılan soru olmadı.",
  );
  ozet.push(
    r.konular[0]
      ? `En sık konu: ${r.konular[0].konu} (${fmt.format(r.konular[0].soru)} soru).`
      : `QR ${fmt.format(toplam.acilis)} kez açıldı, ${fmt.format(toplam.pdf)} kez PDF indirildi.`,
  );

  return { ...r, donem, oncekiDonem: oncekiDonem(donem), toplam, onceki: o && oT ? { toplam: oT, sohbet: o.sohbet } : null, bolumler, bayiler, gostergeler, ozet };
}

/** Supabase bağlı değilken (örnek veri modu) raporu dolduran sabit, gerçek olmayan sayılar. */
export function ornekRaporHam(firmaSlug: string, olcek = 1): RaporHam | null {
  if (firmaSlug !== "ornek-makine") return null;
  const r = (n: number) => Math.round(n * olcek);
  return {
    firma: { slug: "ornek-makine", ad: "Örnek Makine A.Ş." },
    urunler: [
      { slug: "pk-200", ad: "Paketleme Makinesi", model: "PK-200", acilis: r(240), pdf: r(96), soru_oturum: r(41), aktarim_oturum: r(7), goruntu_3d: r(104), ar: r(12), teklif: r(21) },
    ],
    ulkeler: [
      { ulke: "DE", oturum: r(98) },
      { ulke: "TR", oturum: r(61) },
      { ulke: "PL", oturum: r(37) },
      { ulke: "FR", oturum: r(24) },
      { ulke: "??", oturum: r(20) },
    ],
    diller: [
      { dil: "de", oturum: r(102) },
      { dil: "tr", oturum: r(61) },
      { dil: "en", oturum: r(77) },
    ],
    sohbet: { soru: r(58), kaynakli: r(49), aktarim: r(9), riskli: r(11), yabanci_dil: r(40) },
    konular: [
      { konu: "Bant sıkışması (E-12)", soru: r(17) },
      { konu: "Basınç sensörü bakımı", soru: r(11) },
      { konu: "Günlük temizlik", soru: r(8) },
      { konu: "Sıcaklık alarmı (E-07)", soru: r(7) },
      { konu: "Acil stop butonu", soru: r(6) },
    ],
    aktarim_konulari: [],
    kilavuzlar: [
      { urun: "pk-200", dil: "de", revizyon: "Rev. 1.0", yayin: "2026-12-07", durum: "published" },
      { urun: "pk-200", dil: "en", revizyon: "Rev. 1.0", yayin: "2026-12-07", durum: "published" },
      { urun: "pk-200", dil: "tr", revizyon: "Rev. 1.0", yayin: "2026-12-07", durum: "published" },
    ],
  };
}

/** Örnek veri: `ornekRaporHam` ile aynı kurgusal firma. */
export const ornekBolumler: BolumOzeti = {
  okuyan: 87,
  bolumler: [
    { urun: "pk-200", model: "PK-200", dil: "tr", bolum: null, sayfa: null, oturum: 41 },
    { urun: "pk-200", model: "PK-200", dil: "tr", bolum: "Bant sıkışması (E-12)", sayfa: 21, oturum: 33 },
    { urun: "pk-200", model: "PK-200", dil: "tr", bolum: "Basınç sensörü bakımı", sayfa: 15, oturum: 19 },
    { urun: "pk-200", model: "PK-200", dil: "tr", bolum: "Günlük temizlik", sayfa: 12, oturum: 14 },
  ],
};

export type RaporVerisi =
  | { durum: "anahtar-yok" }
  | { durum: "firma-yok" }
  | { durum: "hata"; mesaj: string }
  | { durum: "tamam"; ornek: boolean; rapor: Rapor };

export async function raporVerisi(firmaSlug: string, donem: Donem): Promise<RaporVerisi> {
  const onceki = oncekiDonem(donem);
  // Silinmiş dönem sıfır görünürdü ("%∞ artış"): karşılaştırma hiç yapılmaz.
  const onceSilindi = onceki.bas < olcumBasi(istanbulBugun(new Date()));
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const ham = ornekRaporHam(firmaSlug);
    if (!ham) return { durum: "firma-yok" };
    return { durum: "tamam", ornek: true, rapor: raporKur(ham, ornekRaporHam(firmaSlug, 0.8), donem, ornekBolumler, [{ ad: "Örnek Bayi GmbH", ar: 5, teklif: 8 }]) };
  }
  const db = getServiceSupabase();
  if (!db) return { durum: "anahtar-yok" };

  const cagir = (ad: "rapor_ozet" | "rapor_bolumleri", d: Donem) =>
    db.rpc(ad, { firma: firmaSlug, baslangic: `${d.bas}T00:00:00${TR}`, bitis: `${d.bit}T00:00:00${TR}` });
  const ilgi = async () => {
    const r = await db
      .from("leads")
      .select("kind, dealers!inner(name), products!inner(companies!inner(slug))")
      .eq("products.companies.slug", firmaSlug)
      .gte("created_at", `${donem.bas}T00:00:00${TR}`)
      .lt("created_at", `${donem.bit}T00:00:00${TR}`)
      .limit(1000)
      .returns<{ kind: string; dealers: { name: string } | null }[]>();
    return r.error ? [] : bayiKirilimi(r.data);
  };
  const [simdi, once, bolumler, bayiler] = await Promise.all([cagir("rapor_ozet", donem), cagir("rapor_ozet", onceki), cagir("rapor_bolumleri", donem), ilgi()]);
  if (simdi.error) return { durum: "hata", mesaj: simdi.error.message };
  if (!simdi.data) return { durum: "firma-yok" };
  return {
    durum: "tamam",
    ornek: false,
    rapor: raporKur(simdi.data as RaporHam, once.error || onceSilindi ? null : (once.data as RaporHam | null), donem, bolumler.error ? null : (bolumler.data as BolumOzeti | null), bayiler),
  };
}

/** İstenen dönem: pilot tarihleri, ay ya da içinde bulunulan ay. Geçersizse bu ay + kullanıcıya söylenecek neden. */
export function donemOku(a: { ay?: string; bas?: string; son?: string }, bugun: string): { donem: Donem; hata?: string } {
  const buAy = ayDonemi(bugun.slice(0, 7))!;
  const silindi = (d: Donem) =>
    d.bas < olcumBasi(bugun) ? { donem: buAy, hata: `${tarihYaz(olcumBasi(bugun))} öncesinin kayıtları, saklama süresi dolduğu için silindi. Bu ay gösteriliyor.` } : { donem: d };
  if (a.bas || a.son) {
    const d = pilotDonemi(a.bas ?? "", a.son ?? "");
    return d ? silindi(d) : { donem: buAy, hata: "Pilot tarihleri geçersiz (başlangıç ≤ bitiş, en fazla 1 yıl). Bu ay gösteriliyor." };
  }
  if (!a.ay) return { donem: buAy };
  const d = ayDonemi(a.ay);
  return d ? silindi(d) : { donem: buAy, hata: "Ay YYYY-AA olmalı. Bu ay gösteriliyor." };
}

/** Rapor dizini için firmalar (servis rolü). Örnek veri modunda örnek firma. */
export async function raporFirmalari(): Promise<{ slug: string; ad: string }[] | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return [{ slug: "ornek-makine", ad: "Örnek Makine A.Ş." }];
  const db = getServiceSupabase();
  if (!db) return null;
  const { data, error } = await db.from("companies").select("slug, name").order("name");
  if (error || !data) return null;
  return data.map((f) => ({ slug: f.slug as string, ad: f.name as string }));
}
