import { afterEach, describe, expect, it, vi } from "vitest";
import { _uyariSifirla, dagitikAnahtar, dagitikIzin, istemciIp } from "./hiz-siniri";

function sahte(cevap: { data?: unknown; error?: { code?: string; message: string } | null; firlat?: boolean }) {
  const cagrilar: { ad: string; args: Record<string, unknown> }[] = [];
  return {
    cagrilar,
    rpc: async (ad: string, args: Record<string, unknown>) => {
      cagrilar.push({ ad, args });
      if (cevap.firlat) throw new Error("ağ yok");
      return { data: cevap.data ?? null, error: cevap.error ?? null };
    },
  };
}

afterEach(() => {
  _uyariSifirla();
  vi.restoreAllMocks();
});

describe("dagitikAnahtar", () => {
  it("değer açık yazılmaz; aynı girdi aynı anahtar, farklı tür ya da gizli farklı anahtar", () => {
    const a = dagitikAnahtar("sohbet:ip", "203.0.113.5", "g1");
    expect(a).toMatch(/^sohbet:ip:[A-Za-z0-9_-]{32}$/);
    expect(a).not.toContain("203.0.113.5");
    expect(dagitikAnahtar("sohbet:ip", "203.0.113.5", "g1")).toBe(a);
    expect(dagitikAnahtar("sohbet:oturum", "203.0.113.5", "g1")).not.toBe(a);
    expect(dagitikAnahtar("sohbet:ip", "203.0.113.5", "g2")).not.toBe(a);
  });

  it("çok uzun değer de veritabanı sınırını (120) aşmaz", () => {
    expect(dagitikAnahtar("x".repeat(200), "y".repeat(5000), "g").length).toBeLessThanOrEqual(120);
  });
});

describe("dagitikIzin", () => {
  const kurallar = [
    { tur: "sohbet:ip", deger: "1.2.3.4", sinir: 60 },
    { tur: "sohbet:tum", deger: "tum", sinir: 600 },
  ];

  it("tek çağrıyla bütün anahtarları sayar; veritabanı false derse reddeder", async () => {
    const sb = sahte({ data: false });
    expect(await dagitikIzin(sb as never, kurallar, 600)).toBe(false);
    expect(sb.cagrilar).toHaveLength(1);
    expect(sb.cagrilar[0].ad).toBe("hiz_siniri_say");
    expect(sb.cagrilar[0].args.sinirlar).toEqual([60, 600]);
    expect(sb.cagrilar[0].args.pencere_sn).toBe(600);
    expect(JSON.stringify(sb.cagrilar[0].args)).not.toContain("1.2.3.4");
    expect(await dagitikIzin(sahte({ data: true }) as never, kurallar, 600)).toBe(true);
  });

  it("istemci yok ya da kural yok: izin, çağrı yok", async () => {
    expect(await dagitikIzin(null, kurallar, 600)).toBe(true);
    const sb = sahte({ data: false });
    expect(await dagitikIzin(sb as never, [], 600)).toBe(true);
    expect(sb.cagrilar).toHaveLength(0);
  });

  it("migration yok, hata ya da ağ kopuk: izin verir (bellek sınırı sürer), yalnızca bir kez uyarır", async () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await dagitikIzin(sahte({ error: { code: "PGRST202", message: "yok" } }) as never, kurallar, 600)).toBe(true);
    expect(await dagitikIzin(sahte({ error: { message: "zaman aşımı" } }) as never, kurallar, 600)).toBe(true);
    expect(await dagitikIzin(sahte({ firlat: true }) as never, kurallar, 600)).toBe(true);
    expect(uyari).toHaveBeenCalledTimes(1);
    expect(String(uyari.mock.calls[0][1])).toContain("migration uygulanmamış");
  });
});

describe("istemciIp", () => {
  it("platform başlığı x-forwarded-for'dan önce gelir; hiçbiri yoksa 'bilinmiyor'", () => {
    expect(istemciIp(new Headers({ "x-forwarded-for": "1.1.1.1", "cf-connecting-ip": " 2.2.2.2 " }))).toBe("2.2.2.2");
    expect(istemciIp(new Headers({ "x-forwarded-for": "1.1.1.1, 9.9.9.9", "x-vercel-forwarded-for": "3.3.3.3, 4.4.4.4" }))).toBe("3.3.3.3");
    expect(istemciIp(new Headers({ "x-forwarded-for": "1.1.1.1, 9.9.9.9" }))).toBe("1.1.1.1");
    expect(istemciIp(new Headers())).toBe("bilinmiyor");
  });

  it("IPv6 /64 önekiyle sayılır; IPv4 eşlemeli IPv6, IPv4 sayılır", () => {
    const ip = (d: string) => istemciIp(new Headers({ "x-forwarded-for": d }));
    expect(ip("2001:db8:1:2::1")).toBe(ip("2001:0DB8:1:2:ffff:1:2:3"));
    expect(ip("2001:db8:1:2::1")).not.toBe(ip("2001:db8:1:3::1"));
    expect(ip("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ip("[2001:db8:1:2::9]:4431")).toBe("2001:db8:1:2::/64");
    expect(ip("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    for (const d of ["::ffff:1.2.3.4", "::FFFF:1.2.3.4", "::ffff:102:304", "0:0:0:0:0:ffff:1.2.3.4", "1.2.3.4:5678"]) expect(ip(d), d).toBe("1.2.3.4");
    // ::ffff:0:0/96 dışındaki adres IPv4 sanılmaz.
    expect(ip("::1:2.3.4.5")).toBe("0:0:0:0::/64");
  });
  it("bozuk değer olduğu gibi (kısaltılmış) anahtar olur, hata vermez", () => {
    const ip = (d: string) => istemciIp(new Headers({ "x-forwarded-for": d }));
    for (const d of ["::1::2", "1:2:3", "gggg::1", "1:2:3:4:5:6:7:8:9"]) expect(ip(d), d).toBe(d);
    expect(ip("x".repeat(500)).length).toBeLessThanOrEqual(64);
  });
});
