import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { guncellemeKarari, indir, kurVeYenidenAc } from "./guncelleme";

describe("indir", () => {
  const kur = (indirme: () => Promise<string[]>) => Object.assign(new EventEmitter(), { downloadUpdate: vi.fn(indirme) }) as unknown as Parameters<typeof indir>[0] & EventEmitter;
  it("veri gelmezse iptal eder ve hata fırlatır; dinleyici bırakmaz", async () => {
    const u = kur(() => new Promise(() => undefined));
    const jeton = { cancel: vi.fn() };
    await expect(indir(u, jeton, 20)).rejects.toThrow("takıldı");
    expect(jeton.cancel).toHaveBeenCalledOnce();
    expect(u.listenerCount("download-progress")).toBe(0);
  });
  it("yavaş ama ilerleyen indirme kesilmez", async () => {
    const u: ReturnType<typeof kur> = kur(async () => {
      for (let i = 0; i < 6; i++) {
        await new Promise((x) => setTimeout(x, 40));
        u.emit("download-progress");
      }
      return ["x.exe"];
    });
    const jeton = { cancel: vi.fn() };
    await indir(u, jeton, 150);
    expect(jeton.cancel).not.toHaveBeenCalled();
  });
  it("indirme hatası aynen döner", async () => {
    await expect(indir(kur(async () => Promise.reject(new Error("404"))), { cancel: vi.fn() }, 1000)).rejects.toThrow("404");
  });
});

describe("kurVeYenidenAc", () => {
  it("kurulum sihirbazını göstermez ve uygulamayı yeniden açar", () => {
    const u = { quitAndInstall: vi.fn() };
    kurVeYenidenAc(u);
    expect(u.quitAndInstall).toHaveBeenCalledExactlyOnceWith(true, true);
  });
});

describe("guncellemeKarari", () => {
  it("daha yeni sürüm varsa guncelle", () => {
    expect(guncellemeKarari({ mevcut: "0.1.5", enYeni: "0.1.6", hata: false })).toBe("guncelle");
  });
  it("eşitse baslat", () => {
    expect(guncellemeKarari({ mevcut: "0.1.6", enYeni: "0.1.6", hata: false })).toBe("baslat");
  });
  it("denetim hatası ve sürüm yoksa uyariylaBaslat", () => {
    expect(guncellemeKarari({ mevcut: "0.1.6", enYeni: null, hata: true })).toBe("uyariylaBaslat");
  });
  it("mevcut daha yeniyse (yerel derleme) baslat", () => {
    expect(guncellemeKarari({ mevcut: "0.2.0", enYeni: "0.1.9", hata: false })).toBe("baslat");
  });
  it("karşılaştırma sayısal: 0.1.10 > 0.1.9", () => {
    expect(guncellemeKarari({ mevcut: "0.1.9", enYeni: "0.1.10", hata: false })).toBe("guncelle");
    expect(guncellemeKarari({ mevcut: "0.1.10", enYeni: "0.1.9", hata: false })).toBe("baslat");
  });
  it("v öneki ve büyük sürüm farkı", () => {
    expect(guncellemeKarari({ mevcut: "0.9.9", enYeni: "v1.0.0", hata: false })).toBe("guncelle");
  });
  it("hata yok ama sürüm bilinmiyorsa baslat", () => {
    expect(guncellemeKarari({ mevcut: "0.1.0", enYeni: null, hata: false })).toBe("baslat");
  });
});
