import { describe, expect, it, vi } from "vitest";
import { anahtarDogrula } from "./dogrula";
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
    });
    expect(f).not.toHaveBeenCalled();
  });

  it("supabase isteği doğru adres ve başlıklarla gider; 401 hata", async () => {
    const f = sahte(401);
    const s = await anahtarDogrula(a, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: "Supabase servis anahtarı geçersiz." });
    const [u, init] = f.mock.calls[0];
    expect(u).toBe(`${URL_}/rest/v1/products?select=id&limit=1`);
    expect(init.headers.apikey).toBe("S");
    expect(init.headers.Authorization).toBe("Bearer S");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it.each([401, 404])("github %i hata", async (kod) => {
    const f = sahte(200, kod);
    const s = await anahtarDogrula(a, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({
      tamam: false,
      alan: "githubBelirteci",
      mesaj: "GitHub belirteci bu depoyu okuyamıyor (Contents: Read gerekir).",
    });
    const [u, init] = f.mock.calls[1];
    expect(u).toBe("https://api.github.com/repos/akastadijital/akilli-urun-merkezi/releases?per_page=1");
    expect(init.headers.Authorization).toBe("Bearer G");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("anthropic verilmişse denenir; 401 hata", async () => {
    const f = sahte(200, 200, 401);
    const s = await anahtarDogrula({ ...a, anthropic: "K" }, URL_, f as unknown as typeof fetch);
    expect(s).toMatchObject({ tamam: false, alan: "anthropic" });
    const [u, init] = f.mock.calls[2];
    expect(u).toBe("https://api.anthropic.com/v1/models");
    expect(init.headers["x-api-key"]).toBe("K");
    expect(init.headers["anthropic-version"]).toBe("2023-06-01");
  });

  it("anthropic verilmemişse çağrılmaz; hepsi 200 tamam", async () => {
    const f = sahte(200, 200);
    expect(await anahtarDogrula(a, URL_, f as unknown as typeof fetch)).toEqual({ tamam: true });
    expect(f).toHaveBeenCalledTimes(2);
    const g = sahte(200, 200, 200);
    expect(await anahtarDogrula({ ...a, anthropic: "K" }, URL_, g as unknown as typeof fetch)).toEqual({ tamam: true });
    expect(await anahtarDogrula({ ...a, anthropic: "" }, URL_, sahte(200, 200) as unknown as typeof fetch)).toEqual({ tamam: true });
  });

  it("ağ hatası bağlantı mesajı verir (ilk denenen alan)", async () => {
    const f = vi.fn().mockRejectedValue(new Error("ENOTFOUND"));
    const s = await anahtarDogrula(a, URL_, f as unknown as typeof fetch);
    expect(s).toEqual({ tamam: false, alan: "supabaseServis", mesaj: "Bağlantı kurulamadı: ENOTFOUND" });
  });
});
