import { beforeEach, describe, expect, it, vi } from "vitest";

const servis = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => servis.istemci }));

import { dosyaDenetle, dosyaYukle, icerikDenetle, kaynakPdfOku, SINIRLAR } from "./dosya";
import { PDF_KUCULTME } from "./sinir";

const MB = 1024 * 1024;
const PDF = (n: number) => Uint8Array.from({ length: n }, (_, i) => "%PDF-".charCodeAt(i) || 0x20);
const PNG = (n: number) =>
  Uint8Array.from({ length: n }, (_, i) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a][i] ?? 0);
const metin = (m: string) => new TextEncoder().encode(m);

function sahteStorage(hata: { kova: string } | null = null) {
  const yuklenen: { kova: string; yol: string; secenek: unknown; boyut: number }[] = [];
  const silinen: { kova: string; yollar: string[] }[] = [];
  return {
    yuklenen,
    silinen,
    storage: {
      from: (kova: string) => ({
        remove: async (yollar: string[]) => {
          silinen.push({ kova, yollar });
          return { data: [], error: null };
        },
        upload: async (yol: string, govde: Blob | ArrayBuffer | Uint8Array, secenek: unknown) => {
          if (hata?.kova === kova) return { data: null, error: { message: "x" } };
          const boyut = govde instanceof Blob ? govde.size : (govde as Uint8Array).byteLength;
          yuklenen.push({ kova, yol, secenek, boyut });
          return { data: { path: yol }, error: null };
        },
        getPublicUrl: (yol: string) => ({
          data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${kova}/${yol}` },
        }),
      }),
    },
  };
}

beforeEach(() => {
  servis.istemci = null;
});

describe("dosyaDenetle", () => {
  it("sınırlar", () => {
    expect(SINIRLAR.pdf.bayt).toBe(50 * MB);
    expect(SINIRLAR.gorsel.bayt).toBe(5 * MB);
    expect(SINIRLAR.paket.bayt).toBe(20 * MB);
    expect(SINIRLAR.paket.tipler).toEqual(["application/json"]);
  });
  it("60 MB PDF, .docx, boş dosya reddedilir", () => {
    expect(dosyaDenetle({ ad: "a.pdf", tip: "application/pdf", boyut: 60 * MB }, "pdf")).toBe(
      `PDF en çok 50 MB olabilir. ${PDF_KUCULTME}`,
    );
    expect(
      dosyaDenetle(
        { ad: "a.docx", tip: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", boyut: 10 },
        "pdf",
      ),
    ).toBe("Yalnızca PDF yüklenebilir.");
    expect(dosyaDenetle({ ad: "a.pdf", tip: "application/pdf", boyut: 0 }, "pdf")).toBe("Dosya boş.");
  });
  it("görsel ve paket kuralları; geçerli dosya null", () => {
    expect(dosyaDenetle({ ad: "a.png", tip: "image/png", boyut: 6 * MB }, "gorsel")).toBe(
      "Görsel en çok 5 MB olabilir.",
    );
    expect(dosyaDenetle({ ad: "a.gif", tip: "image/gif", boyut: 10 }, "gorsel")).toBe(
      "Yalnızca PNG, JPG, WebP ya da SVG yüklenebilir.",
    );
    expect(dosyaDenetle({ ad: "p.txt", tip: "text/plain", boyut: 10 }, "paket")).toBe(
      "Yalnızca JSON paket yüklenebilir.",
    );
    // Windows bazen .json için boş tip bildirir: adı .json ise kabul.
    expect(dosyaDenetle({ ad: "paket.tr.JSON", tip: "", boyut: 10 }, "paket")).toBeNull();
    expect(dosyaDenetle({ ad: "paket.txt", tip: "", boyut: 10 }, "paket")).toBe("Yalnızca JSON paket yüklenebilir.");
    expect(dosyaDenetle({ ad: "k.pdf", tip: "", boyut: 10 }, "pdf")).toBe("Yalnızca PDF yüklenebilir.");
    expect(dosyaDenetle({ ad: "p.json", tip: "application/json", boyut: 30 * MB }, "paket")).toBe(
      "Paket en çok 20 MB olabilir.",
    );
    expect(dosyaDenetle({ ad: "a.pdf", tip: "application/pdf", boyut: 5 * MB }, "pdf")).toBeNull();
    expect(dosyaDenetle({ ad: "a.svg", tip: "image/svg+xml", boyut: 100 }, "gorsel")).toBeNull();
  });
});

describe("dosyaYukle", () => {
  it("anahtar yoksa neden söyler", async () => {
    const f = new File([PDF(10)], "a.pdf", { type: "application/pdf" });
    expect(await dosyaYukle(f, "pdf", "ornek-makine")).toEqual({ tamam: false, neden: "Sunucu anahtarı yok" });
  });
  it("denetimden geçmeyen dosya yüklenmez", async () => {
    const s = sahteStorage();
    servis.istemci = s;
    const f = new File([], "a.pdf", { type: "application/pdf" });
    expect(await dosyaYukle(f, "pdf", "ornek-makine")).toEqual({ tamam: false, neden: "Dosya boş." });
    expect(s.yuklenen).toHaveLength(0);
  });
  it("iki kovaya aynı yola yazar; yol firma/12hex-güvenliad; yayin adresi döner", async () => {
    const s = sahteStorage();
    servis.istemci = s;
    const f = new File([PDF(1234)], "Kullanım Kılavuzu ÇŞ.PDF", { type: "application/pdf" });
    const r = await dosyaYukle(f, "pdf", "ornek-makine");
    expect(r.tamam).toBe(true);
    expect(s.yuklenen.map((y) => y.kova).sort()).toEqual(["kaynak", "yayin"]);
    const yol = s.yuklenen[0].yol;
    expect(yol).toMatch(/^ornek-makine\/[0-9a-f]{12}-kullanim-kilavuzu-cs\.pdf$/);
    expect(s.yuklenen[1].yol).toBe(yol);
    for (const y of s.yuklenen) {
      expect(y.boyut).toBe(1234);
      expect(y.secenek).toEqual({ contentType: "application/pdf", upsert: false });
    }
    if (r.tamam) expect(r.adres).toBe(`https://x.supabase.co/storage/v1/object/public/yayin/${yol}`);
  });
  it("acik: false yalnızca özel kaynak kovasına yazar; adres yine yayin biçiminde (kimlik), açık kopya yok", async () => {
    const s = sahteStorage();
    servis.istemci = s;
    const f = new File([PDF(500)], "kilavuz.pdf", { type: "application/pdf" });
    const r = await dosyaYukle(f, "pdf", "ornek-makine", { acik: false });
    expect(r.tamam).toBe(true);
    expect(s.yuklenen.map((y) => y.kova)).toEqual(["kaynak"]);
    const yol = s.yuklenen[0].yol;
    if (r.tamam) expect(r.adres).toBe(`https://x.supabase.co/storage/v1/object/public/yayin/${yol}`);
    // Aynı adres 4. adımda kaynak kovasından okunabilmeli.
    servis.istemci = {
      storage: {
        from: (kova: string) => ({
          getPublicUrl: (y: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${kova}/${y}` } }),
          download: async (y: string) =>
            kova === "kaynak" && y === yol ? { data: new Blob([PDF(500)]), error: null } : { data: null, error: { message: "yok" } },
        }),
      },
    };
    const o = r.tamam ? await kaynakPdfOku(r.adres, "ornek-makine") : null;
    expect(o?.tamam).toBe(true);
  });

  it("yükleme hatasında neden söyler", async () => {
    servis.istemci = sahteStorage({ kova: "yayin" });
    const f = new File([PNG(10)], "a.png", { type: "image/png" });
    expect(await dosyaYukle(f, "gorsel", "ornek-makine")).toEqual({ tamam: false, neden: "Dosya yüklenemedi" });
  });
  it("yayin yüklemesi düşerse kaynaktaki kopya silinir (yetim dosya kalmaz)", async () => {
    const s = sahteStorage({ kova: "yayin" });
    servis.istemci = s;
    const f = new File([PNG(10)], "a.png", { type: "image/png" });
    await dosyaYukle(f, "gorsel", "ornek-makine");
    expect(s.yuklenen.map((y) => y.kova)).toEqual(["kaynak"]);
    expect(s.silinen).toEqual([{ kova: "kaynak", yollar: [s.yuklenen[0].yol] }]);
  });
  it("kaynak yüklemesi düşerse silme denenmez", async () => {
    const s = sahteStorage({ kova: "kaynak" });
    servis.istemci = s;
    const f = new File([PNG(10)], "a.png", { type: "image/png" });
    await dosyaYukle(f, "gorsel", "ornek-makine");
    expect(s.silinen).toEqual([]);
  });
});

describe("icerikDenetle (magic bytes)", () => {
  it("doğru imzaları kabul eder", () => {
    expect(icerikDenetle(PDF(20), "application/pdf")).toBeNull();
    expect(icerikDenetle(PNG(20), "image/png")).toBeNull();
    expect(icerikDenetle(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0]), "image/jpeg")).toBeNull();
    expect(
      icerikDenetle(
        Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]),
        "image/webp",
      ),
    ).toBeNull();
    expect(
      icerikDenetle(metin('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>'), "image/svg+xml"),
    ).toBeNull();
    expect(icerikDenetle(metin("\uFEFF  <svg viewBox='0 0 1 1'/>"), "image/svg+xml")).toBeNull();
  });
  it("türü yalan söyleyen dosyayı reddeder", () => {
    const hata = "Dosya içeriği türüyle uyuşmuyor.";
    expect(icerikDenetle(metin("MZ çalıştırılabilir"), "application/pdf")).toBe(hata);
    expect(icerikDenetle(PDF(20), "image/png")).toBe(hata);
    expect(icerikDenetle(metin("<html><script>x</script></html>"), "image/svg+xml")).toBe(hata);
    expect(icerikDenetle(new Uint8Array(0), "image/jpeg")).toBe(hata);
    expect(icerikDenetle(PDF(20), "text/html")).toBe(hata);
  });
  it("betikli SVG'yi reddeder", () => {
    for (const m of [
      "<svg><script>alert(1)</script></svg>",
      '<svg onload="x()"></svg>',
      '<svg><a href="javascript:x()"/></svg>',
      "<svg><foreignObject/></svg>",
    ]) {
      expect(icerikDenetle(metin(m), "image/svg+xml")).toMatch(/betik/);
    }
  });
  it("dosyaYukle içeriği uyuşmayan dosyayı yüklemez", async () => {
    const s = sahteStorage();
    servis.istemci = s;
    const f = new File([metin("MZ not a pdf")], "kotu.pdf", { type: "application/pdf" });
    expect(await dosyaYukle(f, "pdf", "ornek-makine")).toEqual({
      tamam: false,
      neden: "Dosya içeriği türüyle uyuşmuyor.",
    });
    expect(s.yuklenen).toHaveLength(0);
  });
});

describe("kaynakPdfOku", () => {
  const TEMEL = "https://x.supabase.co/storage/v1/object/public/yayin/";
  const YOL = "ornek/0123456789ab-kilavuz.pdf";
  function indirenIstemci(baytlar: Uint8Array | null) {
    const indirilen: { kova: string; yol: string }[] = [];
    return {
      indirilen,
      storage: {
        from: (kova: string) => ({
          getPublicUrl: (yol: string) => ({
            data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${kova}/${yol}` },
          }),
          download: async (yol: string) => {
            indirilen.push({ kova, yol });
            return baytlar
              ? { data: new Blob([new Uint8Array(baytlar)]), error: null }
              : { data: null, error: { message: "yok" } };
          },
        }),
      },
    };
  }

  it("kendi yayin adresinden kaynak kovasındaki PDF'i okur", async () => {
    const s = indirenIstemci(new Uint8Array([1, 2, 3]));
    servis.istemci = s;
    const r = await kaynakPdfOku(TEMEL + YOL, "ornek");
    expect(r).toEqual({ tamam: true, bayt: new Uint8Array([1, 2, 3]) });
    expect(s.indirilen).toEqual([{ kova: "kaynak", yol: YOL }]);
  });
  it("başka sunucunun adresini ve beklenmeyen yolları okumaz (SSRF/yol gezme yok)", async () => {
    const s = indirenIstemci(new Uint8Array([1]));
    servis.istemci = s;
    expect((await kaynakPdfOku("https://evil.test/a.pdf", "ornek")).tamam).toBe(false);
    // Başka firmanın klasöründeki geçerli biçimli yol da okunmaz.
    expect((await kaynakPdfOku(TEMEL + YOL, "baska-firma")).tamam).toBe(false);
    expect((await kaynakPdfOku(TEMEL + "../gizli/x.pdf", "ornek")).tamam).toBe(false);
    expect((await kaynakPdfOku(TEMEL + "ornek/%2e%2e/0123456789ab-x.pdf", "ornek")).tamam).toBe(false);
    expect((await kaynakPdfOku(TEMEL + "ornek/x.pdf", "ornek")).tamam).toBe(false);
    expect(s.indirilen).toEqual([]);
  });
  it("kova okuma hatasında anlaşılır neden verir; anahtar yoksa reddeder", async () => {
    servis.istemci = indirenIstemci(null);
    expect(await kaynakPdfOku(TEMEL + YOL, "ornek")).toEqual({
      tamam: false,
      neden: "PDF kaynak kovasından okunamadı.",
    });
    servis.istemci = null;
    expect((await kaynakPdfOku(TEMEL + YOL, "ornek")).tamam).toBe(false);
  });
});
