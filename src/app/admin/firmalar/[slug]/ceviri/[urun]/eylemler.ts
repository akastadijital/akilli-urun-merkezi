"use server";
// Panel "Kılavuz çevirisi" eylemleri. Her eylem yetkiyi ayrıca denetler (proxy atlanırsa); firma, ürün, kaynak ve dil her
// seferinde veritabanından doğrulanır. Çeviri taslak kılavuza yalnızca bütün öğeler hazırken döner; yayın üretici onayıyla.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { SITE_URL } from "@/app/(site)/site";
import { ButceAsildi, onbelleksizCalistir } from "@/lib/ai/butce";
import { pickProvider } from "@/lib/ai/provider";
import { metinleriCevir } from "@/lib/ceviri/cevir";
import { adCiftleri } from "@/lib/ceviri/parca-adi";
import { gecenTerimler, terimGecerli, terimListesiCikar, type UrunTerimi } from "@/lib/ceviri/terim-listesi";
import { kaynakDiliMi, sayfaDiliMi } from "@/lib/i18n";
import type { Paket } from "@/lib/manual/paket";
import { bugunTr } from "@/lib/tarih";
import type { SayfaDili } from "@/lib/types";
import { ceviriPaketi, dagit, insanKusurlari, kalanKusurlar, metinListesi, nedenTr, siradakiler, type Metinler, type Oge } from "@/modules/ceviri/oge";
import { ANAHTAR_YOK, ceviriBaglami, ceviriOgeleri, ceviriSil, insanYaz, makineYaz, taslakDurumu, terimOku, terimYaz, type CeviriBaglami } from "@/modules/ceviri/veri";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { kilavuzAktar, kilavuzYayinla, servisVar } from "@/modules/kurulum/cekirdek";
import { dosyaYukle } from "@/modules/kurulum/dosya";
import { onayDenetle, onaylayanMetni } from "@/modules/kurulum/onay";
import { kanitDenetle, kanitMetni } from "@/lib/onay-kaniti";
import { istanbulBugun } from "@/modules/olcum/huni";
import { istekDurumu, istekOlustur } from "@/modules/onay/deposu";
import { panelEngeli } from "@/modules/onay/engel";
import { jetonUret, onayAdresi } from "@/modules/onay/jeton";
import type { FormDurumu } from "../../../../kurulum/_bilesen/durum";
import { adminYetkisi } from "../../../../yetki";

export interface CeviriAdresi {
  firma: string;
  urun: string;
  kaynak: string;
  dil: string;
}
export type IlerlemeSonucu = { tamam: true; toplam: number; hazir: number; kontrol: number; kalan: number } | { tamam: false; neden: string };
export type OgeSonucu = { tamam: true } | { tamam: false; neden: string; kusurlar?: string[] };

type Yuk = { b: CeviriBaglami; kaynak: NonNullable<CeviriBaglami["kaynak"]>; dil: SayfaDili; ogeler: Oge[] };

/** Yetki + anahtar + adres denetimi; öğeleri okur. */
async function yukle(a: CeviriAdresi): Promise<Yuk | { neden: string }> {
  if (adminYetkisi((await headers()).get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) !== "izin") return { neden: "Yetkisiz." };
  if (!servisVar()) return { neden: ANAHTAR_YOK };
  if ([a?.firma, a?.urun, a?.kaynak, a?.dil].some((x) => typeof x !== "string") || !kaynakDiliMi(a.kaynak) || !sayfaDiliMi(a.dil)) return { neden: "Geçersiz istek." };
  const b = await ceviriBaglami(a.firma, a.urun, a.kaynak);
  if (!b) return { neden: "Ürün bulunamadı." };
  if (b.durum === "yok") return { neden: b.neden };
  const { kaynak, diller } = b.veri;
  // Kaynak bu arada yayından kalktıysa başka dile sessizce geçilmez.
  if (!kaynak || kaynak.dil !== a.kaynak) return { neden: "Kaynak kılavuz yayında değil; sayfayı yenileyin." };
  if (!diller.some((d) => d.dil === a.dil)) return { neden: "Üreticinin bu dilde kendi kılavuzu var; çeviri yapılmaz." };
  const o = await ceviriOgeleri(b.veri, a.dil);
  if (o.durum === "yok") return { neden: o.neden };
  return { b: b.veri, kaynak, dil: a.dil, ogeler: o.veri };
}

const yol = (a: { firma: string; urun: string }) => `/admin/firmalar/${a.firma}/ceviri/${a.urun}`;
const formAdresi = (fd: FormData): CeviriAdresi => {
  const al = (k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");
  return { firma: al("firma"), urun: al("urun"), kaynak: al("kaynak"), dil: al("dil") };
};

/** Sıradaki birkaç öğeyi çevirip kaydeder. İstemci kalan 0 olana kadar yeniden çağırır; yarıda kesilen iş kaldığı yerden sürer. */
export async function ceviriIlerlet(a: CeviriAdresi): Promise<IlerlemeSonucu> {
  const y = await yukle(a);
  if ("neden" in y) return { tamam: false, neden: y.neden };
  const secilen = siradakiler(y.ogeler);
  const say = (d: Oge["durum"][]) => y.ogeler.filter((o) => d.includes(o.durum)).length;
  let hazir = say(["auto", "human"]);
  let kontrol = say(["review"]);
  if (secilen.length > 0) {
    const llm = pickProvider();
    if (!llm) return { tamam: false, neden: "Yapay zekâ anahtarı yok; çeviri başlatılamaz." };
    const liste = await terimOku(y.kaynak.id, y.dil);
    if (liste.durum === "yok") return { tamam: false, neden: liste.neden };
    const urun = `${y.b.urun.ad} (${y.b.urun.model})`;
    let sonuclar;
    try {
      let terimler = liste.veri;
      if (!terimler) {
        // Çeviriden önce, bütün kılavuza bakarak: makinenin ve parçaların adı her bölümde aynı olsun.
        const ilk = await onbelleksizCalistir(() => terimListesiCikar(llm, urun, metinListesi(y.ogeler), y.kaynak.dil, y.dil));
        const k = await terimYaz(y.kaynak.id, y.dil, ilk, true);
        if (!k.tamam) return k;
        const son = await terimOku(y.kaynak.id, y.dil);
        terimler = son.durum === "tamam" && son.veri ? son.veri : ilk;
      }
      const adlar = y.ogeler.flatMap((o) => (o.ceviri ? adCiftleri(o.kaynak.metin, o.ceviri.metin) : []));
      const bilgi = { urun, terimler, adlar };
      // Önbelleksiz: "yeniden çevir" aynı reddedilen cevabı geri getirmesin.
      sonuclar = dagit(secilen, await onbelleksizCalistir(() => metinleriCevir(llm, metinListesi(secilen), y.kaynak.dil, y.dil, bilgi)));
    } catch (e) {
      console.error("kılavuz çevirisi:", e instanceof Error ? e.message : e);
      return { tamam: false, neden: e instanceof ButceAsildi ? "Bugünkü yapay zekâ çağrı sınırı doldu; yarın kaldığı yerden sürer." : "Yapay zekâ hizmetine ulaşılamadı. Yapılan bölümler kayıtlı; yeniden deneyin." };
    }
    const k = await makineYaz(y.kaynak.id, y.dil, sonuclar);
    if (!k.tamam) return k;
    kontrol += sonuclar.filter((s) => s.kusurlar.length > 0).length;
    hazir += sonuclar.filter((s) => s.kusurlar.length === 0).length;
  }
  return { tamam: true, toplam: y.ogeler.length, hazir, kontrol, kalan: y.ogeler.length - hazir - kontrol };
}

/** İnsanın düzelttiği (ya da olduğu gibi kabul ettiği) çeviri. Sayı, kod, yasak eksikse ya da denetimin reddettiği cümle aynen duruyorsa önce uyarır; `yineDe` ile kaydedilir. */
export async function ogeKaydet(a: CeviriAdresi, ogeId: string, metinler: Metinler, yineDe: boolean): Promise<OgeSonucu> {
  const y = await yukle(a);
  if ("neden" in y) return { tamam: false, neden: y.neden };
  const o = y.ogeler.find((x) => x.id === ogeId);
  if (!o) return { tamam: false, neden: "Bölüm bulunamadı; sayfayı yenileyin." };
  const temiz: Metinler = { baslik: null, metin: "", neden: null, cozum: null };
  for (const k of ["baslik", "metin", "neden", "cozum"] as const) {
    if (!o.kaynak[k]) continue;
    const v = metinler?.[k];
    const t = typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").trim() : "";
    if (!t) return { tamam: false, neden: "Boş bırakılan alan var." };
    if (t.length > 20_000) return { tamam: false, neden: "Metin çok uzun." };
    temiz[k] = t;
  }
  const kalan = kalanKusurlar(o.kusurlar, temiz);
  const kusurlar = [
    ...new Set([
      // Daha önce "yine de" ile kabul edilmiş cümle yeniden sorulmaz; izi satırda kalır.
      ...(o.durum === "review" ? kalan : []).map((k) => `${nedenTr(k.neden)} “${(k.ceviri || k.kaynak).slice(0, 160)}”`),
      ...insanKusurlari(o.kaynak, temiz, y.kaynak.dil, y.dil).map(nedenTr),
    ]),
  ];
  if (kusurlar.length > 0 && yineDe !== true) return { tamam: false, neden: "Kaynakla fark var:", kusurlar };
  const r = await insanYaz(y.kaynak.id, y.dil, o, temiz, kalan);
  if (r.tamam) revalidatePath(yol(a));
  return r;
}

/** Öğeyi (ya da kontrol bekleyenlerin hepsini) siler; istemci ardından ceviriIlerlet ile yeniden çevirtir. */
export async function yenidenCevir(a: CeviriAdresi, ogeId: string | null): Promise<OgeSonucu> {
  const y = await yukle(a);
  if ("neden" in y) return { tamam: false, neden: y.neden };
  const o = ogeId === null ? null : y.ogeler.find((x) => x.id === ogeId);
  if (o === undefined) return { tamam: false, neden: "Bölüm bulunamadı; sayfayı yenileyin." };
  return ceviriSil(y.kaynak.id, y.dil, o);
}

export type TerimSonucu = { tamam: true; yeniden: number; elle: number } | { tamam: false; neden: string };

/**
 * İnsanın düzelttiği terimler. Değişen terimi geçen makine çevirileri silinir (yeniden çevrilir); elle onaylanan bölüme
 * dokunulmaz, sayısı söylenir. Terim eklenmez: yalnızca listedeki karşılıklar değişir.
 */
export async function terimKaydet(a: CeviriAdresi, gelen: UrunTerimi[]): Promise<TerimSonucu> {
  const y = await yukle(a);
  if ("neden" in y) return { tamam: false, neden: y.neden };
  const l = await terimOku(y.kaynak.id, y.dil);
  if (l.durum === "yok") return { tamam: false, neden: l.neden };
  if (!l.veri) return { tamam: false, neden: "Terim listesi henüz yok; önce çeviriyi başlatın." };
  if (!Array.isArray(gelen)) return { tamam: false, neden: "Geçersiz istek." };
  const yeni = new Map(gelen.filter((t) => typeof t?.kaynak === "string" && typeof t.hedef === "string").map((t) => [t.kaynak, t.hedef.replace(/\s+/g, " ").trim()]));
  const liste = l.veri.map((t) => ({ ...t, hedef: yeni.get(t.kaynak) ?? t.hedef }));
  const bozuk = liste.find((t) => !terimGecerli(t.hedef));
  if (bozuk) return { tamam: false, neden: `"${bozuk.kaynak}" için geçerli bir karşılık yazın (en çok 60 karakter).` };
  const degisen = liste.filter((t, i) => t.hedef !== l.veri![i].hedef);
  if (degisen.length === 0) return { tamam: true, yeniden: 0, elle: 0 };
  const etkilenen = y.ogeler.filter((o) => o.ceviri && gecenTerimler(metinListesi([o]).join("\n"), degisen, y.kaynak.dil).length > 0);
  const k = await terimYaz(y.kaynak.id, y.dil, liste, false);
  if (!k.tamam) return k;
  const makine = etkilenen.filter((o) => o.durum !== "human");
  for (const o of makine) {
    const s = await ceviriSil(y.kaynak.id, y.dil, o);
    if (!s.tamam) return s;
  }
  return { tamam: true, yeniden: makine.length, elle: etkilenen.length - makine.length };
}

/** Çevirinin PDF'ini yükler ve kılavuzu TASLAK olarak hazırlar (onay bekler). */
export async function taslakHazirla(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  const a = formAdresi(fd);
  const y = await yukle(a);
  if ("neden" in y) return { hatalar: {}, genel: y.neden };
  if (y.ogeler.some((o) => o.durum !== "auto" && o.durum !== "human")) return { hatalar: {}, genel: "Çeviri bitmedi ya da kontrol bekleyen bölüm var." };
  const dosya = fd.get("pdf");
  if (!(dosya instanceof File) || dosya.size === 0) return { hatalar: { pdf: "PDF dosyasını seçin." } };
  const { revizyon } = await taslakDurumu(y.b, y.dil, y.ogeler);
  const p = await dosyaYukle(dosya, "pdf", y.b.urun.firma, { acik: false });
  if (!p.tamam) return { hatalar: { pdf: p.neden } };
  const paket = ceviriPaketi(
    {
      firma: { slug: y.b.urun.firma, ad: y.b.urun.firmaAd },
      urun: { slug: y.b.urun.slug, ad: y.b.urun.ad, model: y.b.urun.model, seri: y.b.urun.seri },
      kaynak: { dil: y.kaynak.dil, revizyon: y.kaynak.revizyon },
      dil: y.dil,
      revizyon,
      tarih: bugunTr(),
      pdfUrl: p.adres,
    },
    y.ogeler,
  );
  const r = await kilavuzAktar(paket as unknown as Paket, {});
  if (!r.tamam) return { hatalar: {}, genel: r.neden };
  revalidatePath(yol(a));
  revalidatePath(`/admin/firmalar/${a.firma}`);
  return { hatalar: {} };
}

/** Onaya giden taslak, ekrandaki çeviriyle aynı mı. */
async function onayaHazir(y: Yuk): Promise<{ revizyon: string } | { neden: string }> {
  const t = await taslakDurumu(y.b, y.dil, y.ogeler);
  if (!t.taslak) return { neden: "Önce PDF ile taslağı hazırlayın." };
  if (t.eski) return { neden: "Çeviri taslaktan sonra değişti; taslağı yeniden hazırlayın." };
  return { revizyon: t.taslak.revizyon };
}

export async function ceviriOnayBaglantisi(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  const y = await yukle(formAdresi(fd));
  if ("neden" in y) return { hatalar: {}, genel: y.neden };
  const h = await onayaHazir(y);
  if ("neden" in h) return { hatalar: {}, genel: h.neden };
  const { jeton, ozet } = jetonUret();
  const r = await istekOlustur({ urun: y.b.urun.slug, dil: y.dil, revizyon: h.revizyon, ozet });
  if (!r.tamam) return { hatalar: {}, genel: r.neden };
  return { hatalar: {}, baglanti: onayAdresi(SITE_URL, jeton), baglantiBitis: r.veri.bitis };
}

export async function ceviriYayinla(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  const a = formAdresi(fd);
  const y = await yukle(a);
  if ("neden" in y) return { hatalar: {}, genel: y.neden };
  const h = await onayaHazir(y);
  if ("neden" in h) return { hatalar: {}, genel: h.neden };
  const ad = String(fd.get("ad") ?? "");
  const unvan = String(fd.get("unvan") ?? "");
  const kanit = { kanitYolu: String(fd.get("kanitYolu") ?? ""), kanitTarihi: String(fd.get("kanitTarihi") ?? ""), kanit: String(fd.get("kanit") ?? "") };
  const hatalar = { ...onayDenetle(ad, unvan), ...kanitDenetle(kanit, istanbulBugun(new Date())) };
  if (Object.keys(hatalar).length > 0) return { hatalar };
  const istek = await istekDurumu({ urun: y.b.urun.slug, dil: y.dil, revizyon: h.revizyon });
  const engel = istek.tamam ? panelEngeli(istek.veri) : istek.neden;
  if (engel) return { hatalar: {}, genel: engel };
  const r = await kilavuzYayinla({ urun: y.b.urun.slug, dil: y.dil, revizyon: h.revizyon, onaylayan: onaylayanMetni(ortamBilgisi().ortam, ad, unvan), not: kanitMetni(kanit) });
  if (!r.tamam) return { hatalar: {}, genel: r.neden };
  revalidatePath(yol(a));
  revalidatePath(`/admin/firmalar/${a.firma}`);
  revalidatePath(`/p/${a.urun}`);
  return { hatalar: {} };
}
