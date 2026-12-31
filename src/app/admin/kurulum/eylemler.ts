"use server";
// Sahip: B. Firma kur sihirbazı adım 1–7 sunucu eylemleri: doğrula → dosya yükle / paketi aktar → taslağı kaydet
// → sonraki adım.
// Servis anahtarı yalnızca burada (sunucu) kullanılır. /admin/kurulum/... sayfasına POST edilir; src/proxy.ts
// matcher'ı (/admin/:path*) bu istekleri de Basic Auth'tan geçirir. Derinlemesine savunma: her eylem yetkiyi
// ayrıca kendisi de denetler (proxy atlanırsa ya da eylem başka yoldan çağrılırsa).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { SITE_URL } from "@/app/(site)/site";
import { pickProvider } from "@/lib/ai/provider";
import { denetimCevabiUygula, denetimIstemi, eksikUyariAdaylari, uyariSatiriEkle } from "@/lib/manual/eksik-uyari";
import { paketGlifleriniOnar } from "@/lib/manual/glif-onar";
import { paketUret } from "@/lib/manual/isle";
import { denetle, type Paket } from "@/lib/manual/paket";
import { pdfSayfalari } from "@/lib/manual/pdf-oku";
import {
  adresDegisimi,
  kimlikDegisimi,
  aktarimEki,
  aktarimSonrasi,
  firmaCekirdekGuncellemesi,
  firmaKilitliMi,
  formDamgasi,
  kilavuzDegisir,
  kilavuzSonrasi,
  eksikAnahtari,
  kontrolMaddeleri,
  kontrolSonrasi,
  oneriSonrasi,
  onizlemeSonrasi,
  uyariMetniDenetle,
  urunKilitliMi,
  urunSahipligi,
  yayinKarari,
  yayinKaydet,
  yayinOncesi,
  yeniFirmaAktarimi,
  yeniRevizyonBaslat,
  yeniRevizyondanVazgec,
} from "@/modules/kurulum/akis";
import {
  cekirdekFirma,
  urunFotografiYaz,
  cekirdekUrun,
  cekirdekUrunFirmasi,
  firmaGuncelle,
  kilavuzAktar,
  kilavuzDurumu,
  kilavuzYayinla,
  onayBaglantisiKapat,
  parcaUyariYaz,
  servisVar,
  taslakIcerik,
} from "@/modules/kurulum/cekirdek";
import { dosyaDenetle, dosyaYukle, kaynakPdfOku } from "@/modules/kurulum/dosya";
import { firmaFormuDenetle, kilavuzFormuDenetle, urunFormuDenetle, type AlanHatalari, type Dil } from "@/modules/kurulum/form";
import { onayDenetle, onaylayanMetni } from "@/modules/kurulum/onay";
import { kanitDenetle, kanitMetni } from "@/lib/onay-kaniti";
import { istanbulBugun } from "@/modules/olcum/huni";
import { istekDurumu, istekOlustur } from "@/modules/onay/deposu";
import { panelEngeli } from "@/modules/onay/engel";
import { jetonUret, onayAdresi } from "@/modules/onay/jeton";
import { paketUyumu } from "@/modules/kurulum/paket-uyum";
import {
  doluAdresler,
  taslakKaydet,
  taslakOku,
  type KurulumTaslagi,
  type UrunTaslagi,
  type UyariOnerisi,
} from "@/modules/kurulum/taslak";
import { adminYetkisi } from "../yetki";
import type { FormDurumu } from "./_bilesen/durum";

const ANAHTAR_YOK = "Sunucu anahtarı yok; kayıt yapılamaz.";
const BULUNAMADI = "Kurulum bulunamadı; Firmalar ekranından yeniden açın.";
const ADRES_DOLU = "Bu adres kullanılıyor.";
const VT_YOK = "Veritabanına ulaşılamadı; tekrar deneyin.";

const metin = (fd: FormData, ad: string): string => {
  const v = fd.get(ad);
  return typeof v === "string" ? v.trim() : "";
};
const dosya = (fd: FormData, ad: string): File | null => {
  const v = fd.get(ad);
  return v instanceof File && v.size > 0 ? v : null;
};
/** Basic Auth (proxy ile aynı denetim ve ortam değişkenleri). Yalnızca "izin"de true. */
async function yetkili(): Promise<boolean> {
  const auth = (await headers()).get("authorization");
  return adminYetkisi(auth, process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) === "izin";
}
const yetkisiz = (): FormDurumu => ({ hatalar: {}, genel: "Yetkisiz." });

const hataVar = (h: AlanHatalari) => Object.keys(h).length > 0;
const kurulumYolu = (firma: string, sorgu = "") => `/admin/kurulum/${firma}${sorgu}`;

/** Taslağı okur; anahtar/okuma sorunu ya da taslak yoksa formun genel hatası. */
async function taslakGetir(firma: string): Promise<{ t: KurulumTaslagi } | { hata: FormDurumu }> {
  if (!firma) return { hata: { hatalar: {}, genel: BULUNAMADI } };
  const r = await taslakOku(firma);
  if (r.durum === "yok") return { hata: { hatalar: {}, genel: r.neden } };
  if (!r.veri) return { hata: { hatalar: {}, genel: BULUNAMADI } };
  return { t: r.veri };
}

/**
 * Yeni firma kipindeki taslağın çekirdek durumu: firma adresi çekirdekte mi; taslağın bir ürünü çekirdekte bu
 * firmanın mı (önceki aktarım çekirdeğe yazıp taslağı kaydedememiş). Okunamazsa null.
 */
async function cekirdekDurumu(t: KurulumTaslagi): Promise<{ cekirdekte: boolean; oncekiAktarim: boolean } | null> {
  const c = await cekirdekFirma(t.firmaSlug);
  if (c.durum === "yok") return null;
  if (!c.veri) return { cekirdekte: false, oncekiAktarim: false };
  for (const u of t.veri.urunler) {
    const s = await cekirdekUrunFirmasi(u.slug);
    if (s.durum === "yok") return null;
    if (s.veri === t.firmaSlug) return { cekirdekte: true, oncekiAktarim: true };
  }
  return { cekirdekte: true, oncekiAktarim: false };
}

/** Adım 1: firma. Yeni taslak açar ya da var olanı (adres kilitli değilse adresiyle birlikte) günceller. */
export async function firmaKaydet(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const oncekiSlug = metin(fd, "onceki");
  let mevcut: KurulumTaslagi | null = null;
  if (oncekiSlug) {
    const g = await taslakGetir(oncekiSlug);
    if ("hata" in g) return g.hata;
    mevcut = g.t;
    if (mevcut.veri.urunEkleme) return { hatalar: {}, genel: "Ürün ekleme kipinde firma bilgileri değiştirilemez." };
  }
  // Kilitli firmada çekirdek de güncellenebilir: eski sayfadan gelen istek yazmadan önce reddedilir.
  const damga = mevcut ? formDamgasi(metin(fd, "guncelleme"), mevcut.guncelleme) : null;
  if (damga && !damga.tamam) return { hatalar: {}, genel: damga.neden };

  // Kilit: taslakta ya da önceki aktarım çekirdeğe yazıp taslağı kaydedememiş (o zaman taslak da kilitlenir).
  // Çekirdekteki aynı adres başka bir kayıtsa (bu taslağın ürünü yok) adres değiştirilmeli.
  let kilitli = !!mevcut?.veri.firmaKilitli;
  let baskaKayit = false;
  if (mevcut && !kilitli) {
    const d = await cekirdekDurumu(mevcut);
    if (!d) return { hatalar: {}, genel: VT_YOK };
    kilitli = firmaKilitliMi(mevcut.veri, d.cekirdekte, d.oncekiAktarim);
    baskaKayit = yeniFirmaAktarimi(mevcut.veri, d.cekirdekte, d.oncekiAktarim) !== null;
  }
  const slug = metin(fd, "slug");
  const ad = metin(fd, "ad");
  const whatsapp = metin(fd, "whatsapp");
  const eposta = metin(fd, "eposta");
  const logo = dosya(fd, "logo");
  if (mevcut && kilitli) {
    // Adres ve unvan çekirdekte kalıcı: değişiklik reddedilir (arayüzde salt okunur).
    const h: AlanHatalari = {};
    const adresHata = adresDegisimi(mevcut.firmaSlug, slug, true);
    if (adresHata) h.slug = adresHata;
    if (ad !== mevcut.veri.firma.ad) h.ad = "Firma unvanı ilk aktarımdan sonra değişmez.";
    if (hataVar(h)) return { hatalar: h };
  }
  if (mevcut && baskaKayit && slug === mevcut.firmaSlug)
    return { hatalar: { slug: "Bu firma adresi başka bir kayıtta kullanılıyor; başka bir adres seçin." } };

  // Çekirdekte var olan firma: ürün ekleme kipine yönlendir (kendi adresi değilse).
  if (slug && slug !== mevcut?.firmaSlug) {
    const c = await cekirdekFirma(slug);
    if (c.durum === "yok") return { hatalar: {}, genel: VT_YOK };
    if (c.veri) return { hatalar: { slug: "Bu firma zaten var." }, varOlan: slug };
  }

  const adresler = await doluAdresler();
  if (adresler.durum === "yok") return { hatalar: {}, genel: VT_YOK };
  const dolu = adresler.veri.firmalar;
  if (mevcut) dolu.delete(mevcut.firmaSlug);
  const hatalar = firmaFormuDenetle(
    { ad, slug, logoVar: !!logo || !!mevcut?.veri.firma.logo, whatsapp, eposta },
    dolu,
    ortamBilgisi().ortam === "CANLI",
  );
  const logoHata = logo && dosyaDenetle({ ad: logo.name, tip: logo.type, boyut: logo.size }, "gorsel");
  if (logoHata) hatalar.logo = logoHata;
  if (hataVar(hatalar)) return { hatalar };

  let logoAdres = mevcut?.veri.firma.logo;
  if (logo) {
    const y = await dosyaYukle(logo, "gorsel", slug);
    if (!y.tamam) return { hatalar: { logo: y.neden } };
    logoAdres = y.adres;
  }

  const firma = { slug, ad, logo: logoAdres, whatsapp: whatsapp || undefined, eposta: eposta || undefined };
  // Kilitli firmada değişen logo/servis kanalları çekirdeğe de yazılır (taslak ve çekirdek ayrışmasın). Önce
  // çekirdek: taslak kaydı düşerse yeniden kaydetmek farkı yine bulur.
  const cekirdegeYaz = mevcut ? firmaCekirdekGuncellemesi(mevcut.veri.firma, firma, kilitli) : null;
  if (cekirdegeYaz) {
    const g = await firmaGuncelle(slug, cekirdegeYaz);
    if (!g.tamam) return { hatalar: {}, genel: g.neden };
  }
  const t: KurulumTaslagi = mevcut
    ? {
        ...mevcut,
        firmaSlug: slug,
        adim: Math.max(mevcut.adim, 2),
        veri: { ...mevcut.veri, firma, firmaKilitli: kilitli },
      }
    : { firmaSlug: slug, adim: 2, guncelleme: "", veri: { firma, firmaKilitli: false, urunEkleme: false, urunler: [] } };
  const k = await taslakKaydet(
    t,
    damga?.tamam ? damga.damga : null,
    mevcut && mevcut.firmaSlug !== slug ? mevcut.firmaSlug : undefined,
  );
  if (!k.tamam) return k.neden === ADRES_DOLU ? { hatalar: { slug: k.neden } } : { hatalar: {}, genel: k.neden };
  redirect(kurulumYolu(slug, "?adim=2"));
}

/** Firmanın taslağı; yoksa çekirdekteki firma için ürün ekleme kipinde yeni (kaydedilmemiş) taslak. */
async function taslakYaDaYeni(slug: string): Promise<{ t: KurulumTaslagi; damga: string | null } | { hata: FormDurumu }> {
  const r = await taslakOku(slug);
  if (r.durum === "yok") return { hata: { hatalar: {}, genel: r.neden } };
  if (r.veri) return { t: r.veri, damga: r.veri.guncelleme };
  const c = await cekirdekFirma(slug);
  if (c.durum === "yok") return { hata: { hatalar: {}, genel: VT_YOK } };
  if (!c.veri) return { hata: { hatalar: {}, genel: "Bu adresle kurulmuş firma bulunamadı." } };
  return {
    damga: null,
    t: {
      firmaSlug: c.veri.slug,
      adim: 2,
      guncelleme: "",
      // Çekirdekteki firmanın adresi zaten kalıcı.
      veri: { firma: { slug: c.veri.slug, ad: c.veri.ad, logo: c.veri.logo ?? undefined }, firmaKilitli: true, urunEkleme: true, urunler: [] },
    },
  };
}

/** Çekirdekteki firmaya ürün eklemek için taslak açar (1. adım salt okunur, 2. adımdan devam). */
export async function urunEklemeBaslat(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const slug = metin(fd, "firma");
  const g = await taslakYaDaYeni(slug);
  if ("hata" in g) return g.hata;
  if (g.damga === null) {
    const k = await taslakKaydet(g.t, null);
    if (!k.tamam) return { hatalar: {}, genel: k.neden };
  }
  redirect(kurulumYolu(slug, "?adim=2"));
}

/** Yayındaki ürüne yeni kılavuz sürümü: ürün 3. adımdan yeniden yürür (adres, ad, model kilitli). Süren sürüm varsa ona gider. */
export async function yeniRevizyonAc(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const firma = metin(fd, "firma");
  const c = await cekirdekUrun(firma, metin(fd, "urun"));
  if (c.durum === "yok") return { hatalar: {}, genel: VT_YOK };
  if (!c.veri?.yayinda) return { hatalar: {}, genel: "Bu ürün yayında değil; yeni sürüm yalnızca yayındaki ürüne eklenir." };
  const g = await taslakYaDaYeni(firma);
  if ("hata" in g) return g.hata;
  const { slug, ad, model, seri } = c.veri;
  const t = yeniRevizyonBaslat(g.t, { slug, ad, model, seri });
  if (t) {
    const k = await taslakKaydet(t, g.damga);
    if (!k.tamam) return { hatalar: {}, genel: k.neden };
  }
  redirect(kurulumYolu(firma, `?urun=${slug}`));
}

/** Üreticideki açık onay bağlantısını kapatır. Kapanamadıysa ya da üretici onayladıysa nedeni döner. */
async function acikOnayiKapat(firma: string, urun: string, dil: string, revizyon: string): Promise<string | null> {
  if (!(await onayBaglantisiKapat(firma, urun, dil, revizyon))) return "Onay bağlantısı kapatılamadı; hiçbir şey değişmedi. Tekrar deneyin.";
  // Bağlantı kapandıktan sonra bakılır: üretici tam bu sırada onayladıysa da görülür.
  const d = await kilavuzDurumu(firma, urun, dil, revizyon);
  if (d.durum === "yok") return VT_YOK;
  return d.veri === "published" || d.veri === "superseded" ? "Üretici bu sürümü onayladı, kılavuz yayında; değiştirilemez. 7. adımda kurulumu tamamlayın." : null;
}

/** Süren yeni sürümden vazgeçer; yayındaki kılavuza dokunmaz. */
export async function yeniRevizyonVazgec(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const damga = formDamgasi(metin(fd, "guncelleme"), g.t.guncelleme);
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };
  const urun = metin(fd, "urun");
  const t = yeniRevizyondanVazgec(g.t, urun);
  if (!t) return { hatalar: {}, genel: "Vazgeçilecek yeni sürüm yok; sayfayı yenileyin." };
  const u = g.t.veri.urunler.find((x) => x.slug === urun);
  if (u?.kilitli && u.kilavuz) {
    const engel = await acikOnayiKapat(g.t.firmaSlug, urun, u.kilavuz.dil, u.kilavuz.revizyon);
    if (engel) return { hatalar: {}, genel: engel };
  }
  const k = await taslakKaydet(t, damga.damga);
  if (!k.tamam) return { hatalar: {}, genel: k.neden };
  redirect(`/admin/firmalar/${g.t.firmaSlug}`);
}

/** Adım 2: ürün listesi. Satırlar "urunler.<i>.<alan>"; "onceki" satırın taslaktaki eski adresi. */
export async function urunleriKaydet(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const damga = formDamgasi(metin(fd, "guncelleme"));
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };

  const siralar = [...fd.keys()]
    .map((k) => /^urunler\.(\d+)\.ad$/.exec(k)?.[1])
    .filter((x): x is string => x !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
  // Kilitli ürün: taslakta kilitli ya da önceki aktarımı çekirdeğe yazılmış ama taslağa kaydedilememiş.
  const kilitliler = new Set<string>();
  for (const u of t.veri.urunler) {
    if (u.kilitli) {
      kilitliler.add(u.slug);
      continue;
    }
    const sahip = await cekirdekUrunFirmasi(u.slug);
    if (sahip.durum === "yok") return { hatalar: {}, genel: VT_YOK };
    if (urunKilitliMi(u, sahip.veri, t.firmaSlug)) kilitliler.add(u.slug);
  }

  const satirlar = siralar.map((n) => {
    const al = (alan: string) => metin(fd, `urunler.${n}.${alan}`);
    const eski = t.veri.urunler.find((u) => u.slug === al("onceki"));
    return {
      eski,
      ad: al("ad"),
      model: al("model"),
      seri: al("seri"),
      slug: al("slug"),
      foto: dosya(fd, `urunler.${n}.foto`),
    };
  });

  const kalan = new Set(satirlar.map((s) => s.eski?.slug));
  if (t.veri.urunler.some((u) => kilitliler.has(u.slug) && !kalan.has(u.slug)))
    return { hatalar: {}, genel: "Adresi kilitli ürün listeden çıkarılamaz." };
  const adresHatalari: AlanHatalari = {};
  satirlar.forEach((s, i) => {
    const h = s.eski && adresDegisimi(s.eski.slug, s.slug, kilitliler.has(s.eski.slug));
    if (h) adresHatalari[`urunler.${i}.slug`] = h;
    if (s.eski) {
      const kimlik = kimlikDegisimi(s.eski, s, kilitliler.has(s.eski.slug));
      for (const [alan, neden] of Object.entries(kimlik)) adresHatalari[`urunler.${i}.${alan}`] = neden;
    }
  });
  if (hataVar(adresHatalari)) return { hatalar: adresHatalari };

  const adresler = await doluAdresler();
  if (adresler.durum === "yok") return { hatalar: {}, genel: VT_YOK };
  const dolu = adresler.veri.urunler;
  for (const u of t.veri.urunler) dolu.delete(u.slug);
  const hatalar = urunFormuDenetle(satirlar, dolu);
  satirlar.forEach((s, i) => {
    const h = s.foto && dosyaDenetle({ ad: s.foto.name, tip: s.foto.type, boyut: s.foto.size }, "gorsel");
    if (h) hatalar[`urunler.${i}.foto`] = h;
  });
  if (hataVar(hatalar)) return { hatalar };

  const urunler: UrunTaslagi[] = [];
  for (const [i, s] of satirlar.entries()) {
    let foto = s.eski?.foto;
    if (s.foto) {
      const y = await dosyaYukle(s.foto, "gorsel", t.firmaSlug);
      if (!y.tamam) return { hatalar: { [`urunler.${i}.foto`]: y.neden } };
      foto = y.adres;
    }
    urunler.push({
      ...(s.eski ?? { adim: 3, kilitli: false }),
      slug: s.slug,
      ad: s.ad,
      model: s.model,
      seri: s.seri || undefined,
      foto,
    });
  }

  const k = await taslakKaydet(
    { ...t, adim: Math.max(t.adim, 3), veri: { ...t.veri, urunler } },
    damga.damga,
  );
  if (!k.tamam) return { hatalar: {}, genel: k.neden };
  // Aktarılmış ürünün fotoğrafı artık taslaktan okunmaz: ürün sayfasına da yazılır.
  for (const [i, s] of satirlar.entries()) {
    const u = urunler[i];
    if (!s.foto || !u.foto || !kilitliler.has(u.slug)) continue;
    const y = await urunFotografiYaz(t.firmaSlug, u.slug, u.foto);
    if (!y.tamam) return { hatalar: {}, genel: `Liste kaydedildi ama ${u.ad} fotoğrafı ürün sayfasına yazılamadı: ${y.neden} Sayfayı yenileyip fotoğrafı yeniden seçin.` };
  }
  const sirada = urunler.find((u) => u.adim === 3);
  redirect(kurulumYolu(t.firmaSlug, sirada ? `?urun=${sirada.slug}&adim=3` : ""));
}

/** Adım 3 (ürün başına): kılavuz dili, revizyonu, yayın tarihi ve PDF'i. */
export async function kilavuzKaydet(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const urunSlug = metin(fd, "urun");
  const u = t.veri.urunler.find((x) => x.slug === urunSlug);
  if (!u) return { hatalar: {}, genel: "Ürün bu kurulumda yok; Ürünler adımından seçin." };
  const damga = formDamgasi(metin(fd, "guncelleme"), t.guncelleme);
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };

  const dil = metin(fd, "dil");
  const revizyon = metin(fd, "revizyon");
  const degismez = kilavuzDegisir(u, { dil, revizyon });
  if (degismez) return { hatalar: {}, genel: degismez };
  const tarih = metin(fd, "tarih");
  const pdf = dosya(fd, "pdf");
  const hatalar = kilavuzFormuDenetle({ dil, revizyon, tarih, pdfVar: !!pdf || !!u.kilavuz?.pdf });
  const pdfHata = pdf && dosyaDenetle({ ad: pdf.name, tip: pdf.type, boyut: pdf.size }, "pdf");
  if (pdfHata) hatalar.pdf = pdfHata;
  if (u.yeniRevizyon && !hatalar.dil && !hatalar.revizyon) {
    // Aktarım 4. adımda zaten reddeder; kullanıcı PDF'i yükleyip işledikten sonra öğrenmesin.
    const d = await kilavuzDurumu(t.firmaSlug, u.slug, dil, revizyon);
    if (d.durum === "yok") return { hatalar: {}, genel: VT_YOK };
    if (d.veri === "published" || d.veri === "superseded") hatalar.revizyon = "Bu sürüm daha önce yayınlandı; yeni sürümün adını yazın.";
  }
  if (hataVar(hatalar)) return { hatalar };
  // Aktarılmış üründe değişiklik yoksa kontrol, elle eklenen uyarılar ve açık onay bağlantısı korunur.
  if (u.kilitli && !pdf && tarih === u.kilavuz?.tarih) redirect(kurulumYolu(t.firmaSlug, `?urun=${u.slug}&adim=4`));

  let pdfAdres = u.kilavuz?.pdf;
  if (pdf) {
    // Kılavuz PDF'i onaydan önce açık kovaya yazılmaz (yalnızca özel kaynak kovası).
    const y = await dosyaYukle(pdf, "pdf", t.firmaSlug, { acik: false });
    if (!y.tamam) return { hatalar: { pdf: y.neden } };
    pdfAdres = y.adres;
  }
  if (u.kilitli) {
    const engel = await acikOnayiKapat(t.firmaSlug, u.slug, dil, revizyon);
    if (engel) return { hatalar: {}, genel: engel };
  }
  const k = await taslakKaydet(kilavuzSonrasi(t, u.slug, { dil: dil as Dil, revizyon, tarih, pdf: pdfAdres }), damga.damga);
  if (!k.tamam) return { hatalar: {}, genel: u.kilitli ? `${k.neden} Üreticideki onay bağlantısı kapandı; yenisini 7. adımda oluşturun.` : k.neden };
  if (u.kilitli) {
    // Kayıttan hemen önce başka sekmede açılmış bağlantı eski metni onaylatabilir. Ürün artık 4. adımda: yenisi açılamaz.
    const engel = await acikOnayiKapat(t.firmaSlug, u.slug, dil, revizyon);
    if (engel) {
      // Eski içerik onaylandıysa ürün 7. adımda kalmalı ki kurulum tamamlanabilsin.
      const geri = await taslakKaydet(t, k.guncelleme);
      return { hatalar: {}, genel: geri.tamam ? `${engel} Sayfayı yenileyin.` : geri.neden };
    }
  }
  redirect(kurulumYolu(t.firmaSlug, `?urun=${u.slug}&adim=4`));
}

/**
 * Adım 4'ün ortak sonu (elle yüklenen paket ve PDF'ten otomatik işleme): sihirbazla uyum → sahiplik → kilavuz_aktar
 * (TASLAK) → taslağı kaydet → 5. adım. Hata durumunda formun durumunu döndürür; başarıda yönlendirir.
 */
async function paketiAktar(
  t: KurulumTaslagi,
  u: UrunTaslagi,
  paket: Paket,
  uyarilar: string[],
  damga: string,
): Promise<FormDurumu> {
  const uyum = paketUyumu(paket, t.veri.firma, u);
  if (uyum.length > 0)
    return { hatalar: {}, genel: "Paket bu ürünle uyuşmuyor; aktarılmadı.", liste: uyum, uyarilar };

  const sahip = await cekirdekUrunFirmasi(u.slug);
  if (sahip.durum === "yok") return { hatalar: {}, genel: VT_YOK };
  const sahiplik = urunSahipligi(sahip.veri, t.firmaSlug);
  if (sahiplik) return { hatalar: {}, genel: sahiplik };
  // Yeni firma kipinde firma adresi çekirdekte başka bir kayıtsa aktarılmaz (bu taslağın önceki aktarımı hariç).
  if (!t.veri.firmaKilitli && !t.veri.urunEkleme) {
    const d = await cekirdekDurumu(t);
    if (!d) return { hatalar: {}, genel: VT_YOK };
    const red = yeniFirmaAktarimi(t.veri, d.cekirdekte, d.oncekiAktarim);
    if (red) return { hatalar: {}, genel: red };
  }

  const a = await kilavuzAktar(paket, aktarimEki(t, u));
  if (!a.tamam) return { hatalar: {}, genel: a.neden, uyarilar };
  const k = await taslakKaydet(aktarimSonrasi(t, u.slug, uyarilar), damga);
  if (!k.tamam) return { hatalar: {}, genel: `Kılavuz taslak olarak aktarıldı ama kurulum kaydedilemedi: ${k.neden}` };
  redirect(kurulumYolu(t.firmaSlug, `?urun=${u.slug}&adim=5`));
}

/**
 * Adım 4 (ürün başına): /kilavuz-isle paketini (JSON) yükle → denetle → sihirbazla uyum → kilavuz_aktar (TASLAK).
 * Paket kovaya yazılmaz; doğrudan veritabanına aktarılır. Başarılıysa firma ve ürün adresi kilitlenir, ürün 5.
 * adıma geçer. Aynı revizyon taslaksa yeniden aktarılabilir (içerik yenilenir); yayınlanmışsa fonksiyonun hatası.
 */
export async function paketAktar(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const u = t.veri.urunler.find((x) => x.slug === metin(fd, "urun"));
  if (!u) return { hatalar: {}, genel: "Ürün bu kurulumda yok; Ürünler adımından seçin." };
  if (!u.kilavuz) return { hatalar: {}, genel: "Önce 3. adımda kılavuz bilgilerini kaydedin." };
  // Aktarım çekirdeğe yazar ve geri alınmaz: eski sayfadan gelen istek rpc'den ÖNCE reddedilir (taslakKaydet'in
  // kilidi aktarımdan sonra çalışır; aradaki kısa yarış için de o kilit kalır).
  const damga = formDamgasi(metin(fd, "guncelleme"), t.guncelleme);
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };

  const d = dosya(fd, "paket");
  if (!d) return { hatalar: { paket: "Paket dosyasını seçin." } };
  const dosyaHata = dosyaDenetle({ ad: d.name, tip: d.type, boyut: d.size }, "paket");
  if (dosyaHata) return { hatalar: { paket: dosyaHata } };
  let girdi: unknown;
  try {
    girdi = JSON.parse(await d.text());
  } catch {
    return { hatalar: { paket: "Paket okunamadı: geçerli bir JSON değil." } };
  }
  const den = denetle(girdi);
  if (!den.paket)
    return { hatalar: {}, genel: "Paket denetimden geçmedi; aktarılmadı.", liste: den.hatalar, uyarilar: den.uyarilar };
  return paketiAktar(t, u, den.paket, den.uyarilar, damga.damga);
}

/**
 * Adım 4 (ürün başına), otomatik yol: 3. adımda yüklenen PDF'ten paket üretir (bölümleme, risk işareti, hata kodları;
 * çeviri ve parça etiketi yok) → paketAktar ile aynı denetim ve aktarım (TASLAK). Anahtar gerekmez; yalnızca servis
 * anahtarıyla kaynak kovasından PDF okunur. Üretilen paket denetimden geçmezse aktarılmaz; uyarılar 5. adıma taşınır.
 */
export async function pdfdenIsle(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const u = t.veri.urunler.find((x) => x.slug === metin(fd, "urun"));
  if (!u) return { hatalar: {}, genel: "Ürün bu kurulumda yok; Ürünler adımından seçin." };
  if (!u.kilavuz) return { hatalar: {}, genel: "Önce 3. adımda kılavuz bilgilerini kaydedin." };
  if (!u.kilavuz.pdf) return { hatalar: {}, genel: "Otomatik işleme için 3. adımda kılavuz PDF'i yüklenmiş olmalı." };
  const damga = formDamgasi(metin(fd, "guncelleme"), t.guncelleme);
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };

  const oku = await kaynakPdfOku(u.kilavuz.pdf, t.firmaSlug);
  if (!oku.tamam) return { hatalar: {}, genel: oku.neden };
  const sayfalar = await pdfSayfalari(oku.bayt);
  if (!sayfalar.tamam) return { hatalar: {}, genel: sayfalar.neden };

  const sonuc = paketUret({
    sayfalar: sayfalar.sayfalar,
    taranmis: sayfalar.taranmis,
    firma: { slug: t.firmaSlug, ad: t.veri.firma.ad },
    urun: { slug: u.slug, ad: u.ad, model: u.model, ...(u.seri ? { seriAraligi: u.seri } : {}) },
    kilavuz: { dil: u.kilavuz.dil, revizyon: u.kilavuz.revizyon, yayinTarihi: u.kilavuz.tarih, pdfUrl: u.kilavuz.pdf },
  });
  if (!sonuc.paket) {
    return {
      hatalar: {},
      genel: sonuc.hata ?? "PDF otomatik işlenemedi.",
      ...(sonuc.hatalar.length > 0 ? { liste: sonuc.hatalar } : {}),
      uyarilar: sonuc.uyarilar,
    };
  }
  // Eşlemesiz glif ("�") bölümlemeden sonra onarılır; bölüm sınırları değişmez. Onarılamayan kalırsa kalite kutusunda görünür.
  return paketiAktar(t, u, paketGlifleriniOnar(sonuc.paket), sonuc.uyarilar, damga.damga);
}

/**
 * Adım 7 (ürün başına), önerilen yol: üreticinin yetkilisine tek kullanımlık onay bağlantısı. Bağlantı (jeton) yalnızca bu
 * yanıtta döner; veritabanında SHA-256 özeti durur. Yeni bağlantı eskisini iptal eder. Onay ya da değişiklik isteği
 * bağlantı sayfasından gelir (/onay/<jeton>); onayda kılavuz yayınlanır.
 */
export async function onayBaglantisiOlustur(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  // Yayınla ile aynı ön koşullar: kontrol (5. adım) bitmeden ya da eski sayfadan üreticiye onay bağlantısı gitmez.
  const damga = formDamgasi(metin(fd, "guncelleme"), g.t.guncelleme);
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };
  const once = yayinOncesi(g.t, metin(fd, "urun"));
  if ("neden" in once) return { hatalar: {}, genel: once.neden };
  const { jeton, ozet } = jetonUret();
  const r = await istekOlustur({ urun: once.u.slug, dil: once.kilavuz.dil, revizyon: once.kilavuz.revizyon, ozet });
  if (!r.tamam) return { hatalar: {}, genel: r.neden };
  return { hatalar: {}, baglanti: onayAdresi(SITE_URL, jeton), baglantiBitis: r.veri.bitis };
}

/**
 * Adım 5 (ürün başına): "kontrol" onay kutuları. islem=devam ise her madde işaretli olmalı; ürün 6. adıma geçer.
 * Maddeler sunucuda, veritabanındaki taslak kılavuzdan yeniden hesaplanır (istemciye güvenilmez).
 */
export async function kontrolKaydet(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const u = t.veri.urunler.find((x) => x.slug === metin(fd, "urun"));
  if (!u?.kilavuz) return { hatalar: {}, genel: "Ürün bu kurulumda yok; Ürünler adımından seçin." };
  const damga = formDamgasi(metin(fd, "guncelleme"));
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };

  const icerik = await taslakIcerik(t.firmaSlug, u.slug, u.kilavuz.dil, u.kilavuz.revizyon);
  if (icerik.durum === "yok") return { hatalar: {}, genel: icerik.neden };
  const maddeler = kontrolMaddeleri(icerik.veri, u.paketUyarilari ?? [], { dil: u.kilavuz.dil }).map((m) => m.anahtar);
  const isaretli = fd.getAll("kontrol").filter((v): v is string => typeof v === "string");
  const islem = metin(fd, "islem");
  const devam = islem === "devam";
  const s = kontrolSonrasi(t, u.slug, isaretli, maddeler, devam);
  if ("neden" in s) return { hatalar: {}, genel: s.neden };
  const k = await taslakKaydet(s.t, damga.damga);
  if (!k.tamam) return { hatalar: {}, genel: k.neden };
  redirect(kurulumYolu(t.firmaSlug, `?urun=${u.slug}&adim=${devam ? 6 : islem === "geri" ? 4 : 5}`));
}

/**
 * Adım 5: uyarısız tehlikeli adıma kılavuz dilinde uyarı ekler. Uyarı taslak kılavuzun o parçasına, talimattan hemen
 * önce "⚠ EK UYARI:" satırıyla girer, parça riskli işaretlenir; üretici onay sayfasında "Eklenen uyarılar" altında
 * ayrıca görür. Yalnızca 5. adımın gösterdiği adaylara (sunucuda yeniden hesaplanır) ve yalnızca taslak kılavuza.
 */
export async function eksikUyariEkle(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const u = t.veri.urunler.find((x) => x.slug === metin(fd, "urun"));
  if (!u?.kilavuz || !u.kilitli) return { hatalar: {}, genel: "Önce paketi aktarın (4. adım)." };
  const damga = formDamgasi(metin(fd, "guncelleme"), t.guncelleme);
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };
  const uyari = metin(fd, "uyari");
  const hata = uyariMetniDenetle(uyari);
  if (hata) return { hatalar: { uyari: hata }, genel: hata };

  const { dil, revizyon } = u.kilavuz;
  const icerik = await taslakIcerik(t.firmaSlug, u.slug, dil, revizyon);
  if (icerik.durum === "yok") return { hatalar: {}, genel: icerik.neden };
  const madde = kontrolMaddeleri(icerik.veri, [], { dil }).find((m) => m.tur === "eksik" && m.anahtar === metin(fd, "anahtar"));
  if (!madde?.eksik) return { hatalar: {}, genel: "Bu adım artık listede yok; sayfayı yenileyin." };
  const { parcaId, cumle } = madde.eksik;
  const r = await parcaUyariYaz({
    firmaSlug: t.firmaSlug,
    urunSlug: u.slug,
    dil,
    revizyon,
    parcaId,
    yeniMetin: (eski) => (eski.includes(cumle) ? uyariSatiriEkle(eski, cumle, uyari, dil) : eski),
  });
  if (!r.tamam) return { hatalar: {}, genel: r.neden };
  redirect(kurulumYolu(t.firmaSlug, `?urun=${u.slug}&adim=5`));
}

/**
 * Adım 5: uyarısız tehlikeli adımlar için yapay zekâdan öneri (gerekli mi, uyarı metni ne olmalı). Öneri taslağa yazılır,
 * kılavuza hiçbir şey eklenmez: her adımda karar insanda. Sağlayıcı anahtarı yoksa öneri yok, uyarı elle yazılır.
 */
export async function eksikUyariOner(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const u = t.veri.urunler.find((x) => x.slug === metin(fd, "urun"));
  if (!u?.kilavuz || !u.kilitli) return { hatalar: {}, genel: "Önce paketi aktarın (4. adım)." };
  const damga = formDamgasi(metin(fd, "guncelleme"), t.guncelleme);
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };
  const saglayici = pickProvider();
  if (!saglayici) return { hatalar: {}, genel: "Yapay zekâ anahtarı tanımlı değil; uyarı metnini elle yazın." };

  const { dil, revizyon } = u.kilavuz;
  const icerik = await taslakIcerik(t.firmaSlug, u.slug, dil, revizyon);
  if (icerik.durum === "yok") return { hatalar: {}, genel: icerik.neden };
  const girdi = {
    kilavuz: { dil },
    parcalar: icerik.veri.parcalar.map((p) => ({ baslik: p.baslik, sayfaBaslangic: p.sayfaBaslangic ?? 1, metin: p.metin })),
  };
  const adaylar = eksikUyariAdaylari(girdi);
  if (adaylar.length === 0) return { hatalar: {}, genel: "Uyarısız tehlikeli adım yok." };
  let degerlendirilen;
  try {
    // Uzun kılavuzda tek istek cevabı kesebilir: 60'lık parçalar.
    const dilimler = Array.from({ length: Math.ceil(adaylar.length / 60) }, (_, i) => adaylar.slice(i * 60, (i + 1) * 60));
    degerlendirilen = (
      await Promise.all(dilimler.map(async (d) => denetimCevabiUygula(await saglayici.complete(denetimIstemi(girdi, d)), d)))
    ).flat();
  } catch {
    return { hatalar: {}, genel: "Yapay zekâya ulaşılamadı; tekrar deneyin ya da uyarıyı elle yazın." };
  }
  const oneriler: Record<string, UyariOnerisi> = {};
  for (const a of degerlendirilen) {
    if (a.kabul === null && !a.uyari) continue;
    oneriler[eksikAnahtari(a.sayfa, a.cumle)] = { uyari: a.uyari, gerekli: a.kabul !== false, ...(a.gerekce ? { gerekce: a.gerekce } : {}) };
  }
  const s = oneriSonrasi(t, u.slug, oneriler);
  if ("neden" in s) return { hatalar: {}, genel: s.neden };
  const k = await taslakKaydet(s.t, damga.damga);
  if (!k.tamam) return { hatalar: {}, genel: k.neden };
  redirect(kurulumYolu(t.firmaSlug, `?urun=${u.slug}&adim=5`));
}

/** Adım 6 (ürün başına): önizleme okundu → onay adımına geç (kontrolü bitmiş ürün). */
export async function onizlemeGec(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const urun = metin(fd, "urun");
  const damga = formDamgasi(metin(fd, "guncelleme"));
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };
  const s = onizlemeSonrasi(t, urun);
  if ("neden" in s) return { hatalar: {}, genel: s.neden };
  const k = await taslakKaydet(s.t, damga.damga);
  if (!k.tamam) return { hatalar: {}, genel: k.neden };
  redirect(kurulumYolu(t.firmaSlug, `?urun=${urun}&adim=7`));
}

/**
 * Adım 7 (ürün başına): onaylayanın adı + unvanı → kilavuz_yayinla (approvals kaydı fonksiyonun içinde).
 * Yayından ÖNCE: damga kayıtlıyla aynı, ürün aktarılmış ve kontrolü bitmiş. Onay metni yalnızca burada, ortama
 * göre kurulur (CANLI dışında "TEST — üretici onayı değildir" öneki; istemciden gelen metne güvenilmez).
 * Onay bağlantısı kullanılmadığı için kanıt zorunludur ve onay kaydının notuna yazılır (src/lib/onay-kaniti.ts).
 * Ad ve unvan taslağa yazılmaz; yalnızca approvals'a gider. Sonra ürün yayında, 8. adımda (QR).
 * Yeniden denenebilir: kılavuz çekirdekte zaten yayındaysa (önceki deneme yayınlayıp taslağı kaydedemedi)
 * kilavuz_yayinla atlanır, yalnızca taslak tamamlanır (ad/unvan istenmez). Taslak kaydı çakışırsa bir kez
 * yeniden okunup denenir.
 */
export async function yayinla(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!(await yetkili())) return yetkisiz();
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const damga = formDamgasi(metin(fd, "guncelleme"), t.guncelleme);
  if (!damga.tamam) return { hatalar: {}, genel: damga.neden };
  const once = yayinOncesi(t, metin(fd, "urun"));
  if ("neden" in once) return { hatalar: {}, genel: once.neden };

  const cekirdek = await kilavuzDurumu(t.firmaSlug, once.u.slug, once.kilavuz.dil, once.kilavuz.revizyon);
  if (cekirdek.durum === "yok") return { hatalar: {}, genel: VT_YOK };
  const karar = yayinKarari(cekirdek.veri);
  if (typeof karar === "object") return { hatalar: {}, genel: karar.neden };

  if (karar === "yayinla") {
    const ad = metin(fd, "ad");
    const unvan = metin(fd, "unvan");
    const kanit = { kanitYolu: metin(fd, "kanitYolu"), kanitTarihi: metin(fd, "kanitTarihi"), kanit: metin(fd, "kanit") };
    const hatalar = { ...onayDenetle(ad, unvan), ...kanitDenetle(kanit, istanbulBugun(new Date())) };
    if (hataVar(hatalar)) return { hatalar };
    const istek = await istekDurumu({ urun: once.u.slug, dil: once.kilavuz.dil, revizyon: once.kilavuz.revizyon });
    const engel = istek.tamam ? panelEngeli(istek.veri) : istek.neden;
    if (engel) return { hatalar: {}, genel: engel };
    const y = await kilavuzYayinla({
      urun: once.u.slug,
      dil: once.kilavuz.dil,
      revizyon: once.kilavuz.revizyon,
      onaylayan: onaylayanMetni(ortamBilgisi().ortam, ad, unvan),
      not: kanitMetni(kanit),
    });
    if (!y.tamam) return { hatalar: {}, genel: y.neden };
  }
  const k = await yayinKaydet(t, once.u.slug, taslakKaydet, taslakOku);
  if (!k.tamam)
    return { hatalar: {}, genel: `Kılavuz yayında ama kurulum kaydedilemedi: ${k.neden}. Sayfayı yenileyip tamamlayın.` };
  redirect(kurulumYolu(t.firmaSlug, `?urun=${once.u.slug}&adim=8`));
}
