// Sahip: A (B'nin modülü, kulvar sınırı yok). Ölçüm kaydı recordEvent'in değişmezleri: yalnızca YAYINDAKİ ürüne yazar
// (servis rolü RLS'i aştığı için süzgeç kodda), yazılan satır yalnızca ürün/oturum/olay/dil/ülke taşır (IP, kişisel veri
// yok), veritabanı hatası sessizce yutulmaz, servis anahtarı yoksa hiçbir şey yazılmaz.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrackEvent } from "../../lib/contracts";

type Sonuc = { data: unknown; error: { message: string } | null };

const durum: { servis: Sahte | null } = { servis: null };

vi.mock("../../lib/supabase", () => ({
  getServiceSupabase: () => durum.servis,
}));

/** Zincirlenebilir sahte istemci: sorgu süzgeçleri ve eklenen satırlar kaydedilir. */
class Sahte {
  esit: [string, unknown][] = [];
  eklenen: { tablo: string; satir: Record<string, unknown> }[] = [];
  constructor(
    private urun: Sonuc,
    private ekleme: Sonuc = { data: null, error: null },
    private kilavuz: Sonuc = { data: null, error: null },
  ) {}
  from(tablo: string) {
    const zincir = {
      select: () => zincir,
      eq: (k: string, v: unknown) => (this.esit.push([k, v]), zincir),
      in: (k: string, v: unknown) => (this.esit.push([k, v]), zincir),
      maybeSingle: async () => (tablo === "manuals" ? this.kilavuz : this.urun),
      insert: async (satir: Record<string, unknown>) => (this.eklenen.push({ tablo, satir }), this.ekleme),
    };
    return zincir;
  }
}

const { recordEvent } = await import("./server");

const olay: TrackEvent = { event: "open", productSlug: "x-1", locale: "tr", sessionId: "oturum-1" };

beforeEach(() => {
  durum.servis = null;
});

describe("recordEvent", () => {
  it("servis anahtarı yoksa yazmaz", async () => {
    expect(await recordEvent(olay, "TR")).toBe("skipped");
  });

  it("ürünü yalnızca yayındakiler arasında arar; bulamazsa yazmaz", async () => {
    durum.servis = new Sahte({ data: null, error: null });
    expect(await recordEvent(olay, "TR")).toBe("unknown_product");
    expect(durum.servis.esit).toEqual([
      ["slug", "x-1"],
      ["status", "published"],
    ]);
    expect(durum.servis.eklenen).toEqual([]);
  });

  it("yayındaki ürüne yalnızca ürün, oturum, olay, dil ve ülke yazar", async () => {
    durum.servis = new Sahte({ data: { id: "urun-id" }, error: null });
    expect(await recordEvent(olay, "DE")).toBe("stored");
    expect(durum.servis.eklenen).toEqual([
      {
        tablo: "analytics_events",
        satir: { product_id: "urun-id", session_id: "oturum-1", event: "open", locale: "tr", country: "DE" },
      },
    ]);
  });

  it("ülke bilinmiyorsa null yazar", async () => {
    durum.servis = new Sahte({ data: { id: "urun-id" }, error: null });
    await recordEvent(olay, null);
    expect(durum.servis.eklenen[0].satir.country).toBeNull();
  });

  it("açılan bölüm yalnızca bu ürünün yayınlanmış kılavuzuna, kılavuz kimliği ve sırayla yazılır", async () => {
    const bolum: TrackEvent = { ...olay, event: "section_view", section: { locale: "fr", revision: "r1", no: 4 } };
    durum.servis = new Sahte({ data: { id: "urun-id" }, error: null }, undefined, { data: { id: "kilavuz-id" }, error: null });
    expect(await recordEvent(bolum, "FR")).toBe("stored");
    expect(durum.servis.esit.slice(2)).toEqual([
      ["product_id", "urun-id"],
      ["locale", "fr"],
      ["revision", "r1"],
      ["status", ["published", "superseded"]],
    ]);
    expect(durum.servis.eklenen[0].satir).toEqual({ product_id: "urun-id", session_id: "oturum-1", event: "section_view", locale: "tr", country: "FR", manual_id: "kilavuz-id", section_no: 4 });

    durum.servis = new Sahte({ data: { id: "urun-id" }, error: null });
    expect(await recordEvent(bolum, "FR")).toBe("unknown_manual");
    expect(durum.servis.eklenen).toEqual([]);
  });

  it("ürün sorgusu hatası yutulmaz, hiçbir şey yazılmaz", async () => {
    durum.servis = new Sahte({ data: null, error: { message: "zaman aşımı" } });
    await expect(recordEvent(olay, "TR")).rejects.toThrow("products sorgusu");
    expect(durum.servis.eklenen).toEqual([]);
  });

  it("yazma hatası (örn. saatlik sınır tetikleyicisi) yutulmaz", async () => {
    durum.servis = new Sahte({ data: { id: "urun-id" }, error: null }, { data: null, error: { message: "sınır" } });
    await expect(recordEvent(olay, "TR")).rejects.toThrow("analytics_events");
  });
});
