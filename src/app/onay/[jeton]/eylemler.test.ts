import { beforeEach, describe, expect, it, vi } from "vitest";

const durum = vi.hoisted(() => ({ ip: "1.1.1.1" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": durum.ip }) }));
vi.mock("next/navigation", () => ({
  redirect: (yol: string) => {
    throw new Error(`redirect:${yol}`);
  },
}));
const depo = vi.hoisted(() => ({ kararVer: vi.fn() }));
vi.mock("@/modules/onay/deposu", () => ({ kararVer: depo.kararVer }));

import { jetonOzeti, jetonUret } from "@/modules/onay/jeton";
import { kararGonder } from "./eylemler";

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const TAMAM = { ad: "Mehmet Demir", unvan: "Teknik Müdür", karar: "onay", okudum: "on" };

beforeEach(() => {
  depo.kararVer.mockReset();
  depo.kararVer.mockResolvedValue({ tamam: true, veri: { durum: "onaylandi" } });
  durum.ip = `10.0.0.${Math.floor(Math.random() * 250)}.${Math.random()}`;
});

describe("onay bağlantısı kararı", () => {
  it("geçersiz jetonu veritabanına gitmeden reddeder", async () => {
    expect(await kararGonder({}, form({ jeton: "kisa", ...TAMAM }))).toEqual({ hata: "Bağlantı geçersiz." });
    expect(depo.kararVer).not.toHaveBeenCalled();
  });

  it.each([
    [{ ad: "A" }, "ad"],
    [{ unvan: " " }, "unvan"],
    [{ okudum: "" }, "okudum"],
    [{ karar: "red", not: "kısa" }, "not"],
    [{ karar: "x" }, undefined],
  ])("eksik/yanlış alan %j reddedilir", async (degisim, alan) => {
    const { jeton } = jetonUret();
    const s = await kararGonder({}, form({ jeton, ...TAMAM, ...degisim }));
    expect(s.hata).toBeTruthy();
    expect(s.alan).toBe(alan);
    expect(depo.kararVer).not.toHaveBeenCalled();
  });

  it("onay: özet gönderilir (ham jeton değil), onay metni TEST önekli, başarıda sayfaya yönlenir", async () => {
    const { jeton } = jetonUret();
    await expect(kararGonder({}, form({ jeton, ...TAMAM, not: "Okudum" }))).rejects.toThrow(`redirect:/onay/${jeton}`);
    const g = depo.kararVer.mock.calls[0][0];
    expect(g).toMatchObject({ ozet: jetonOzeti(jeton), karar: "onay", ad: "Mehmet Demir", unvan: "Teknik Müdür", not: "Okudum" });
    expect(JSON.stringify(g)).not.toContain(jeton);
    expect(g.onayMetni).toBe("TEST — üretici onayı değildir: Mehmet Demir, Teknik Müdür (onay bağlantısıyla)");
  });

  it("red: not zorunlu, okudum işareti gerekmez", async () => {
    const { jeton } = jetonUret();
    await expect(
      kararGonder({}, form({ jeton, ad: "Ayşe Yılmaz", unvan: "Kalite", karar: "red", not: "Sayfa 12 yanlış" })),
    ).rejects.toThrow("redirect:");
    expect(depo.kararVer.mock.calls[0][0]).toMatchObject({ karar: "red", not: "Sayfa 12 yanlış" });
  });

  it("veritabanı hatasını (süre doldu, içerik değişti…) olduğu gibi gösterir", async () => {
    depo.kararVer.mockResolvedValue({ tamam: false, neden: "Bağlantının süresi dolmuş; yeni bağlantı isteyin." });
    const { jeton } = jetonUret();
    expect(await kararGonder({}, form({ jeton, ...TAMAM }))).toEqual({ hata: "Bağlantının süresi dolmuş; yeni bağlantı isteyin." });
  });

  it("aynı istemciden 10 dakikada 12 denemeden sonra durdurur", async () => {
    const { jeton } = jetonUret();
    durum.ip = "9.9.9.9";
    for (let i = 0; i < 12; i++) await kararGonder({}, form({ jeton, ad: "A" }));
    const s = await kararGonder({}, form({ jeton, ...TAMAM }));
    expect(s.hata).toMatch(/Çok fazla deneme/);
    expect(depo.kararVer).not.toHaveBeenCalled();
  });
});
