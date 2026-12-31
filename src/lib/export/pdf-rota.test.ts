// /api/export, /admin/kurulum/pdf ve /onay/<jeton>/pdf: kılavuz PDF'i özel kovadan imzalı adresle verilir,
// onaysız kılavuzun PDF'i açık adresle hiçbir yerden verilmez.
import { beforeEach, describe, expect, it, vi } from "vitest";

const durum = vi.hoisted(() => ({ istemci: null as unknown, onay: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => durum.istemci }));
vi.mock("@/modules/onay/deposu", () => ({ istekOku: async () => durum.onay }));

import { GET as exportGet } from "@/app/api/export/route";
import { GET as adminGet } from "@/app/admin/kurulum/pdf/route";
import { GET as onayGet } from "@/app/onay/[jeton]/pdf/route";

const ONEK = "https://x.supabase.co/storage/v1/object/public/yayin/";
const YOL = "ornek-makine/0123456789ab-kilavuz.pdf";
const JETON = "a".repeat(43);

function sahteDb(pdfUrl: string, opt: { onayli?: boolean; imzaHatasi?: boolean } = {}) {
  const imzalar: string[] = [];
  const product = {
    id: "p1",
    name: "M",
    model: "X",
    companies: { name: "F" },
    manuals: [{ id: "m1", locale: "tr", revision: "Rev. 1", status: "published", published_at: "2026-01-01", pdf_url: pdfUrl }],
  };
  const sonuc = (data: unknown) => {
    const p = Promise.resolve({ data, error: null });
    const z: Record<string, unknown> = { order: () => z, range: () => p, then: p.then.bind(p) };
    return z;
  };
  return {
    imzalar,
    storage: {
      from: (kova: string) => ({
        getPublicUrl: (y: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${kova}/${y}` } }),
        createSignedUrl: async (yol: string) => {
          imzalar.push(`${kova}/${yol}`);
          return opt.imzaHatasi
            ? { data: null, error: { message: "yok" } }
            : { data: { signedUrl: `https://x.supabase.co/storage/v1/object/sign/${kova}/${yol}?token=t` }, error: null };
        },
      }),
    },
    from(t: string) {
      if (t === "products")
        return { select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: product, error: null }) }) }) }) };
      if (t === "approvals")
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: opt.onayli === false ? null : { approved_by: "T", approved_at: null },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      return { select: () => ({ eq: () => sonuc([]) }) };
    },
  };
}

beforeEach(() => {
  durum.istemci = null;
  durum.onay = null;
  vi.unstubAllEnvs();
});

describe("/api/export?format=pdf", () => {
  it("bizim depodaki PDF: özel kaynak kovasından imzalı adrese, önbelleksiz yönlendirme", async () => {
    const db = sahteDb(`${ONEK}${YOL}`);
    durum.istemci = db;
    const r = await exportGet(new Request("http://t/api/export?slug=x&locale=tr&format=pdf"));
    expect(r.status).toBe(302);
    expect(r.headers.get("Location")).toContain(`/object/sign/kaynak/${YOL}`);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(db.imzalar).toEqual([`kaynak/${YOL}`]);
  });

  it("onaysız kılavuzun PDF'i verilmez (imza bile istenmez)", async () => {
    const db = sahteDb(`${ONEK}${YOL}`, { onayli: false });
    durum.istemci = db;
    const r = await exportGet(new Request("http://t/api/export?slug=x&locale=tr&format=pdf"));
    expect(r.status).toBe(404);
    expect(db.imzalar).toEqual([]);
  });

  it("dosya kovada yoksa 404", async () => {
    durum.istemci = sahteDb(`${ONEK}${YOL}`, { imzaHatasi: true });
    const r = await exportGet(new Request("http://t/api/export?slug=x&locale=tr&format=pdf"));
    expect(r.status).toBe(404);
  });

  it("üreticinin kendi sitesindeki PDF'e doğrudan yönlendirir", async () => {
    const db = sahteDb("https://uretici.example/k.pdf");
    durum.istemci = db;
    const r = await exportGet(new Request("http://t/api/export?slug=x&locale=tr&format=pdf"));
    expect(r.status).toBe(302);
    expect(r.headers.get("Location")).toBe("https://uretici.example/k.pdf");
    expect(db.imzalar).toEqual([]);
  });

  it("indirilen HTML'de depo adresi yazılmaz; PDF bağlantısı kalıcı uç noktaya gider", async () => {
    vi.stubEnv("SITE_URL", "https://ornek.example/");
    durum.istemci = sahteDb(`${ONEK}${YOL}`);
    const html = await (await exportGet(new Request("http://t/api/export?slug=x&locale=tr&format=html"))).text();
    expect(html).not.toContain("/storage/v1/");
    expect(html).toContain("https://ornek.example/api/export?slug=x&amp;locale=tr&amp;format=pdf");
  });

  it("SITE_URL yokken yerel makineden (masaüstü paneli) indirilen HTML'e ölü yerel PDF adresi yazılmaz", async () => {
    vi.stubEnv("SITE_URL", "");
    durum.istemci = sahteDb(`${ONEK}${YOL}`);
    const html = await (await exportGet(new Request("http://127.0.0.1:4567/api/export?slug=x&locale=tr&format=html"))).text();
    expect(html).not.toContain("127.0.0.1");
    expect(html).not.toContain("format=pdf");
  });
});

describe("/admin/kurulum/pdf (panel önizlemesi)", () => {
  const istek = (adres: string) =>
    new Request(`http://t/admin/kurulum/pdf?adres=${encodeURIComponent(adres)}`, { headers: { authorization: `Basic ${btoa("admin:parola")}` } });
  beforeEach(() => {
    vi.stubEnv("ADMIN_KULLANICI", "admin");
    vi.stubEnv("ADMIN_PAROLA", "parola");
  });

  it("kendi adresimiz: imzalı adrese yönlendirir", async () => {
    durum.istemci = sahteDb("");
    const r = await adminGet(istek(`${ONEK}${YOL}`));
    expect(r.status).toBe(302);
    expect(r.headers.get("Location")).toContain(`/object/sign/kaynak/${YOL}`);
  });

  it("başka sunucu ya da yol gezme: 400 (açık yönlendirme yok)", async () => {
    durum.istemci = sahteDb("");
    for (const a of ["https://kotu.example/x.pdf", `${ONEK}../kaynak/${YOL}`, "javascript:alert(1)"]) {
      expect((await adminGet(istek(a))).status).toBe(400);
    }
  });

  it("anahtar yoksa 503", async () => {
    expect((await adminGet(istek(`${ONEK}${YOL}`))).status).toBe(503);
  });
});

describe("/onay/<jeton>/pdf (üretici onay bağlantısı)", () => {
  const cagir = (j = JETON) => onayGet(new Request(`http://t/onay/${j}/pdf`), { params: Promise.resolve({ jeton: j }) });
  const icerik = (durumu: string, pdf = `${ONEK}${YOL}`) => ({ tamam: true, veri: { durum: durumu, kilavuz: { pdf } } });

  it("açık bağlantı: imzalı adrese yönlendirir", async () => {
    durum.istemci = sahteDb("");
    durum.onay = icerik("open");
    const r = await cagir();
    expect(r.status).toBe(302);
    expect(r.headers.get("Location")).toContain(`/object/sign/kaynak/${YOL}`);
  });

  it("geçersiz jeton, olmayan, süresi dolmuş, geri alınmış ya da reddedilmiş bağlantı: 404", async () => {
    durum.istemci = sahteDb("");
    durum.onay = icerik("open");
    expect((await cagir("kisa")).status).toBe(404);
    durum.onay = { tamam: true, veri: "yok" };
    expect((await cagir()).status).toBe(404);
    for (const d of ["suresi_doldu", "revoked", "rejected"]) {
      durum.onay = icerik(d);
      expect((await cagir()).status).toBe(404);
    }
  });

  it("dış PDF yalnızca https ise yönlendirilir", async () => {
    durum.istemci = sahteDb("");
    durum.onay = icerik("open", "https://uretici.example/k.pdf");
    expect((await cagir()).headers.get("Location")).toBe("https://uretici.example/k.pdf");
    durum.onay = icerik("open", "http://uretici.example/k.pdf");
    expect((await cagir()).status).toBe(404);
  });

  // Bağlantı onay sayfasında yeni sekmede açılır: tarayıcı ham JSON görmemeli.
  const tarayici = (j = JETON) =>
    onayGet(new Request(`http://t/onay/${j}/pdf`, { headers: { accept: "text/html,application/xhtml+xml" } }), {
      params: Promise.resolve({ jeton: j }),
    });

  it("hata tarayıcıda Türkçe kısa sayfa (jetonsuz, dizinlenmez); fetch istemcisine JSON", async () => {
    durum.istemci = sahteDb("");
    durum.onay = { tamam: false, neden: "x" };
    const r = await tarayici();
    expect(r.status).toBe(503);
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(r.headers.get("retry-after")).toBe("30");
    const html = await r.text();
    expect(html).toContain("Kaynak PDF şu an açılamıyor");
    expect(html).toContain('name="robots" content="noindex"');
    expect(html).not.toContain(JETON);
    expect(html).not.toContain('"error"');
    expect(await (await cagir()).json()).toEqual({ error: "unavailable" });

    durum.onay = { tamam: true, veri: "yok" };
    const y = await tarayici();
    expect(y.status).toBe(404);
    expect(await y.text()).toContain("Kaynak PDF bulunamadı");
  });

  it("imzalı adres alınamazsa (zaman aşımı) tarayıcıya sayfa, 503", async () => {
    const zamanAsimi = sahteDb("");
    zamanAsimi.storage.from = () =>
      ({ getPublicUrl: (y: string) => ({ data: { publicUrl: `${ONEK}${y}` } }), createSignedUrl: () => new Promise(() => {}) }) as never;
    durum.istemci = zamanAsimi;
    durum.onay = icerik("open");
    vi.useFakeTimers();
    try {
      const s = tarayici();
      await vi.advanceTimersByTimeAsync(15_000);
      const r = await s;
      expect(r.status).toBe(503);
      expect(await r.text()).toContain("Kaynak PDF şu an açılamıyor");
    } finally {
      vi.useRealTimers();
    }
  });
});
