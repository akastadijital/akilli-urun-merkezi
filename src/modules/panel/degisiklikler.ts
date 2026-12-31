// Sahip: A. Panel "Değişiklikler": kim, ne zaman, neyi değiştirdi (change_log; tetikleyici yazar, kayıt silinemez).
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";

const EN_COK = 200;

const VARLIK: Record<string, string> = {
  companies: "Firma",
  products: "Ürün",
  manuals: "Kılavuz",
  manual_chunks: "Kılavuz bölümü",
  error_codes: "Arıza kodu",
  parts: "Parça",
  assets_3d: "3D model",
  model_drafts: "3D taslağı",
  model_approvals: "3D üretici onayı",
  model_unapproved: "Onay kaydı olmayan 3D",
  showroom_approvals: "Yalnız 3D yayın onayı",
  dealers: "Bayi",
  lead_contacts: "Satış e-postası",
  approvals: "Üretici onayı",
  translation_items: "Çeviri (elle)",
  deliveries: "Seri numarası kaydı",
  handovers: "Firmaya teslim",
  stone_companies: "Taş firması",
  stone_slabs: "Taş plaka",
  stone_evidence: "Taş bilgisi kanıtı",
};
const ISLEM = { insert: "eklendi", update: "değişti", delete: "silindi" } as const;

const ALAN: Record<string, string> = {
  adet: "Adet",
  name: "Ad",
  label: "Ad",
  labels: "Adın çevirileri",
  slug: "Kalıcı adres",
  code: "Kod",
  model: "Model",
  serial_range: "Seri aralığı",
  image_url: "Görsel",
  logo_url: "Logo",
  model_3d_url: "3D model",
  glb_url: "Model dosyası",
  glb_path: "Taslak model dosyası",
  glb_sha256: "Model özeti",
  parts: "Parçalar",
  assets: "Modeller",
  dimensions: "Ölçü (m)",
  usdz_url: "iOS modeli",
  size_bytes: "Boyut (bayt)",
  service_whatsapp: "Servis WhatsApp",
  service_email: "Servis e-postası",
  custom_domain: "Alan adı",
  domain_verified_at: "Alan adı doğrulandı",
  status: "Durum",
  target_locales: "Hedef pazar dilleri",
  declaration_url: "AB uygunluk beyanı",
  gtin: "GTIN",
  demo_until: "Demo bitişi",
  locale: "Dil",
  revision: "Revizyon",
  published_at: "Yayın tarihi",
  pdf_url: "PDF",
  source_locale: "Kaynak dil",
  source_revision: "Kaynak revizyon",
  tag: "Etiket",
  part_tag: "Parça etiketi",
  sku: "Parça no",
  stock_status: "Stok",
  lead_days: "Teslim (iş günü)",
  stock_date: "Stok tarihi",
  whatsapp: "WhatsApp",
  email: "E-posta",
  active: "Açık",
  approved_by: "Onaylayan",
  approved_at: "Onay zamanı",
  request_id: "Onay bağlantısı kaydı",
  restored_at: "Yedekten geri yüklenme",
  note: "Not",
  section_title: "Bölüm başlığı",
  title: "Başlık",
  content: "Metin",
  cause: "Neden",
  solution: "Çözüm",
  notes: "Kontrol notları",
  is_risk: "Riskli bölüm",
  page_start: "İlk sayfa",
  page_end: "Son sayfa",
  ord: "Sıra",
  serial: "Seri numaraları",
  delivered_on: "Teslim tarihi",
  customer: "Müşteri firma",
  handed_at: "Teslim zamanı",
  contents: "Teslim edilenler",
  currency: "Para birimi",
  published: "Yayında",
  name_tr: "Ad (Türkçe)",
  name_en: "Ad (İngilizce)",
  name_ar: "Ad (Arapça)",
  kind: "Taş türü",
  finish: "Yüzey",
  lot: "Lot",
  width_cm: "En (cm)",
  height_cm: "Boy (cm)",
  thickness_mm: "Kalınlık (mm)",
  stock: "Stok (plaka)",
  m2_cents: "m² fiyatı (sent)",
  bookmatch: "Kelebek dizilir",
  photo_url: "Fotoğraf",
  photo_small_url: "Küçük fotoğraf",
  evidence_id: "Plaka bilgisinin kanıtı",
  price_evidence_id: "Fiyatın kanıtı",
  stock_evidence_id: "Stokun kaynağı",
  price_verified_on: "Fiyatın doğrulandığı gün",
  stock_verified_on: "Stokun doğrulandığı gün",
  informant: "Bildiren",
  channel: "Nasıl bildirildi",
  stated_on: "Bildirildiği gün",
  place: "Kanıtın yeri",
};
const DEGER: Record<string, string> = {
  draft: "taslak",
  published: "yayında",
  superseded: "önceki revizyon",
  archived: "arşivde",
  stokta: "stokta",
  tedarik: "tedarik edilir",
  auto: "otomatik",
  review: "kontrol bekliyor",
  human: "insan onayladı",
};

const zamanMetni = (iso: string) =>
  new Date(iso).toLocaleString("tr-TR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export function degerMetni(v: unknown, alan = ""): string {
  if (v === null || v === undefined || v === "") return "boş";
  if (typeof v === "boolean") return v ? "evet" : "hayır";
  if (typeof v === "string") {
    if (["status", "stock_status"].includes(alan)) return DEGER[v] ?? v;
    if (/^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v))) return zamanMetni(v);
    return v;
  }
  if (Array.isArray(v)) return v.length === 0 ? "boş" : v.every((x) => typeof x === "string") ? v.join(", ") : `${v.length} kayıt`;
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => `${k}: ${degerMetni(x)}`).join(", ") || "boş";
  return String(v);
}

const BAGLAM = 30;
/** Uzun metinde yalnızca değişen yer, iki yanından biraz metinle. */
export function kisaFark(once: string, sonra: string): [string, string] {
  if (once.length <= 120 && sonra.length <= 120) return [once, sonra];
  let bas = 0;
  while (bas < once.length && bas < sonra.length && once[bas] === sonra[bas]) bas++;
  let son = 0;
  while (son < once.length - bas && son < sonra.length - bas && once[once.length - 1 - son] === sonra[sonra.length - 1 - son]) son++;
  const kes = (s: string) => {
    const [a, b] = [Math.max(0, bas - BAGLAM), Math.min(s.length, s.length - son + BAGLAM)];
    const orta = s.slice(a, b);
    return `${a > 0 ? "…" : ""}${orta.length > 400 ? `${orta.slice(0, 400)}…` : orta}${b < s.length ? "…" : ""}`;
  };
  return [kes(once), kes(sonra)];
}

export interface DegisiklikAlani {
  ad: string;
  once: string | null;
  sonra: string | null;
}

/** Eklemede yalnızca yeni değer, silmede yalnızca eski değer yazılır. */
export function alanlar(islem: keyof typeof ISLEM, fark: Record<string, unknown>): DegisiklikAlani[] {
  return Object.entries(fark)
    .filter((x): x is [string, [unknown, unknown]] => Array.isArray(x[1]))
    .map(([alan, [o, s]]) => {
      const [once, sonra] = kisaFark(degerMetni(o, alan), degerMetni(s, alan));
      return { ad: ALAN[alan] ?? alan, once: islem === "insert" ? null : once, sonra: islem === "delete" ? null : sonra };
    })
    .sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
}

export interface Degisiklik {
  id: number;
  zaman: string;
  kim: string;
  /** "Ürün değişti" */
  ne: string;
  /** "Paketleme Makinesi PK-200" */
  kayit: string;
  firma: { adres: string; ad: string } | null;
  urun: string | null;
  urunAdresi: string | null;
  alanlar: DegisiklikAlani[];
}

interface Satir {
  id: number;
  created_at: string;
  actor: string;
  action: keyof typeof ISLEM;
  entity: string;
  record: string;
  company_slug: string | null;
  product_slug: string | null;
  changes: Record<string, unknown>;
}

/** En yeni 200 değişiklik; `firma` verilirse yalnızca o firmanın. */
export async function degisiklikler(firma: string | null): Promise<Bolum<{ satirlar: Degisiklik[]; firmaAdi: string | null }>> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  let s = sb.from("change_log").select("id, created_at, actor, action, entity, record, company_slug, product_slug, changes");
  if (firma) s = s.eq("company_slug", firma);
  const [r, f, u] = await Promise.all([
    s.order("id", { ascending: false }).limit(EN_COK).returns<Satir[]>(),
    sb.from("companies").select("slug, name").returns<{ slug: string; name: string }[]>(),
    sb.from("products").select("slug, name, model").returns<{ slug: string; name: string; model: string }[]>(),
  ]);
  if (r.error) {
    const yok = r.error.code === "PGRST205" || r.error.code === "42P01";
    return { durum: "yok", neden: yok ? "Migration uygulanmamış: 20261228090000_core_degisiklik_kaydi" : "Veritabanına ulaşılamadı" };
  }
  // Silinen firma ya da ürünün adı bulunamaz: adresi yazılır.
  const firmaAdi = new Map((f.data ?? []).map((x) => [x.slug, x.name]));
  const urunAdi = new Map((u.data ?? []).map((x) => [x.slug, `${x.name} ${x.model}`]));
  return {
    durum: "tamam",
    veri: {
      firmaAdi: firma ? (firmaAdi.get(firma) ?? firma) : null,
      satirlar: r.data.map((x) => ({
        id: x.id,
        zaman: zamanMetni(x.created_at),
        kim: x.actor,
        ne: `${VARLIK[x.entity] ?? x.entity} ${ISLEM[x.action]}`,
        kayit: x.record,
        firma: x.company_slug ? { adres: x.company_slug, ad: firmaAdi.get(x.company_slug) ?? x.company_slug } : null,
        // Ürünün kendi kaydında ad zaten `kayit`tır.
        urun: x.product_slug && x.entity !== "products" ? (urunAdi.get(x.product_slug) ?? x.product_slug) : null,
        urunAdresi: x.product_slug,
        alanlar: alanlar(x.action, x.changes),
      })),
    },
  };
}
