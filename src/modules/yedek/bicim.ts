// Tek tıkla yedek: bütün veriyi tek zip dosyasına alma ve başka ortama (TEST/CANLI/ortağın bilgisayarı) yükleme.
// Bu dosya SAF mantık: yedek biçimi, doğrulama, adres çevirme, aktarım sırası. Veritabanı/Storage işi
// disa-aktar.ts ve ice-aktar.ts'te.
//
// Zip içeriği: `yedek.json` + `dosyalar/<yol>` (Storage'daki PDF/görseller). Dışarı ALINMAYANLAR (bilerek):
// analytics_events ve chat_logs (ölçüm verisi ortama aittir), approval_requests (jeton özetleri gizlidir),
// demo ürünleri (süreli, satış demosu).
import { GLB_YOLU } from "@/lib/glb-yolu";
import { BAYI_KODU } from "@/modules/bayi/metin";
import { gtinGecerli } from "@/lib/gs1/gtin";
import type { Paket } from "@/lib/manual/paket";
import { YEDEK_BAGLANTI_KANITI } from "@/lib/onay-kaniti";

export const YEDEK_BICIMI = "aum-yedek";
export const YEDEK_SURUMU = 1;
export const KOVALAR = ["kaynak", "yayin"] as const;
export type Kova = (typeof KOVALAR)[number];

export const IZINLI_TIPLER = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/svg+xml"] as const;

/** dosya.ts'teki yükleme yolu biçimiyle aynı: <firma>/<12 hex>-<güvenli ad>. Başka yol içeri alınmaz. */
export const DOSYA_YOLU = /^[a-z0-9][a-z0-9-]{0,79}\/[0-9a-f]{12}-[a-z0-9.-]+$/;
const GLB = "model/gltf-binary";
/** Yedeğe girebilen dosya: yükleme yolu + izinli tür, ya da panelin yüklediği 3D model. */
export const yedeklenir = (yol: string, tip: string): boolean =>
  (DOSYA_YOLU.test(yol) && (IZINLI_TIPLER as readonly string[]).includes(tip)) || (GLB_YOLU.test(yol) && tip === GLB);
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

export type KilavuzDurumu = "draft" | "published" | "superseded";

export interface YedekKilavuz {
  durum: KilavuzDurumu;
  /** baglanti: üretici kaynak ortamda kendi onay bağlantısından onayladı (jeton kaydı yedeğe girmez). */
  onay: { onaylayan: string; not: string | null; tarih: string; baglanti?: boolean } | null;
  /** kilavuz_aktar'ın girdisiyle aynı biçim */
  paket: Paket;
  /** Bu revizyonun verildiği makineler (deliveries). İsteğe bağlı: eski yedeklerde yok. */
  teslimler?: { seri: string; tarih: string; musteri: string | null }[];
}

export interface YedekUrun {
  slug: string;
  ad: string;
  model: string;
  seriAraligi: string | null;
  gorsel: string | null;
  model3d: string | null;
  /** Satıldığı pazarların dilleri (products.target_locales). İsteğe bağlı: eski yedeklerde yok. */
  hedefDiller?: string[];
  /** AB uygunluk beyanı PDF adresi (products.declaration_url). İsteğe bağlı: eski yedeklerde yok. */
  beyan?: string | null;
  /** GS1 GTIN-14 (products.gtin). İsteğe bağlı: eski yedeklerde yok. */
  gtin?: string | null;
  durum: "draft" | "published" | "archived";
  parcalar: {
    tag: string;
    label: string;
    sku: string | null;
    /** Ad çevirileri ve stok (core_parca_bilgisi). İsteğe bağlı: eski yedeklerde yok. */
    labels?: Record<string, string>;
    stok?: { durum: string; gun: number | null; tarih: string };
  }[];
  varliklar3d: { glb_url: string; usdz_url: string | null; size_bytes: number | null }[];
  kilavuzlar: YedekKilavuz[];
}

export interface YedekBayi {
  kod: string;
  ad: string;
  whatsapp: string | null;
  eposta: string | null;
  dil: string;
  acik: boolean;
}

export interface YedekFirma {
  slug: string;
  ad: string;
  logo: string | null;
  whatsapp: string | null;
  eposta: string | null;
  alanAdi: string | null;
  /** Potansiyel müşteri bildirimi adresi ve bayiler (core_bayi_ilgi). İsteğe bağlı: eski yedeklerde yok. */
  satisEposta?: string | null;
  bayiler?: YedekBayi[];
  /** Firmaya verilen teslim paketleri (handovers). İsteğe bağlı: eski yedeklerde yok. */
  teslimler?: { zaman: string; icerik: string[] }[];
  urunler: YedekUrun[];
}

/** Taş showroom'u firması (stone_companies, stone_slabs): satırlar tablodaki adlarıyla. */
export interface YedekTasFirmasi {
  slug: string;
  name: string;
  currency: string;
  whatsapp: string | null;
  email: string | null;
  published: boolean;
  plakalar: ({ code: string; status: string } & Record<string, unknown>)[];
}
/** Plakanın yedeğe giren sütunları; başka alan içeri alınmaz. */
export const TAS_PLAKA_ALANLARI = [
  "code", "name_tr", "name_en", "name_ar", "kind", "finish", "lot", "width_cm", "height_cm", "thickness_mm", "stock", "m2_cents", "bookmatch", "photo_url", "photo_small_url", "status",
] as const;

export interface YedekDosya {
  yol: string;
  kovalar: Kova[];
  tip: string;
  boyut: number;
}

export interface Yedek {
  bicim: typeof YEDEK_BICIMI;
  surum: number;
  olusturma: string;
  /** Kaynak ortamın açık Storage adresi öneki (sonu `/`); içe alırken hedefinkiyle değiştirilir. */
  yayinOnek: string;
  firmalar: YedekFirma[];
  taslaklar: { firma_slug: string; adim: number; veri: unknown }[];
  dosyalar: YedekDosya[];
  /** İsteğe bağlı: eski yedeklerde yok. */
  taslar?: YedekTasFirmasi[];
}

const nesne = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const metin = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/** Yedek JSON'unu denetler. Hatalar Türkçe ve ilk 10 ile sınırlı; boşsa yedek geçerli. */
export function yedekDenetle(girdi: unknown): { yedek: Yedek | null; hatalar: string[] } {
  const hatalar: string[] = [];
  const ekle = (m: string) => {
    if (hatalar.length < 10) hatalar.push(m);
  };
  if (!nesne(girdi) || girdi.bicim !== YEDEK_BICIMI)
    return { yedek: null, hatalar: ["Bu bir Ürün Merkezi yedeği değil."] };
  if (girdi.surum !== YEDEK_SURUMU) {
    return { yedek: null, hatalar: [`Yedek sürümü desteklenmiyor (${String(girdi.surum)}); uygulamayı güncelleyin.`] };
  }
  if (!metin(girdi.yayinOnek) || !girdi.yayinOnek.endsWith("/")) ekle("yayinOnek eksik.");
  if (!Array.isArray(girdi.firmalar)) ekle("firmalar eksik.");
  if (!Array.isArray(girdi.taslaklar)) ekle("taslaklar eksik.");
  if (!Array.isArray(girdi.dosyalar)) ekle("dosyalar eksik.");
  if (hatalar.length) return { yedek: null, hatalar };

  const firmalar = girdi.firmalar as unknown[];
  for (const [i, f] of firmalar.entries()) {
    if (!nesne(f) || !metin(f.slug) || !SLUG.test(f.slug) || !metin(f.ad) || !Array.isArray(f.urunler)) {
      ekle(`Firma ${i + 1} geçersiz.`);
      continue;
    }
    if (f.bayiler !== undefined && !(Array.isArray(f.bayiler) && f.bayiler.every((b) => nesne(b) && metin(b.kod) && BAYI_KODU.test(b.kod) && metin(b.ad) && metin(b.dil))))
      ekle(`${f.slug}: bayi listesi geçersiz.`);
    if (f.teslimler !== undefined && !(Array.isArray(f.teslimler) && f.teslimler.every((t) => nesne(t) && metin(t.zaman) && !Number.isNaN(Date.parse(t.zaman)) && Array.isArray(t.icerik) && t.icerik.length > 0 && t.icerik.every(metin))))
      ekle(`${f.slug}: teslim kaydı geçersiz.`);
    for (const u of f.urunler as unknown[]) {
      if (!nesne(u) || !metin(u.slug) || !SLUG.test(u.slug) || !metin(u.ad) || !metin(u.model)) {
        ekle(`${f.slug}: geçersiz ürün.`);
        continue;
      }
      if (!["draft", "published", "archived"].includes(String(u.durum))) ekle(`${u.slug}: ürün durumu geçersiz.`);
      if (
        u.hedefDiller !== undefined &&
        (!Array.isArray(u.hedefDiller) || u.hedefDiller.length > 30 || !u.hedefDiller.every((d) => typeof d === "string" && /^[a-z]{2}$/.test(d)))
      ) {
        ekle(`${u.slug}: hedef pazar dilleri geçersiz.`);
      }
      if (
        u.beyan !== undefined &&
        u.beyan !== null &&
        !(typeof u.beyan === "string" && u.beyan.length <= 2000 && /^https:\/\/\S+$/.test(u.beyan))
      ) {
        ekle(`${u.slug}: uygunluk beyanı adresi geçersiz.`);
      }
      if (
        u.gtin !== undefined &&
        u.gtin !== null &&
        !(typeof u.gtin === "string" && /^[0-9]{14}$/.test(u.gtin) && gtinGecerli(u.gtin))
      ) {
        ekle(`${u.slug}: GTIN geçersiz.`);
      }
      if (!Array.isArray(u.parcalar) || !Array.isArray(u.varliklar3d) || !Array.isArray(u.kilavuzlar)) {
        ekle(`${u.slug}: ürün alanları eksik.`);
        continue;
      }
      for (const k of u.kilavuzlar as unknown[]) {
        const p = nesne(k) && nesne(k.paket) ? k.paket : null;
        const kil = p && nesne(p.kilavuz) ? p.kilavuz : null;
        if (
          !nesne(k) ||
          !p ||
          !kil ||
          !["draft", "published", "superseded"].includes(String(k.durum)) ||
          !metin(kil.dil) ||
          !metin(kil.revizyon) ||
          !Array.isArray(p.parcalar)
        ) {
          ekle(`${u.slug}: geçersiz kılavuz kaydı.`);
          continue;
        }
        if (
          k.teslimler !== undefined &&
          !(Array.isArray(k.teslimler) && k.teslimler.every((t) => nesne(t) && metin(t.seri) && metin(t.tarih) && /^\d{4}-\d{2}-\d{2}$/.test(t.tarih) && (t.musteri === null || metin(t.musteri))))
        ) {
          ekle(`${u.slug} ${kil.dil}/${kil.revizyon}: teslim kaydı geçersiz.`);
        }
        if (k.durum !== "draft" && !(nesne(k.onay) && metin(k.onay.onaylayan))) {
          ekle(`${u.slug} ${kil.dil}/${kil.revizyon}: yayınlanmış kılavuzun onay kaydı yok; içeri alınmaz.`);
        } else if (k.durum !== "draft" && Number.isNaN(Date.parse(String((k.onay as Record<string, unknown>).tarih)))) {
          ekle(`${u.slug} ${kil.dil}/${kil.revizyon}: onay tarihi okunamadı; içeri alınmaz.`);
        }
      }
    }
  }
  for (const t of girdi.taslaklar as unknown[]) {
    if (!nesne(t) || !metin(t.firma_slug) || !SLUG.test(t.firma_slug) || typeof t.adim !== "number" || !("veri" in t)) {
      ekle("Geçersiz kurulum taslağı.");
    }
  }
  if (
    girdi.taslar !== undefined &&
    !(
      Array.isArray(girdi.taslar) &&
      girdi.taslar.every(
        (t) => nesne(t) && metin(t.slug) && SLUG.test(t.slug) && metin(t.name) && metin(t.currency) && Array.isArray(t.plakalar) && t.plakalar.every((p) => nesne(p) && metin(p.code) && SLUG.test(p.code) && metin(p.status)),
      )
    )
  )
    ekle("Taş showroom kaydı geçersiz.");
  for (const d of girdi.dosyalar as unknown[]) {
    if (
      !nesne(d) ||
      !metin(d.yol) ||
      !yedeklenir(d.yol, String(d.tip)) ||
      !Array.isArray(d.kovalar) ||
      d.kovalar.length === 0 ||
      !d.kovalar.every((k) => (KOVALAR as readonly unknown[]).includes(k))
    ) {
      ekle(`Geçersiz dosya kaydı: ${nesne(d) ? String(d.yol) : "?"}`);
    }
  }
  return hatalar.length ? { yedek: null, hatalar } : { yedek: girdi as unknown as Yedek, hatalar: [] };
}

/**
 * Kaynak ortamın Storage adreslerini hedefinkiyle değiştirir (yedek metni üzerinde). Önekler URL'dir; JSON'da
 * kaçışlı karakter içermez, bu yüzden düz metin değişimi güvenlidir.
 */
export function adresleriCevir(metni: string, kaynakOnek: string, hedefOnek: string): string {
  if (!kaynakOnek || kaynakOnek === hedefOnek) return metni;
  return metni.split(kaynakOnek).join(hedefOnek);
}

export type Yol = "taslak" | "yayinla" | "eski";

export interface KilavuzAdimi {
  kilavuz: YedekKilavuz;
  yol: Yol;
}

export interface HedefYayinli {
  revizyon: string;
  /** YYYY-AA-GG ya da null */
  tarih: string | null;
}

/**
 * Bir ürünün kılavuzları için aktarım sırası ve yolu.
 * - taslak: yalnızca aktarılır.
 * - yayinla: aktarılır + onayla yayınlanır (hedefteki önceki yayın "superseded" olur).
 * - eski: aktarılır + onay kaydı yazılır + "superseded"; hedefteki yayına DOKUNMAZ (eski sürüm geri gelmez).
 * Hedefte aynı dilde başka revizyon yayındaysa ve yedektekinin tarihi ondan yeni değilse kılavuz "eski" yoluna düşer.
 * Aynı dilde birden çok yayınlanacak varsa yalnızca en yeni tarihlisi "yayinla" olur, diğerleri "eski" (sondaki kazanır).
 */
export function kilavuzSirasi(
  kilavuzlar: YedekKilavuz[],
  hedefYayinli: ReadonlyMap<string, HedefYayinli>,
): KilavuzAdimi[] {
  const tarih = (k: YedekKilavuz) => k.paket.kilavuz.yayinTarihi || "";
  const dilin = (k: YedekKilavuz) => k.paket.kilavuz.dil;
  const yayinlanacak = kilavuzlar.filter((k) => k.durum === "published");
  const kazanan = new Map<string, YedekKilavuz>();
  for (const k of yayinlanacak) {
    const onceki = kazanan.get(dilin(k));
    if (
      !onceki ||
      tarih(k) > tarih(onceki) ||
      (tarih(k) === tarih(onceki) && k.paket.kilavuz.revizyon > onceki.paket.kilavuz.revizyon)
    ) {
      kazanan.set(dilin(k), k);
    }
  }
  const adimlar: KilavuzAdimi[] = kilavuzlar.map((k) => {
    if (k.durum === "draft") return { kilavuz: k, yol: "taslak" as const };
    if (k.durum === "superseded") return { kilavuz: k, yol: "eski" as const };
    if (kazanan.get(dilin(k)) !== k) return { kilavuz: k, yol: "eski" as const };
    const h = hedefYayinli.get(dilin(k));
    if (h && h.revizyon !== k.paket.kilavuz.revizyon && (h.tarih ?? "") >= tarih(k))
      return { kilavuz: k, yol: "eski" as const };
    return { kilavuz: k, yol: "yayinla" as const };
  });
  // Çeviri yalnızca kaynağı yayındayken yayınlanır (veritabanı kuralı): kaynak eski yoluna düştüyse çevirisi de eskidir.
  const cevirisi = (k: YedekKilavuz) => k.paket.kilavuz.kaynakDil;
  for (const a of adimlar) {
    const dil = cevirisi(a.kilavuz);
    if (!dil || a.yol !== "yayinla") continue;
    const rev = a.kilavuz.paket.kilavuz.kaynakRevizyon;
    const kaynakYayinda =
      hedefYayinli.get(dil)?.revizyon === rev ||
      adimlar.some((k) => !cevirisi(k.kilavuz) && k.yol === "yayinla" && dilin(k.kilavuz) === dil && k.kilavuz.paket.kilavuz.revizyon === rev);
    if (!kaynakYayinda) a.yol = "eski";
  }
  // Önce özgün kılavuzlar (çeviri kaynağını arar), sonra çeviriler. İçinde eski ve taslaklar önce, yayınlanacak sonda; tarihe göre.
  const sira = { taslak: 0, eski: 1, yayinla: 2 } as const;
  return adimlar.sort(
    (a, b) =>
      Number(Boolean(cevirisi(a.kilavuz))) - Number(Boolean(cevirisi(b.kilavuz))) ||
      sira[a.yol] - sira[b.yol] ||
      tarih(a.kilavuz).localeCompare(tarih(b.kilavuz)),
  );
}

const ESKI_IZ = /\s*\[yedekten geri yüklendi; asıl onay: ([^\]]+)\]/g;

/**
 * Geri yüklenecek onayın asıl tarihi ve notu. Eski sürümler tarihi geri yükleme günü yazıp aslını nota ekliyordu:
 * ilk iz asıl tarihtir. Bağlantıyla verilmiş onayın kanıtı nota geçer (bağlantı kaydı kaynak ortamda kalır).
 */
export function asilOnay(onay: NonNullable<YedekKilavuz["onay"]>): { tarih: string; not: string | null } {
  const iz = [...(onay.not ?? "").matchAll(ESKI_IZ)][0]?.[1];
  const not = (onay.not ?? "").replace(ESKI_IZ, "").trim();
  return {
    tarih: iz && !Number.isNaN(Date.parse(iz)) ? iz : onay.tarih,
    not: (onay.baglanti === true ? `${YEDEK_BAGLANTI_KANITI} ${not}`.trim() : not) || null,
  };
}

export interface Rapor {
  firmaYeni: number;
  urunYeni: number;
  kilavuzYeni: number;
  kilavuzVar: number;
  dosyaYeni: number;
  dosyaVar: number;
  taslakYeni: number;
  /** Atlanan/başarısız işlerin Türkçe açıklaması (en çok 30). */
  sorunlar: string[];
}

export const bosRapor = (): Rapor => ({
  firmaYeni: 0,
  urunYeni: 0,
  kilavuzYeni: 0,
  kilavuzVar: 0,
  dosyaYeni: 0,
  dosyaVar: 0,
  taslakYeni: 0,
  sorunlar: [],
});

export const yedekDosyaAdi = (an: Date): string =>
  `urun-merkezi-yedek-${an.toISOString().slice(0, 10)}-${an.toISOString().slice(11, 16).replace(":", "")}.zip`;
