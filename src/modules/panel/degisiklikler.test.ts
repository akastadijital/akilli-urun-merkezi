import { afterEach, describe, expect, it, vi } from "vitest";
import { alanlar, degerMetni, degisiklikler, kisaFark } from "./degisiklikler";

describe("değer ve fark metni", () => {
  it("durum, boş, tarih, liste ve nesne okunur yazılır", () => {
    expect(degerMetni("superseded", "status")).toBe("önceki revizyon");
    expect(degerMetni("draft", "name")).toBe("draft");
    expect(degerMetni(null)).toBe("boş");
    expect(degerMetni(false)).toBe("hayır");
    expect(degerMetni("2026-12-24T09:30:00.123+00:00")).toBe("24 Ara 2026 12:30");
    expect(degerMetni(["en", "fr"])).toBe("en, fr");
    expect(degerMetni([{ kaynak: "a" }])).toBe("1 kayıt");
    expect(degerMetni({ en: "Pump", de: "Pumpe" })).toBe("en: Pump, de: Pumpe");
  });

  it("uzun metinde yalnızca değişen yer görünür; sona eklenen uyarı kaybolmaz", () => {
    const uzun = "Kapağı açın. ".repeat(60);
    const [once, sonra] = kisaFark(uzun, `${uzun}⚠ EK UYARI: Fişi çekin.`);
    expect(sonra).toContain("⚠ EK UYARI: Fişi çekin.");
    expect(sonra.length).toBeLessThan(80);
    expect(once.startsWith("…")).toBe(true);
    const [o2, s2] = kisaFark(`${uzun}20 bar ${uzun}`, `${uzun}25 bar ${uzun}`);
    expect(o2).toMatch(/^….*20 bar.*…$/);
    expect(s2).toMatch(/^….*25 bar.*…$/);
    expect(kisaFark("a", "b")).toEqual(["a", "b"]);
  });

  it("eklemede yalnızca yeni, silmede yalnızca eski değer; bilinmeyen alan kendi adıyla", () => {
    expect(alanlar("insert", { email: [null, "a@b.co"] })).toEqual([{ ad: "E-posta", once: null, sonra: "a@b.co" }]);
    expect(alanlar("delete", { email: ["a@b.co", null] })).toEqual([{ ad: "E-posta", once: "a@b.co", sonra: null }]);
    expect(alanlar("update", { yeni_sutun: [1, 2] })).toEqual([{ ad: "yeni_sutun", once: "1", sonra: "2" }]);
  });
});

describe("değişiklikler", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const kur = (cevap: (yol: string) => Response) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ornek.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "servis-test");
    const getir = vi.fn<typeof fetch>(async (g) => cevap(String(g instanceof Request ? g.url : g)));
    vi.stubGlobal("fetch", getir);
    return getir;
  };
  const satir = { id: 7, created_at: "2026-12-24T09:30:00Z", actor: "Ayşe", action: "update", entity: "parts", record: "Pompa", company_slug: "ornek", product_slug: "p-1", changes: { sku: [null, "P-100"] } };

  it("ad ve etiketlerle döner; firma süzgeci sorguya girer; kim başlığı gönderilir", async () => {
    vi.stubEnv("PANEL_KULLANICI_ADI", "Ayşe Öz");
    const getir = kur((yol) =>
      Response.json(yol.includes("/change_log") ? [satir, { ...satir, id: 6, entity: "products", record: "Dolum D-1", product_slug: "silinen" }] : yol.includes("/companies") ? [{ slug: "ornek", name: "Örnek A.Ş." }] : [{ slug: "p-1", name: "Dolum", model: "D-1" }]),
    );
    const r = await degisiklikler("ornek");
    expect(r).toMatchObject({
      durum: "tamam",
      veri: {
        firmaAdi: "Örnek A.Ş.",
        satirlar: [
          { kim: "Ayşe", ne: "Parça değişti", kayit: "Pompa", firma: { adres: "ornek", ad: "Örnek A.Ş." }, urun: "Dolum D-1", alanlar: [{ ad: "Parça no", once: "boş", sonra: "P-100" }] },
          { ne: "Ürün değişti", urun: null },
        ],
      },
    });
    const [adres, ayar] = getir.mock.calls.find(([g]) => String(g).includes("/change_log"))!;
    expect(String(adres)).toContain("company_slug=eq.ornek");
    const kim = new Headers(ayar?.headers).get("x-panel-kullanici")!;
    expect(Buffer.from(kim, "base64").toString("utf8")).toBe("Ayşe Öz");
  });

  it("migration uygulanmamışsa nedeni söyler; anahtar yoksa okunmaz", async () => {
    kur(() => Response.json({ code: "PGRST205", message: "yok" }, { status: 404 }));
    expect(await degisiklikler(null)).toEqual({ durum: "yok", neden: "Migration uygulanmamış: 20261228090000_core_degisiklik_kaydi" });
    vi.unstubAllEnvs();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(await degisiklikler(null)).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
  });
});
