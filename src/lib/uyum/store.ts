// Sahip: A. Uyum denetimi verisi: her ürün için UyumGirdisi. Servis rolü gerekir (approvals, manual_chunks anon'a kapalı).
// Satış demoları (products.demo_until dolu) denetime girmez: üretici onayı yoktur, yayınlanmaz.
import type { SupabaseClient } from "@supabase/supabase-js";
import { demoChunks, demoCompanies, demoProducts } from "@/lib/demo-data";
import type { UyumGirdisi, UyumKilavuzu } from "./denetim";

interface KilavuzSatiri {
  id: string;
  locale: string;
  revision: string;
  status: UyumKilavuzu["durum"];
  pdf_url: string | null;
  approvals: { approved_by: string; note?: string | null; approved_at?: string; request_id?: string | null }[] | null;
}
interface UrunSatiri {
  slug: string;
  name: string;
  model: string;
  serial_range: string | null;
  status: string;
  target_locales: string[] | null;
  declaration_url?: string | null;
  gtin?: string | null;
  showroom_approvals?: { product_id: string } | null;
  companies: { slug?: string; name: string; service_email: string | null; service_whatsapp: string | null } | null;
  manuals: KilavuzSatiri[] | null;
}

async function parcaSay(db: SupabaseClient, manualId: string, yalnizRiskli: boolean): Promise<number> {
  let q = db.from("manual_chunks").select("id", { count: "exact", head: true }).eq("manual_id", manualId);
  if (yalnizRiskli) q = q.eq("is_risk", true);
  const { count, error } = await q;
  if (error) throw new Error(`manual_chunks sayımı başarısız: ${error.message}`);
  return count ?? 0;
}

/** `firma` (adresi) verilirse yalnızca onun ürünleri okunur (yönetim karnesi).
 * `kilavuzsuzlar`: kılavuzu olmayan yalnız 3D ürünler de işaretli gelir.
 * `slug` verilirse yalnızca o ürün okunur (uyum dosyası tek ürün ister; bütün ürünlerin parça sayımı gereksiz). */
export async function supabaseUyumGirdileri(db: SupabaseClient, secenek: { slug?: string; firma?: string; kilavuzsuzlar?: boolean } = {}): Promise<UyumGirdisi[]> {
  // Sonradan eklenen isteğe bağlı alanlar: migration'ı (core_hedef_pazar, core_uygunluk_beyani) uygulanmamış ortamda
  // masaüstü uygulaması önce güncellenebilir; hata o alanı adıyla söylerse alan çıkarılıp yeniden denenir (madde uyarı olur).
  const istege = ["target_locales", "declaration_url", "gtin", "showroom_approvals(product_id)"];
  const sorgu = () => {
    let q = db
      .from("products")
      .select(
        `slug, name, model, serial_range, status, ${istege.map((a) => `${a}, `).join("")}companies${secenek.firma === undefined ? "" : "!inner"}(slug, name, service_email, service_whatsapp), manuals(id, locale, revision, status, pdf_url, approvals(*))`,
      )
      .is("demo_until", null);
    if (secenek.slug !== undefined) q = q.eq("slug", secenek.slug);
    if (secenek.firma !== undefined) q = q.eq("companies.slug", secenek.firma);
    return q.order("slug");
  };
  let { data, error } = await sorgu();
  // Her hata en çok bir eksik sütunu söyler: istege'deki her alan için bir deneme hakkı.
  for (let i = 0, n = istege.length; error && i < n; i++) {
    const eksik = istege.find((a) => error!.message.includes(a.replace(/\(.*/, "")));
    if (!eksik) break;
    istege.splice(istege.indexOf(eksik), 1);
    ({ data, error } = await sorgu());
  }
  if (error) throw new Error(`products sorgusu başarısız: ${error.message}`);
  // Yalnız 3D sayfası olarak yayınlanan, kılavuzu hiç olmayan ürün denetlenemez. `kilavuzsuzlar` istenirse işaretli gelir
  // (Uyum ekranı ve karne "denetlenmedi" yazar), istenmezse hiç gelmez.
  const yalniz3d = (u: UrunSatiri) => Boolean(u.showroom_approvals) && (u.manuals ?? []).length === 0;
  const urunler = ((data ?? []) as unknown as UrunSatiri[]).filter((u) => secenek.kilavuzsuzlar || !yalniz3d(u));

  return Promise.all(
    urunler.map(async (u) => {
      const kilavuzlar = await Promise.all(
        (u.manuals ?? []).map(async (k): Promise<UyumKilavuzu> => {
          // Parça sayımı yalnızca yayındaki kılavuz için gerekir (föy ve uyum yalnızca güncel revizyona bakar).
          // İki sayım aynı anda gider (önce art arda bekleniyordu: her kılavuz iki gidiş-dönüş).
          const yayinda = k.status === "published";
          const [parcaSayisi, riskliParca] = yayinda
            ? await Promise.all([parcaSay(db, k.id, false), parcaSay(db, k.id, true)])
            : [0, 0];
          return {
            dil: k.locale,
            revizyon: k.revision,
            durum: k.status,
            pdfUrl: k.pdf_url,
            onaylayan: k.approvals?.[0]?.approved_by ?? null,
            onayNotu: k.approvals?.[0]?.note ?? null,
            onayZamani: k.approvals?.[0]?.approved_at ?? null,
            onayBaglantisi: Boolean(k.approvals?.[0]?.request_id),
            parcaSayisi,
            riskliParca,
          };
        }),
      );
      return {
        urun: { slug: u.slug, ad: u.name, model: u.model, seriAraligi: u.serial_range, durum: u.status },
        firma: {
          ...(u.companies?.slug ? { slug: u.companies.slug } : {}),
          ad: u.companies?.name ?? "",
          servisEposta: u.companies?.service_email ?? null,
          servisWhatsapp: u.companies?.service_whatsapp ?? null,
        },
        kilavuzlar,
        ...(yalniz3d(u) ? { kilavuzsuz: true } : {}),
        // boş liste = hedef pazar bilinmiyor (denetimde uyarı)
        ...(u.target_locales && u.target_locales.length > 0 ? { hedefDiller: u.target_locales } : {}),
        beyanUrl: u.declaration_url ?? null,
        gtin: u.gtin ?? null,
      };
    }),
  );
}

/** Supabase hiç ayarlı değilken örnek veri (testler ve yerel geliştirme). */
export function ornekUyumGirdileri(): UyumGirdisi[] {
  return demoProducts.map((p) => {
    const f = demoCompanies.find((c) => c.slug === p.companySlug);
    const parca = (dil: string) => (demoChunks[p.slug] as Record<string, { isRisk: boolean }[]> | undefined)?.[dil] ?? [];
    return {
      urun: { slug: p.slug, ad: p.name, model: p.model, seriAraligi: p.serialRange, durum: "published" },
      beyanUrl: p.declarationUrl ?? null,
      firma: { slug: p.companySlug, ad: f?.name ?? "", servisEposta: f?.serviceEmail ?? null, servisWhatsapp: f?.serviceWhatsapp ?? null },
      kilavuzlar: [
        ...p.manuals.map((m) => ({
          dil: m.locale,
          revizyon: m.revision,
          durum: "published" as const,
          pdfUrl: m.pdfUrl,
          onaylayan: "Örnek veri",
          onayNotu: "Kanıt: örnek veri, gerçek onay değildir",
          parcaSayisi: parca(m.locale).length,
          riskliParca: parca(m.locale).filter((c) => c.isRisk).length,
        })),
        ...(p.previousManuals ?? []).map((m) => ({
          dil: m.locale,
          revizyon: m.revision,
          durum: "superseded" as const,
          pdfUrl: m.pdfUrl,
          onaylayan: "Örnek veri",
          onayNotu: "Kanıt: örnek veri, gerçek onay değildir",
          parcaSayisi: 0,
          riskliParca: 0,
        })),
      ],
    };
  });
}
