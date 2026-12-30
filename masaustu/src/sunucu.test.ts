import { createServer } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bosPortBul, gizle, sunucuOrtami, sunucuyuBekle, type SunucuAyari } from "./sunucu";
import type { Anahtarlar } from "./anahtarlar";

const ayar: SunucuAyari = {
  port: 4123,
  surum: "0.1.0",
  ortam: "test",
  guncelleme: "guncel",
  yetki: { kullanici: "k", parola: "p" },
  kullaniciAdi: "Ayşe",
};
const anahtar: Anahtarlar = { supabaseServis: "sb", githubBelirteci: "gh" };

describe("sunucuOrtami", () => {
  it("tam anahtar kümesini üretir, anthropic yoksa ANTHROPIC_API_KEY yok", () => {
    const o = sunucuOrtami(anahtar, ayar);
    expect(Object.keys(o).sort()).toEqual(
      [
        "PORT", "HOSTNAME", "NODE_ENV", "SUPABASE_SERVICE_ROLE_KEY", "GITHUB_TOKEN", "GITHUB_DEPO",
        "ADMIN_KULLANICI", "ADMIN_PAROLA", "UYGULAMA_ORTAMI", "UYGULAMA_SURUMU", "GUNCELLEME_DURUMU",
        "PANEL_KULLANICI_ADI",
      ].sort(),
    );
    expect(o).toMatchObject({
      PORT: "4123",
      HOSTNAME: "127.0.0.1",
      NODE_ENV: "production",
      SUPABASE_SERVICE_ROLE_KEY: "sb",
      GITHUB_TOKEN: "gh",
      GITHUB_DEPO: "akastadijital/akilli-urun-merkezi",
      ADMIN_KULLANICI: "k",
      ADMIN_PAROLA: "p",
      UYGULAMA_ORTAMI: "test",
      UYGULAMA_SURUMU: "0.1.0",
      GUNCELLEME_DURUMU: "guncel",
      PANEL_KULLANICI_ADI: "Ayşe",
    });
  });
  it("anthropic varsa ANTHROPIC_API_KEY eklenir", () => {
    expect(sunucuOrtami({ ...anahtar, anthropic: "an" }, ayar).ANTHROPIC_API_KEY).toBe("an");
  });
});

describe("bosPortBul", () => {
  it("geçerli bir port döner", async () => {
    const p = await bosPortBul();
    expect(p).toBeGreaterThan(0);
  });
  it("önceki port boşsa onu, doluysa başkasını verir", async () => {
    const p = await bosPortBul();
    expect(await bosPortBul(p)).toBe(p);
    const dolu = createServer();
    await new Promise<void>((r) => dolu.listen(p, "127.0.0.1", r));
    const baska = await bosPortBul(p);
    dolu.close();
    expect(baska).toBeGreaterThan(0);
    expect(baska).not.toBe(p);
  });
});

describe("sunucuyuBekle", () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it("3. çağrıda 200 gelince çözülür", async () => {
    const getir = vi
      .fn()
      .mockRejectedValueOnce(new Error("ECONNREFUSED"))
      .mockResolvedValueOnce({ ok: false, status: 401 })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    await sunucuyuBekle("http://127.0.0.1:1", "Basic x", 5000, getir as unknown as typeof fetch);
    expect(getir).toHaveBeenCalledTimes(3);
    expect(getir.mock.calls[0][0]).toBe("http://127.0.0.1:1/admin");
    expect(getir.mock.calls[0][1].headers.Authorization).toBe("Basic x");
  });
  it("her istek 2 sn zaman aşımı sinyaliyle gider", async () => {
    const getir = vi.fn().mockResolvedValueOnce({ ok: true, status: 200 });
    await sunucuyuBekle("http://127.0.0.1:1", "Basic x", 5000, getir as unknown as typeof fetch);
    expect(getir.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
  it("yalnızca 200 kabul edilir; 204 gibi diğer 2xx beklemeye devam eder", async () => {
    const getir = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 204 })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    await sunucuyuBekle("http://127.0.0.1:1", "Basic x", 5000, getir as unknown as typeof fetch);
    expect(getir).toHaveBeenCalledTimes(2);
  });
  it("hep hata olursa zaman aşımı mesajı verir", async () => {
    vi.useFakeTimers();
    const getir = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    const s = sunucuyuBekle("http://x", "Basic x", 30000, getir as unknown as typeof fetch);
    const kontrol = expect(s).rejects.toThrow("Sunucu 30 sn içinde açılmadı");
    await vi.advanceTimersByTimeAsync(31000);
    await kontrol;
  });
});

describe("gizle", () => {
  it("her gizli değeri her geçişte *** yapar", () => {
    const sonuc = gizle(
      ["anahtar=sb_secret_abc ve yine sb_secret_abc", "token ghp_123456 parola p4rola!", "temiz satır"],
      ["sb_secret_abc", "ghp_123456", "p4rola!"],
    );
    expect(sonuc).toEqual(["anahtar=*** ve yine ***", "token *** parola ***", "temiz satır"]);
  });

  it("boş ya da çok kısa değerleri yok sayar, uzun olanı önce gizler", () => {
    expect(gizle(["abcdef abc"], ["", "abc", "abcdef"])).toEqual(["*** abc"]);
    expect(gizle(["x-ab12-y"], ["ab12", "ab12-y"])).toEqual(["x-***"]);
  });
});
