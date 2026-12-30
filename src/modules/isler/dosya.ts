// Sahip: A. Firmanın iş dosyası: ürün tablosu + sıradaki işler + teslim listesi. Kurulumdaki (yalnızca taslağı olan) firma da açılır.
import { SITE_URL } from "@/app/(site)/site";
import { getServiceSupabase } from "@/lib/supabase";
import { uyumDenetle, type UyumDurumu } from "@/lib/uyum/denetim";
import { ornekUyumGirdileri, supabaseUyumGirdileri } from "@/lib/uyum/store";
import type { Bolum } from "@/modules/gelisim/veri";
import { acikBaglanti } from "@/modules/musteri/veri";
import { firmaDetay, type FirmaDetay, type UrunSatiri } from "@/modules/panel/firma-detay";
import { isListesi, teslimIcerigi, type Is, type IsFirmasi } from "./liste";
import { ornekDetay } from "./ornek";
import { teslimListesi, type TeslimMaddesi } from "./teslim-listesi";
import { isVerisi } from "./veri";

export interface DosyaUrunu extends Omit<UrunSatiri, "durum"> {
  durum: UrunSatiri["durum"] | "kurulumda";
  uyum: UyumDurumu | null;
  sirada: Is | null;
  /** Yayındaki ürüne yeni kılavuz sürümü başlatılabilir (süren bir sürüm yoksa) */
  yeniSurum: boolean;
}
export interface FirmaDosyasi {
  slug: string;
  ad: string;
  /** null: firma henüz veritabanında yok (kurulum sürüyor); ayarlar kurulum bitince açılır. */
  detay: FirmaDetay | null;
  isler: Is[];
  urunler: DosyaUrunu[];
  teslim: { liste: TeslimMaddesi[]; son: IsFirmasi["teslim"]; tabloVar: boolean; icerik: string[] };
}

async function uyumGirdileri(slug: string) {
  const sb = getServiceSupabase();
  try {
    return sb ? await supabaseUyumGirdileri(sb, { firma: slug }) : ornekUyumGirdileri().filter((g) => g.firma.slug === slug);
  } catch (e) {
    console.error("uyum verisi okunamadı:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** null: böyle bir firma yok. */
export async function firmaDosyasi(slug: string, simdi = new Date()): Promise<Bolum<FirmaDosyasi> | null> {
  const ornek = !getServiceSupabase() && !process.env.NEXT_PUBLIC_SUPABASE_URL;
  const o = ornek ? ornekDetay(slug) : null;
  const [d, v, girdiler, musteri] = await Promise.all([ornek ? (o ? { durum: "tamam" as const, veri: o } : null) : firmaDetay(slug), isVerisi(simdi), uyumGirdileri(slug), acikBaglanti(slug)]);
  if (d?.durum === "yok") return d;
  if (v.durum === "yok") return v;
  const f = v.veri.firmalar.find((x) => x.slug === slug);
  if (!f) return null;
  const isler = isListesi({ firmalar: [f], teslimVar: v.veri.teslimVar }, simdi);
  const detay = d?.veri ?? null;
  const uyum = girdiler?.map((g) => ({ slug: g.urun.slug, ad: `${g.urun.ad} ${g.urun.model}`, yayinda: g.urun.durum === "published", sonuc: uyumDenetle(g) })) ?? null;
  const taslakUrunleri = f.taslak?.veri.urunler ?? [];
  const suren = new Set(taslakUrunleri.filter((u) => !u.yayinda).map((u) => u.slug));

  const urunler = (detay?.urunler ?? []).map(
    (u): DosyaUrunu => ({
      ...u,
      durum: u.durum === "taslak" && suren.has(u.slug) ? "kurulumda" : u.durum,
      uyum: u.durum === "yayında" ? (uyum?.find((x) => x.slug === u.slug)?.sonuc.genel ?? null) : null,
      sirada: isler.find((i) => i.urun === u.slug) ?? null,
      yeniSurum: u.durum === "yayında" && !suren.has(u.slug),
    }),
  );
  const bilinen = new Set(urunler.map((u) => u.slug));
  for (const u of taslakUrunleri)
    if (!bilinen.has(u.slug))
      urunler.push({ slug: u.slug, ad: u.ad, model: u.model, durum: "kurulumda", demoBitis: null, kilavuzlar: [], uc3d: false, uyum: null, sirada: isler.find((i) => i.urun === u.slug) ?? null, yeniSurum: false });

  const yayinda = urunler.filter((u) => u.durum === "yayında");
  const kok = detay?.alanAdi && detay.alanDogrulandi ? `https://${detay.alanAdi}` : SITE_URL;
  return {
    durum: "tamam",
    veri: {
      slug,
      ad: detay?.ad ?? f.ad,
      detay,
      isler,
      urunler,
      teslim: {
        son: f.teslim,
        tabloVar: v.veri.teslimVar,
        icerik: teslimIcerigi(f.urunler),
        liste: teslimListesi({
          firma: slug,
          isler,
          yayinda: yayinda.map((u) => u.slug),
          yayinda3d: yayinda.filter((u) => u.uc3d).length,
          bekleyen: urunler.filter((u) => u.durum === "kurulumda" || u.durum === "taslak").map((u) => `${u.ad} ${u.model}`.trim()),
          uyum: uyum?.filter((u) => u.yayinda) ?? null,
          servisVar: Boolean(detay?.whatsapp || detay?.eposta),
          kok,
          musteriSayfasi: musteri !== null && musteri !== "eksik",
        }),
      },
    },
  };
}
