"use server";
// Sahip: B. Firma kur sihirbazı adım 1–3 sunucu eylemleri: doğrula → dosya yükle → taslağı kaydet → sonraki adım.
// Servis anahtarı yalnızca burada (sunucu) kullanılır. /admin/kurulum/... sayfasına POST edilir; src/proxy.ts
// matcher'ı (/admin/:path*) bu istekleri de Basic Auth'tan geçirir.
import { redirect } from "next/navigation";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { cekirdekFirma, servisVar } from "@/modules/kurulum/cekirdek";
import { dosyaDenetle, dosyaYukle } from "@/modules/kurulum/dosya";
import { firmaFormuDenetle, kilavuzFormuDenetle, urunFormuDenetle, type AlanHatalari, type Dil } from "@/modules/kurulum/form";
import {
  doluAdresler,
  taslakKaydet,
  taslakOku,
  type KurulumTaslagi,
  type UrunTaslagi,
} from "@/modules/kurulum/taslak";
import type { FormDurumu } from "./_bilesen/durum";

const ANAHTAR_YOK = "Sunucu anahtarı yok; kayıt yapılamaz.";
const BULUNAMADI = "Kurulum bulunamadı; Firmalar ekranından yeniden açın.";
const ADRES_DOLU = "Bu adres kullanılıyor.";

const metin = (fd: FormData, ad: string): string => {
  const v = fd.get(ad);
  return typeof v === "string" ? v.trim() : "";
};
const dosya = (fd: FormData, ad: string): File | null => {
  const v = fd.get(ad);
  return v instanceof File && v.size > 0 ? v : null;
};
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

/** Adım 1: firma. Yeni taslak açar ya da var olanı (adres kilitli değilse adresiyle birlikte) günceller. */
export async function firmaKaydet(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const oncekiSlug = metin(fd, "onceki");
  let mevcut: KurulumTaslagi | null = null;
  if (oncekiSlug) {
    const g = await taslakGetir(oncekiSlug);
    if ("hata" in g) return g.hata;
    mevcut = g.t;
    if (mevcut.veri.urunEkleme) return { hatalar: {}, genel: "Ürün ekleme kipinde firma bilgileri değiştirilemez." };
  }
  const slug = mevcut?.veri.firmaKilitli ? mevcut.firmaSlug : metin(fd, "slug");
  const ad = metin(fd, "ad");
  const whatsapp = metin(fd, "whatsapp");
  const eposta = metin(fd, "eposta");
  const logo = dosya(fd, "logo");

  // Çekirdekte var olan firma: ürün ekleme kipine yönlendir (kendi adresi değilse).
  if (slug && slug !== mevcut?.firmaSlug && (await cekirdekFirma(slug)))
    return { hatalar: { slug: "Bu firma zaten var." }, varOlan: slug };

  const dolu = (await doluAdresler()).firmalar;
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
  const t: KurulumTaslagi = mevcut
    ? { ...mevcut, firmaSlug: slug, adim: Math.max(mevcut.adim, 2), veri: { ...mevcut.veri, firma } }
    : { firmaSlug: slug, adim: 2, guncelleme: "", veri: { firma, firmaKilitli: false, urunEkleme: false, urunler: [] } };
  const k = await taslakKaydet(
    t,
    mevcut ? metin(fd, "guncelleme") || mevcut.guncelleme : null,
    mevcut && mevcut.firmaSlug !== slug ? mevcut.firmaSlug : undefined,
  );
  if (!k.tamam) return k.neden === ADRES_DOLU ? { hatalar: { slug: k.neden } } : { hatalar: {}, genel: k.neden };
  redirect(kurulumYolu(slug, "?adim=2"));
}

/** Çekirdekteki firmaya ürün eklemek için taslak açar (1. adım salt okunur, 2. adımdan devam). */
export async function urunEklemeBaslat(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const slug = metin(fd, "firma");
  const var_ = await taslakOku(slug);
  if (var_.durum === "yok") return { hatalar: {}, genel: var_.neden };
  if (!var_.veri) {
    const c = await cekirdekFirma(slug);
    if (!c) return { hatalar: {}, genel: "Bu adresle kurulmuş firma bulunamadı." };
    const k = await taslakKaydet(
      {
        firmaSlug: c.slug,
        adim: 2,
        guncelleme: "",
        veri: {
          firma: { slug: c.slug, ad: c.ad, logo: c.logo ?? undefined },
          // Çekirdekteki firmanın adresi zaten kalıcı.
          firmaKilitli: true,
          urunEkleme: true,
          urunler: [],
        },
      },
      null,
    );
    if (!k.tamam) return { hatalar: {}, genel: k.neden };
  }
  redirect(kurulumYolu(slug, "?adim=2"));
}

/** Adım 2: ürün listesi. Satırlar "urunler.<i>.<alan>"; "onceki" satırın taslaktaki eski adresi. */
export async function urunleriKaydet(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;

  const siralar = [...fd.keys()]
    .map((k) => /^urunler\.(\d+)\.ad$/.exec(k)?.[1])
    .filter((x): x is string => x !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
  const satirlar = siralar.map((n) => {
    const al = (alan: string) => metin(fd, `urunler.${n}.${alan}`);
    const eski = t.veri.urunler.find((u) => u.slug === al("onceki"));
    return {
      eski,
      ad: al("ad"),
      model: al("model"),
      seri: al("seri"),
      slug: eski?.kilitli ? eski.slug : al("slug"),
      foto: dosya(fd, `urunler.${n}.foto`),
    };
  });

  const kalan = new Set(satirlar.map((s) => s.eski?.slug));
  if (t.veri.urunler.some((u) => u.kilitli && !kalan.has(u.slug)))
    return { hatalar: {}, genel: "Adresi kilitli ürün listeden çıkarılamaz." };

  const dolu = (await doluAdresler()).urunler;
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
    metin(fd, "guncelleme") || t.guncelleme,
  );
  if (!k.tamam) return { hatalar: {}, genel: k.neden };
  const sirada = urunler.find((u) => u.adim === 3);
  redirect(kurulumYolu(t.firmaSlug, sirada ? `?urun=${sirada.slug}&adim=3` : ""));
}

/** Adım 3 (ürün başına): kılavuz dili, revizyonu, yayın tarihi ve PDF'i. */
export async function kilavuzKaydet(_onceki: FormDurumu, fd: FormData): Promise<FormDurumu> {
  if (!servisVar()) return { hatalar: {}, genel: ANAHTAR_YOK };
  const g = await taslakGetir(metin(fd, "firma"));
  if ("hata" in g) return g.hata;
  const t = g.t;
  const urunSlug = metin(fd, "urun");
  const u = t.veri.urunler.find((x) => x.slug === urunSlug);
  if (!u) return { hatalar: {}, genel: "Ürün bu kurulumda yok; Ürünler adımından seçin." };

  const dil = metin(fd, "dil");
  const revizyon = metin(fd, "revizyon");
  const tarih = metin(fd, "tarih");
  const pdf = dosya(fd, "pdf");
  const hatalar = kilavuzFormuDenetle({ dil, revizyon, tarih, pdfVar: !!pdf || !!u.kilavuz?.pdf });
  const pdfHata = pdf && dosyaDenetle({ ad: pdf.name, tip: pdf.type, boyut: pdf.size }, "pdf");
  if (pdfHata) hatalar.pdf = pdfHata;
  if (hataVar(hatalar)) return { hatalar };

  let pdfAdres = u.kilavuz?.pdf;
  if (pdf) {
    const y = await dosyaYukle(pdf, "pdf", t.firmaSlug);
    if (!y.tamam) return { hatalar: { pdf: y.neden } };
    pdfAdres = y.adres;
  }
  const yeni: UrunTaslagi = {
    ...u,
    kilavuz: { dil: dil as Dil, revizyon, tarih, pdf: pdfAdres },
    adim: Math.max(u.adim, 4) as UrunTaslagi["adim"],
  };
  const k = await taslakKaydet(
    {
      ...t,
      adim: Math.max(t.adim, 4),
      veri: { ...t.veri, urunler: t.veri.urunler.map((x) => (x.slug === u.slug ? yeni : x)) },
    },
    metin(fd, "guncelleme") || t.guncelleme,
  );
  if (!k.tamam) return { hatalar: {}, genel: k.neden };
  redirect(kurulumYolu(t.firmaSlug, `?urun=${u.slug}&adim=4`));
}
