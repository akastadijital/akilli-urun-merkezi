import { describe, expect, it, vi } from "vitest";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import {
  IMZA_SURESI,
  imzaliPdfAdresi,
  imzaliYonlendir,
  kendiPdfYolu,
  PdfGeciciHata,
  yayinOneki,
  yonlendir,
} from "./pdf-depo";

const ONEK = "https://x.supabase.co/storage/v1/object/public/yayin/";
const YOL = "ornek-makine/0123456789ab-kilavuz.pdf";

function sahte(hata = false) {
  const istenen: { kova: string; yol: string; sure: number }[] = [];
  return {
    istenen,
    storage: {
      from: (kova: string) => ({
        getPublicUrl: (y: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${kova}/${y}` } }),
        createSignedUrl: async (yol: string, sure: number) => {
          istenen.push({ kova, yol, sure });
          return hata
            ? { data: null, error: { message: "yok" } }
            : { data: { signedUrl: `https://x.supabase.co/storage/v1/object/sign/${kova}/${yol}?token=t` }, error: null };
        },
      }),
    },
  };
}

describe("kendiPdfYolu", () => {
  it("kendi kovamızın adresinden yolu çıkarır (kodlanmış adres de)", () => {
    expect(kendiPdfYolu(`${ONEK}${YOL}`, ONEK)).toBe(YOL);
    expect(kendiPdfYolu(`${ONEK}ornek-makine%2F0123456789ab-kilavuz.pdf`, ONEK)).toBe(YOL);
  });

  it("başka sunucu, yol gezme, biçim dışı yol, boş değer: null", () => {
    for (const a of [
      "https://uretici.example/kilavuz.pdf",
      `${ONEK}../kaynak/${YOL}`,
      `${ONEK}ornek-makine/kilavuz.pdf`,
      `${ONEK}ornek-makine/0123456789ab-kilavuz.pdf/../x`,
      `${ONEK}%E0%A4%A`,
      "#",
      "",
      null,
      undefined,
    ]) {
      expect(kendiPdfYolu(a, ONEK)).toBeNull();
    }
    expect(kendiPdfYolu(`${ONEK}${YOL}`, "")).toBeNull();
  });
});

describe("imzaliPdfAdresi", () => {
  it("özel kaynak kovasından kısa ömürlü imzalı adres ister", async () => {
    const s = sahte();
    const a = await imzaliPdfAdresi(s as never, YOL);
    expect(a).toContain("/object/sign/kaynak/");
    expect(s.istenen).toEqual([{ kova: "kaynak", yol: YOL, sure: IMZA_SURESI }]);
    expect(IMZA_SURESI).toBeLessThanOrEqual(600);
  });

  it("hata ya da biçim dışı yol: null, istek atılmaz", async () => {
    expect(await imzaliPdfAdresi(sahte(true) as never, YOL)).toBeNull();
    const s = sahte();
    expect(await imzaliPdfAdresi(s as never, "../gizli.pdf")).toBeNull();
    expect(s.istenen).toEqual([]);
  });
});

describe("imzaliPdfAdresi zaman aşımı", () => {
  const asili = () => ({ storage: { from: () => ({ createSignedUrl: () => new Promise(() => {}) }) } });

  it("depo cevap vermezse süre sonunda PdfGeciciHata (sonsuza beklemez)", async () => {
    await expect(imzaliPdfAdresi(asili() as never, YOL, 20)).rejects.toBeInstanceOf(PdfGeciciHata);
  });

  it("imzaliYonlendir: zaman aşımı 503 + Retry-After, önbelleksiz; dosya yoksa verilen cevap", async () => {
    vi.useFakeTimers();
    try {
      const bekleyen = imzaliYonlendir(asili() as never, YOL, () => new Response(null, { status: 404 }));
      await vi.advanceTimersByTimeAsync(ACIK_OKUMA_ZAMAN_ASIMI_MS);
      const r = await bekleyen;
      expect(r.status).toBe(503);
      expect(r.headers.get("Retry-After")).toBe("30");
      expect(r.headers.get("Cache-Control")).toBe("no-store");
    } finally {
      vi.useRealTimers();
    }
    expect((await imzaliYonlendir(sahte(true) as never, YOL, () => new Response(null, { status: 404 }))).status).toBe(404);
    expect((await imzaliYonlendir(sahte() as never, YOL, () => new Response(null, { status: 404 }))).status).toBe(302);
  });
});

describe("yayinOneki ve yonlendir", () => {
  it("önek yayin kovasının kökü; yönlendirme önbelleğe alınmaz", () => {
    expect(yayinOneki(sahte() as never)).toBe(ONEK);
    const r = yonlendir("https://x/y");
    expect(r.status).toBe(302);
    expect(r.headers.get("Location")).toBe("https://x/y");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(r.headers.get("Referrer-Policy")).toBe("no-referrer");
  });
});
