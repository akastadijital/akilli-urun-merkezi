import { describe, expect, it, vi } from "vitest";
import { acilisKarari, anahtarDogrula } from "./dogrula";
import type { Anahtarlar } from "./anahtarlar";

const URL_ = "https://x.supabase.co";
const a: Anahtarlar = { supabaseServis: "S", githubBelirteci: "G", kim: "A" };
const yanit = (status: number) => new Response("{}", { status });

function sahte(...durumlar: number[]) {
  const f = vi.fn();
  for (const d of durumlar) f.mockResolvedValueOnce(yanit(d));
  return f;
}

describe("anahtarDogrula", () => {
  it("supabase adresi boşsa ağ çağrısı yapmadan hata verir", async () => {
    const f = sahte();
    const s = await anahtarDogrula(a, "", f as unknown as typeof fetch);
    expect(s).toEqual({
      tamam: false,
      alan: "supabaseServis",
      mesaj: "Supabase adresi bu sürümün derlemesinde yok; yeni sürümü bekleyin.",
      tur: "ag",
    });
    expect(f).not.toHaveBeenCalled();
  });

  it("supabase isteği doğru adres ve başlıklarla gider; 401 hata", async () => {
    const f = sahte(401);
    const s = await anahtarDogrula(a, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: "Supabase servis anahtarı geçersiz.", tur: "gecersiz" });
    const [u, init] = f.mock.calls[0];
    expect(u).toBe(`${URL_}/rest/v1/products?select=id&limit=1`);
    expect(init.headers.apikey).toBe("S");
    expect(init.headers.Authorization).toBe("Bearer S");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it.each([
    [401, "GitHub belirteci geçersiz ya da süresi dolmuş."],
    [404, "GitHub belirteci bu depoyu okuyamıyor (Contents: Read gerekir)."],
  ])("github %i hata", async (kod, mesaj) => {
    const f = sahte(200, kod);
    const s = await anahtarDogrula(a, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "githubBelirteci", mesaj, tur: "gecersiz" });
    const [u, init] = f.mock.calls[1];
    expect(u).toBe("https://api.github.com/repos/akastadijital/akilli-urun-merkezi/releases?per_page=1");
    expect(init.headers.Authorization).toBe("Bearer G");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it.each([403, 404])("github PR okuma %i hata", async (kod) => {
    const f = sahte(200, 200, kod);
    const s = await anahtarDogrula(a, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({
      tamam: false,
      alan: "githubBelirteci",
      mesaj: "GitHub belirteci PR'ları okuyamıyor (Pull requests: Read gerekir).",
      tur: "gecersiz",
    });
    const [u, init] = f.mock.calls[2];
    expect(u).toBe("https://api.github.com/repos/akastadijital/akilli-urun-merkezi/pulls?per_page=1");
    expect(init.headers.Authorization).toBe("Bearer G");
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("anthropic verilmişse denenir; 401 hata", async () => {
    const f = sahte(200, 200, 200, 401);
    const s = await anahtarDogrula({ ...a, anthropic: "K" }, URL_, f as unknown as typeof fetch);
    expect(s).toMatchObject({ tamam: false, alan: "anthropic", tur: "gecersiz" });
    const [u, init] = f.mock.calls[3];
    expect(u).toBe("https://api.anthropic.com/v1/models");
    expect(init.headers["x-api-key"]).toBe("K");
    expect(init.headers["anthropic-version"]).toBe("2023-06-01");
  });

  it("anthropic verilmemişse çağrılmaz; hepsi 200 tamam", async () => {
    const f = sahte(200, 200, 200);
    expect(await anahtarDogrula(a, URL_, f as unknown as typeof fetch)).toEqual({ tamam: true });
    expect(f).toHaveBeenCalledTimes(3);
    const g = sahte(200, 200, 200, 200);
    expect(await anahtarDogrula({ ...a, anthropic: "K" }, URL_, g as unknown as typeof fetch)).toEqual({ tamam: true });
    expect(await anahtarDogrula({ ...a, anthropic: "" }, URL_, sahte(200, 200, 200) as unknown as typeof fetch)).toEqual({ tamam: true });
  });

  it("ağ hatası bağlantı mesajı verir (ilk denenen alan)", async () => {
    const f = vi.fn().mockRejectedValue(new Error("ENOTFOUND"));
    const s = await anahtarDogrula(a, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: "Bağlantı kurulamadı: ENOTFOUND", tur: "ag" });
  });

  it("her istek 10 sn zaman aşımı sinyaliyle gider", async () => {
    const f = sahte(200, 200, 200);
    await anahtarDogrula(a, URL_, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(3);
    for (const [, init] of f.mock.calls) expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("supabase 403 geçersiz anahtar sayılır", async () => {
    const s = await anahtarDogrula(a, URL_, sahte(403) as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: "Supabase servis anahtarı geçersiz.", tur: "gecersiz" });
  });

  it("supabase 404 geçersiz anahtar sayılmaz, sunucu hatası", async () => {
    const s = await anahtarDogrula(a, URL_, sahte(404) as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: "Sunucu yanıt vermedi (HTTP 404).", tur: "ag" });
  });

  it.each([500, 503])("supabase %i sunucu hatası mesajı", async (kod) => {
    const s = await anahtarDogrula(a, URL_, sahte(kod) as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: `Sunucu yanıt vermedi (HTTP ${kod}).`, tur: "ag" });
  });

  it("github 403 geçersiz; 502 sunucu hatası", async () => {
    expect(await anahtarDogrula(a, URL_, sahte(200, 403) as unknown as typeof fetch)).toMatchObject({
      alan: "githubBelirteci",
      mesaj: "GitHub belirteci bu depoyu okuyamıyor (Contents: Read gerekir).",
      tur: "gecersiz",
    });
    expect(await anahtarDogrula(a, URL_, sahte(200, 502) as unknown as typeof fetch)).toEqual({
      tamam: false,
      alan: "githubBelirteci",
      mesaj: "Sunucu yanıt vermedi (HTTP 502).",
      tur: "ag",
    });
  });

  it("anthropic 404 ve 429 sunucu hatası", async () => {
    for (const kod of [404, 429]) {
      const s = await anahtarDogrula({ ...a, anthropic: "K" }, URL_, sahte(200, 200, 200, kod) as unknown as typeof fetch);
      expect(s).toEqual({ tamam: false, alan: "anthropic", mesaj: `Sunucu yanıt vermedi (HTTP ${kod}).`, tur: "ag" });
    }
  });

  const ANON_MESAJ = "Bu yayınlanabilir (anon) anahtar; servis (secret) anahtarı gerekir.";
  const jwt = (yuk: object) =>
    `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url")}.${Buffer.from(JSON.stringify(yuk)).toString("base64url")}.imza`;

  it("sb_publishable_ anahtarı ağ çağrısı yapmadan reddedilir", async () => {
    const f = sahte();
    const s = await anahtarDogrula({ ...a, supabaseServis: "sb_publishable_abc" }, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: ANON_MESAJ, tur: "gecersiz" });
    expect(f).not.toHaveBeenCalled();
  });

  it("role anon olan JWT ağ çağrısı yapmadan reddedilir", async () => {
    const f = sahte();
    const s = await anahtarDogrula({ ...a, supabaseServis: jwt({ role: "anon" }) }, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: ANON_MESAJ, tur: "gecersiz" });
    expect(f).not.toHaveBeenCalled();
  });

  it("role service_role olan JWT ve sb_secret_ anahtarı denenir", async () => {
    const f = sahte(200, 200, 200);
    expect(
      await anahtarDogrula({ ...a, supabaseServis: jwt({ role: "service_role" }) }, URL_, f as unknown as typeof fetch),
    ).toEqual({ tamam: true });
    const g = sahte(200, 200, 200);
    expect(await anahtarDogrula({ ...a, supabaseServis: "sb_secret_abc" }, URL_, g as unknown as typeof fetch)).toEqual({
      tamam: true,
    });
  });
});

describe("acilisKarari", () => {
  it("tamam → baslat", () => {
    expect(acilisKarari({ tamam: true })).toBe("baslat");
  });
  it("geçersiz anahtar → kurulum (sunucu başlamaz)", () => {
    expect(acilisKarari({ tamam: false, alan: "githubBelirteci", mesaj: "x", tur: "gecersiz" })).toBe("kurulum");
  });
  it("ağ/sunucu sorunu → uyarıyla başlat (çevrimdışı açılış)", () => {
    expect(acilisKarari({ tamam: false, alan: "supabaseServis", mesaj: "Bağlantı kurulamadı: x", tur: "ag" })).toBe(
      "uyariylaBaslat",
    );
  });
});
