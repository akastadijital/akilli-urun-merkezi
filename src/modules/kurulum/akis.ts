// Sahip: B. Sihirbaz eylemlerinin saf kuralları (adım 1–5): iyimser kilit damgası, kilitli ürün, aktarım eki,
// aktarım sonrası taslak, 5. adım kontrol maddeleri. eylemler.ts çağırır; burada veritabanı yok.
import type { KaliteGirdisi } from "@/lib/manual/kalite";
import { eksikUyariAdaylari } from "@/lib/manual/eksik-uyari";
import type { Bolum } from "@/modules/gelisim/veri";
import type { AktarimEki, KilavuzDurumu, TaslakIcerik } from "./cekirdek";
import type { KurulumTaslagi, KurulumVeri, UrunTaslagi, UyariOnerisi } from "./taslak";

export const CAKISMA = "Bu kurulum başka bilgisayarda değişti; sayfayı yenileyin.";

/**
 * Var olan taslağı güncelleyen formun damgası. Boşsa form eski/bozuk sayılır (taze damgaya düşülmez).
 * kayitli verilirse (yan etkili işten önce, ör. çekirdeğe aktarım) farklı damga da hemen reddedilir.
 */
export function formDamgasi(
  deger: string,
  kayitli?: string,
): { tamam: true; damga: string } | { tamam: false; neden: string } {
  if (!deger || (kayitli !== undefined && deger !== kayitli)) return { tamam: false, neden: CAKISMA };
  return { tamam: true, damga: deger };
}

/** Çekirdekte bu adresle ürün varsa aynı firmanın olmalı (sahip: ürünün firma adresi, yoksa null). */
export function urunSahipligi(sahip: string | null, firmaSlug: string): string | null {
  return sahip !== null && sahip !== firmaSlug ? "Bu ürün adresi başka bir firmaya ait." : null;
}

/**
 * Firma adresi kilitli mi: taslakta kilitli ya da (yeni firma kipinde) önceki aktarım çekirdeğe yazıp taslağı
 * kaydedememiş: firma çekirdekte VE taslağın bir ürünü çekirdekte bu firmanın (oncekiAktarim). Ürünü olmayan
 * çekirdek firması başka bir kayıttır (CLI vb.); kilit sayılmaz (bkz. yeniFirmaAktarimi).
 */
export function firmaKilitliMi(v: KurulumVeri, cekirdekte: boolean, oncekiAktarim: boolean): boolean {
  return v.firmaKilitli || (!v.urunEkleme && cekirdekte && oncekiAktarim);
}

/** Ürün adresi kilitli mi: taslakta kilitli ya da çekirdekte bu firmanın ürünü (önceki aktarım başarılı). */
export function urunKilitliMi(u: UrunTaslagi, cekirdekSahibi: string | null, firmaSlug: string): boolean {
  return u.kilitli || cekirdekSahibi === firmaSlug;
}

/** Kilitli kalıcı adres değiştirilemez; sorun yoksa null. */
export function adresDegisimi(eski: string, yeni: string, kilitli: boolean): string | null {
  return kilitli && eski !== yeni ? "Bu adres ilk aktarımla kilitlendi; artık değişmez. Sayfayı yenileyin." : null;
}

/**
 * Kilitli (çekirdeğe aktarılmış) üründe ad, model ve seri aralığı yalnızca ilk aktarımda çekirdeğe yazılır
 * (kilavuz_aktar var olan ürüne dokunmaz). Taslakta değişseler sihirbaz ile ürün sayfası ayrışır: reddedilir.
 * Dönen: değişen alan → hata metni (boş = sorun yok).
 */
export function kimlikDegisimi(
  eski: { ad: string; model: string; seri?: string },
  yeni: { ad: string; model: string; seri?: string },
  kilitli: boolean,
): Partial<Record<"ad" | "model" | "seri", string>> {
  if (!kilitli) return {};
  const neden = "Ürün aktarıldı; bu alan artık sihirbazdan değişmez. Sayfayı yenileyin.";
  const h: Partial<Record<"ad" | "model" | "seri", string>> = {};
  if (eski.ad !== yeni.ad) h.ad = neden;
  if (eski.model !== yeni.model) h.model = neden;
  if ((eski.seri || "") !== (yeni.seri || "")) h.seri = neden;
  return h;
}

type FirmaBilgisi = KurulumVeri["firma"];
export type FirmaGuncellemesi = { logo_url?: string; service_whatsapp?: string | null; service_email?: string | null };

/**
 * Kilitli (çekirdekte var olan) firmada 1. adımda değişen logo/servis kanalları çekirdeğe de yazılır (taslak ve
 * çekirdek ayrışmasın). Yalnızca değişen alanlar; boşaltılan kanal null. Kilitsizse ya da değişiklik yoksa null.
 */
export function firmaCekirdekGuncellemesi(eski: FirmaBilgisi, yeni: FirmaBilgisi, kilitli: boolean): FirmaGuncellemesi | null {
  if (!kilitli) return null;
  const g: FirmaGuncellemesi = {};
  if (yeni.logo && yeni.logo !== eski.logo) g.logo_url = yeni.logo;
  if ((yeni.whatsapp ?? null) !== (eski.whatsapp ?? null)) g.service_whatsapp = yeni.whatsapp ?? null;
  if ((yeni.eposta ?? null) !== (eski.eposta ?? null)) g.service_email = yeni.eposta ?? null;
  return Object.keys(g).length > 0 ? g : null;
}

/**
 * Yeni firma kipinde aktarımdan önce: firma adresi çekirdekte varsa başka bir kayıttır (red). Ama taslağın bir
 * ürünü çekirdekte zaten bu firmanınsa bu taslağın önceki aktarımı başarılı olmuştur (izin). Sorun yoksa null.
 */
export function yeniFirmaAktarimi(v: KurulumVeri, cekirdekte: boolean, oncekiAktarim: boolean): string | null {
  if (v.firmaKilitli || v.urunEkleme || !cekirdekte || oncekiAktarim) return null;
  return "Bu firma adresi başka bir kayıtta kullanılıyor; sayfayı yenileyin.";
}

/**
 * Aktarılmış ama yayınlanmamış kılavuzun PDF'i ve tarihi düzeltilebilir (yanlış dosya, üretici reddi); dil ve revizyon
 * veritabanındaki taslağın kimliğidir, değişmez. Değişebilirse null.
 */
export function kilavuzDegisir(u: UrunTaslagi, yeni: { dil: string; revizyon: string }): string | null {
  if (u.yayinda) return "Bu kılavuz yayında; yeni sürüm firma sayfasından eklenir.";
  if (u.kilitli && (yeni.dil !== u.kilavuz?.dil || yeni.revizyon !== u.kilavuz?.revizyon)) return "Kılavuz aktarıldı; dil ve revizyon artık değiştirilemez.";
  return null;
}

/**
 * 3. adım kaydı. Aktarılmış üründe veritabanındaki taslak eski dosyanındır: ürün 4. adıma döner, kontrol işaretleri ve
 * öneriler silinir; yeniden işlenmeden onaya gidemez.
 */
export function kilavuzSonrasi(t: KurulumTaslagi, urunSlug: string, kilavuz: NonNullable<UrunTaslagi["kilavuz"]>): KurulumTaslagi {
  const urunler = t.veri.urunler.map((u): UrunTaslagi => {
    if (u.slug !== urunSlug) return u;
    if (!u.kilitli) return { ...u, kilavuz, adim: Math.max(u.adim, 4) as UrunTaslagi["adim"] };
    return { ...u, kilavuz, adim: 4, kontrol: undefined, uyariOnerileri: undefined, paketUyarilari: undefined };
  });
  return { ...t, adim: Math.max(t.adim, 4), veri: { ...t.veri, urunler } };
}

/** kilavuz_aktar'ın ek'i: firma logosu, ürün fotoğrafı, 3. adım PDF'i, servis kanalları; boşlar gönderilmez. */
export function aktarimEki(t: KurulumTaslagi, u: UrunTaslagi): AktarimEki {
  const f = t.veri.firma;
  const ek: AktarimEki = {};
  if (u.kilavuz?.pdf) ek.pdf_url = u.kilavuz.pdf;
  if (u.foto && !u.yeniRevizyon) ek.image_url = u.foto;
  // Kurulu firmanın iletişimi firma sayfasından değişir; taslaktaki eski değer yenisini ezmesin.
  if (t.veri.firmaKilitli) return ek;
  if (f.logo) ek.logo_url = f.logo;
  if (f.whatsapp) ek.service_whatsapp = f.whatsapp;
  if (f.eposta) ek.service_email = f.eposta;
  return ek;
}

/**
 * Aktarım başarılı: firma ve ürün adresi kilitlenir, ürün 5. adıma geçer (yeniden aktarımda da: içerik
 * yenilendiği için kontrol işaretleri sıfırlanır). Diğer ürünler değişmez.
 */
export function aktarimSonrasi(t: KurulumTaslagi, urunSlug: string, uyarilar: string[]): KurulumTaslagi {
  return {
    ...t,
    adim: Math.max(t.adim, 5),
    veri: {
      ...t.veri,
      firmaKilitli: true,
      urunler: t.veri.urunler.map((u) => {
        if (u.slug !== urunSlug) return u;
        const yeni: UrunTaslagi = { ...u, kilitli: true, adim: 5, paketUyarilari: uyarilar };
        delete yeni.kontrol;
        return yeni;
      }),
    },
  };
}

export interface KontrolMaddesi {
  anahtar: string;
  tur: "risk" | "eksik" | "uyari" | "kod";
  baslik: string;
  ayrinti: string;
  sayfa?: string;
  /** tur "eksik": uyarısız tehlikeli adım; parça veritabanı kimliği, talimat cümlesi ve (varsa) yapay zekâ önerisi. */
  eksik?: { parcaId: string; cumle: string; turler: string[]; oneri?: UyariOnerisi };
}

/** Veritabanından okunan taslağı kalite değerlendiricisinin girdisine çevirir (sayfa metni "3–4" değil, sayısal alanlar). */
export function kaliteGirdisi(icerik: TaslakIcerik, dil?: string): KaliteGirdisi {
  const sayi = (s: string) => {
    const n = Number(/\d+/.exec(s)?.[0] ?? 0);
    return n >= 1 ? n : 1;
  };
  return {
    ...(dil ? { dil } : {}),
    parcalar: icerik.parcalar.map((p) => ({
      baslik: p.baslik,
      sayfaBaslangic: p.sayfaBaslangic ?? sayi(p.sayfa),
      sayfaBitis: p.sayfaBitis ?? sayi(p.sayfa.split(/[–-]/).at(-1) ?? p.sayfa),
      metin: p.metin,
      parcaEtiketi: p.parcaEtiketi ?? null,
      risk: p.risk,
    })),
    hataKodlari: icerik.hataKodlari.map((h) => ({ kod: h.kod, anlam: h.anlam, cozumAdimlari: h.cozumAdimlari ?? null, sayfa: h.sayfa })),
  };
}

/** Uyarısız tehlikeli adımın kontrol anahtarı (sayfa + cümle; yeniden aktarımda içerik değişirse anahtar da değişir). */
export const eksikAnahtari = (sayfa: number, cumle: string) => `eksik:${sayfa}:${cumle.replace(/\s+/g, " ").slice(0, 120)}`;

/**
 * 5. adım maddeleri: risk işaretli parçalar, uyarısız tehlikeli adımlar (yayın öncesi eksik uyarı denetimi; uyarı
 * eklenince madde kalkar, "gerek yok" için işaretlenir), paket uyarıları ("üreticiye sor"), hata kodları. Denetim
 * kılavuz dili verilince çalışır.
 */
export function kontrolMaddeleri(
  icerik: TaslakIcerik,
  uyarilar: string[],
  denetim?: { dil: "tr" | "en" | "de"; oneriler?: Record<string, UyariOnerisi> },
): KontrolMaddesi[] {
  // Aynı başlık+sayfa (ya da hata kodu) iki kez geçebilir (denetle yalnızca uyarır): anahtar tekil kalsın diye
  // sıra eki.
  const gorulen = new Map<string, number>();
  const tekil = (a: string) => {
    const n = gorulen.get(a) ?? 0;
    gorulen.set(a, n + 1);
    return n === 0 ? a : `${a}#${n + 1}`;
  };
  return [
    ...icerik.parcalar
      .filter((p) => p.risk)
      .map(
        (p): KontrolMaddesi => ({
          anahtar: tekil(`risk:${p.sayfa}:${p.baslik}`),
          tur: "risk",
          baslik: p.baslik,
          ayrinti: p.metin,
          sayfa: p.sayfa,
        }),
      ),
    ...eksikMaddeleri(icerik, denetim, tekil),
    ...uyarilar.map((u, i): KontrolMaddesi => ({ anahtar: `uyari:${i}`, tur: "uyari", baslik: "Üreticiye sor", ayrinti: u })),
    ...icerik.hataKodlari.map(
      (k): KontrolMaddesi => ({ anahtar: tekil(`kod:${k.kod}`), tur: "kod", baslik: k.kod, ayrinti: k.anlam, sayfa: String(k.sayfa) }),
    ),
  ];
}

function eksikMaddeleri(
  icerik: TaslakIcerik,
  denetim: { dil: "tr" | "en" | "de"; oneriler?: Record<string, UyariOnerisi> } | undefined,
  tekil: (a: string) => string,
): KontrolMaddesi[] {
  if (!denetim) return [];
  const girdi = {
    kilavuz: { dil: denetim.dil },
    parcalar: icerik.parcalar.map((p) => ({ baslik: p.baslik, sayfaBaslangic: p.sayfaBaslangic ?? (Number(/\d+/.exec(p.sayfa)?.[0]) || 1), metin: p.metin })),
  };
  return eksikUyariAdaylari(girdi).flatMap((a): KontrolMaddesi[] => {
    const parcaId = icerik.parcalar[a.parca]?.id;
    if (!parcaId) return [];
    const anahtar = eksikAnahtari(a.sayfa, a.cumle);
    return [
      {
        anahtar: tekil(anahtar),
        tur: "eksik",
        baslik: a.baslik,
        ayrinti: a.cumle,
        sayfa: String(a.sayfa),
        eksik: { parcaId, cumle: a.cumle, turler: a.turler, oneri: denetim.oneriler?.[anahtar] },
      },
    ];
  });
}

/** 5. adımda eklenecek uyarı metni: tek satır, boş değil, en çok 300 karakter. Sorun yoksa null. */
export function uyariMetniDenetle(uyari: string): string | null {
  const s = uyari.replace(/\s+/g, " ").trim();
  if (!s) return "Uyarı metnini yazın (kılavuz dilinde, tek cümle).";
  if (s.length > 300) return "Uyarı en çok 300 karakter olabilir.";
  return null;
}

/** Yapay zekâ önerileri taslağa yazılır (yalnızca bu ürünün; eski öneriler yenileriyle değişir). Karar yine insanda. */
export function oneriSonrasi(
  t: KurulumTaslagi,
  urunSlug: string,
  oneriler: Record<string, UyariOnerisi>,
): { t: KurulumTaslagi } | { neden: string } {
  const u = t.veri.urunler.find((x) => x.slug === urunSlug);
  if (!u || !u.kilitli) return { neden: "Önce paketi aktarın (4. adım)." };
  return {
    t: { ...t, veri: { ...t.veri, urunler: t.veri.urunler.map((x) => (x.slug === urunSlug ? { ...x, uyariOnerileri: oneriler } : x)) } },
  };
}

/**
 * 5. adım kaydı: yalnızca bilinen maddelerin işareti yazılır. devam=true ise her madde işaretli olmalı;
 * o zaman ürün 6. adıma geçer.
 */
export function kontrolSonrasi(
  t: KurulumTaslagi,
  urunSlug: string,
  isaretli: string[],
  maddeler: string[],
  devam: boolean,
): { t: KurulumTaslagi } | { neden: string } {
  const u = t.veri.urunler.find((x) => x.slug === urunSlug);
  if (!u || !u.kilitli || u.adim < 5) return { neden: "Önce paketi aktarın (4. adım)." };
  const bilinen = new Set(maddeler);
  const kontrol: Record<string, true> = {};
  for (const a of isaretli) if (bilinen.has(a)) kontrol[a] = true;
  const hepsi = maddeler.every((m) => kontrol[m]);
  if (devam && !hepsi) return { neden: "Devam etmek için her maddeyi gözden geçirin." };
  const adim = devam ? (Math.max(u.adim, 6) as UrunTaslagi["adim"]) : u.adim;
  return {
    t: {
      ...t,
      adim: devam ? Math.max(t.adim, 6) : t.adim,
      veri: { ...t.veri, urunler: t.veri.urunler.map((x) => (x.slug === urunSlug ? { ...x, kontrol, adim } : x)) },
    },
  };
}

/**
 * Kurulu ürüne yeni kılavuz sürümü: ürün 3. adımdan yeniden başlar. Kimlik çekirdekten gelir (paket uyumu onunla karşılaştırır).
 * Süren bir sürüm varsa dokunulmaz (null). Eski sürüm yenisi onaylanana kadar yayında kalır.
 */
export function yeniRevizyonBaslat(t: KurulumTaslagi, urun: { slug: string; ad: string; model: string; seri?: string }): KurulumTaslagi | null {
  const var_ = t.veri.urunler.find((x) => x.slug === urun.slug);
  if (var_ && !var_.yayinda) return null;
  const yeni: UrunTaslagi = { ...urun, foto: var_?.foto, adim: 3, kilitli: false, yeniRevizyon: true };
  return { ...t, adim: Math.max(t.adim, 3), veri: { ...t.veri, urunler: [...t.veri.urunler.filter((x) => x.slug !== urun.slug), yeni] } };
}

/** Yeni sürümden vazgeçilir: ürün sihirbazda yeniden "yayında" olur; yayındaki kılavuzu ve QR'ı olduğu gibi kalır. */
export function yeniRevizyondanVazgec(t: KurulumTaslagi, urunSlug: string): KurulumTaslagi | null {
  const u = t.veri.urunler.find((x) => x.slug === urunSlug);
  if (!u?.yeniRevizyon || u.yayinda) return null;
  const { slug, ad, model, seri, foto } = u;
  const eski: UrunTaslagi = { slug, ad, model, seri, foto, adim: 8, kilitli: true, yayinda: true };
  return { ...t, veri: { ...t.veri, urunler: t.veri.urunler.map((x) => (x.slug === urunSlug ? eski : x)) } };
}

const AKTARILMADI = "Önce paketi aktarın (4. adım).";
const KONTROL_BITMEDI = "Önce 5. adımda her maddeyi gözden geçirin.";
const URUN_YOK = "Ürün bu kurulumda yok; Ürünler adımından seçin.";

/** 6. adım "Onaya geç": kontrolü bitmiş (adım ≥ 6) ürün 7. adıma geçer; ileri adımdaki ürün geri düşmez. */
export function onizlemeSonrasi(t: KurulumTaslagi, urunSlug: string): { t: KurulumTaslagi } | { neden: string } {
  const u = t.veri.urunler.find((x) => x.slug === urunSlug);
  if (!u) return { neden: URUN_YOK };
  if (!u.kilitli) return { neden: AKTARILMADI };
  if (u.adim < 6) return { neden: KONTROL_BITMEDI };
  const adim = Math.max(u.adim, 7) as UrunTaslagi["adim"];
  return {
    t: {
      ...t,
      adim: Math.max(t.adim, 7),
      veri: { ...t.veri, urunler: t.veri.urunler.map((x) => (x.slug === urunSlug ? { ...x, adim } : x)) },
    },
  };
}

/**
 * 7. adım "Yayınla"dan önce (kilavuz_yayinla çağrılmadan): ürün aktarılmış (kilitli), 5. adımın her maddesi
 * işaretlenmiş (adım ≥ 6) ve henüz yayında değil olmalı.
 */
export function yayinOncesi(
  t: KurulumTaslagi,
  urunSlug: string,
): { u: UrunTaslagi; kilavuz: NonNullable<UrunTaslagi["kilavuz"]> } | { neden: string } {
  const u = t.veri.urunler.find((x) => x.slug === urunSlug);
  if (!u) return { neden: URUN_YOK };
  if (!u.kilitli || !u.kilavuz) return { neden: AKTARILMADI };
  if (u.adim < 6) return { neden: KONTROL_BITMEDI };
  if (u.yayinda) return { neden: "Bu ürün zaten yayında." };
  return { u, kilavuz: u.kilavuz };
}

/** Yayın başarılı: ürün yayında ve 8. adımda (QR). Taslak silinmez: QR etiketi için 8. adım açılabilsin. */
export function yayinSonrasi(t: KurulumTaslagi, urunSlug: string): KurulumTaslagi {
  return {
    ...t,
    adim: Math.max(t.adim, 8),
    veri: {
      ...t.veri,
      urunler: t.veri.urunler.map((x) => (x.slug === urunSlug ? { ...x, yayinda: true, adim: 8, yeniRevizyon: undefined } : x)),
    },
  };
}

/**
 * Çekirdekteki kılavuz durumuna göre "Yayınla": taslaksa yayınla; zaten yayındaysa (önceki deneme yayınlayıp
 * taslağı kaydedemedi) yalnızca taslağı kaydet. Onay kaydı varlığını DB tetikleyicisi (onay kilidi) güvenceler.
 */
export function yayinKarari(durum: KilavuzDurumu | null): "yayinla" | "sadece-taslak" | { neden: string } {
  if (durum === "draft") return "yayinla";
  if (durum === "published") return "sadece-taslak";
  if (durum === "superseded") return { neden: "Bu revizyon eskimiş; yeni revizyon aktarın." };
  return { neden: "Kılavuz veritabanında bulunamadı; 4. adımda paketi aktarın." };
}

type Kaydet = (t: KurulumTaslagi, damga: string) => Promise<{ tamam: true } | { tamam: false; neden: string }>;
type Oku = (firmaSlug: string) => Promise<Bolum<KurulumTaslagi | null>>;

/**
 * Yayından sonra taslağı kaydeder (ürün yayında, 8. adım). Yayın geri alınmadığı için çakışmada taslak bir kez
 * yeniden okunur ve taze damgayla yeniden denenir (başka bilgisayarın değişikliği korunur).
 */
export async function yayinKaydet(
  t: KurulumTaslagi,
  urunSlug: string,
  kaydet: Kaydet,
  oku: Oku,
): Promise<{ tamam: true } | { tamam: false; neden: string }> {
  const ilk = await kaydet(yayinSonrasi(t, urunSlug), t.guncelleme);
  if (ilk.tamam) return { tamam: true };
  const taze = await oku(t.firmaSlug);
  if (taze.durum === "yok") return { tamam: false, neden: taze.neden };
  if (!taze.veri) return { tamam: false, neden: ilk.neden };
  const ikinci = await kaydet(yayinSonrasi(taze.veri, urunSlug), taze.veri.guncelleme);
  return ikinci.tamam ? { tamam: true } : { tamam: false, neden: ikinci.neden };
}
