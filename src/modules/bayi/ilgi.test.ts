// Potansiyel müşteri bildirimi: hangi olay, kime, hangi dilde; kişisel veri taşımaz; gönderilemezse "bildirildi" sayılmaz.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrackEvent } from "@/lib/contracts";

const s = vi.hoisted(() => ({
  urun: null as unknown, bayi: null as unknown, rpc: [] as Record<string, unknown>[], rpcSonuc: 7 as number | null,
  guncel: [] as unknown[], bayiSorgu: [] as [string, unknown][],
}));
vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: () => ({
    from: (tablo: string) => {
      const z = {
        select: () => z,
        eq: (k: string, v: unknown) => (tablo === "dealers" && s.bayiSorgu.push([k, v]), z),
        maybeSingle: async () => ({ data: tablo === "products" ? s.urun : s.bayi, error: null }),
        update: (v: unknown) => (s.guncel.push(v), z),
      };
      return z;
    },
    rpc: async (_: string, a: Record<string, unknown>) => (s.rpc.push(a), { data: a.p_sinir === 0 ? null : s.rpcSonuc, error: null }),
  }),
}));
import { ilgiIsle } from "./ilgi";

const olay = (ek: Partial<TrackEvent> = {}): TrackEvent => ({ event: "view_ar", productSlug: "d-1", locale: "de", sessionId: "oturum-gizli", dealer: "berlin", ...ek });
const gonder = vi.fn<(adres: string, istek: RequestInit) => Promise<Response>>(async () => new Response("{}", { status: 200 }));
const govde = (n: number) => JSON.parse(gonder.mock.calls[n][1].body as string) as { to: string[]; from: string; subject: string; text: string; html: string };

beforeEach(() => {
  Object.assign(s, {
    urun: { id: "u1", name: "Pergola\n<X>", model: "D-1", company_id: "f1", companies: { name: "Firma", lead_contacts: { email: "satis@firma.example" } } },
    bayi: { id: "b1", name: "Berlin GmbH", email: "info@berlin.example", locale: "de" }, rpc: [], rpcSonuc: 7, guncel: [], bayiSorgu: [],
  });
  gonder.mockClear();
  vi.stubGlobal("fetch", gonder);
  vi.stubEnv("EPOSTA_API_KEY", "deneme");
  vi.stubEnv("EPOSTA_GONDEREN", "Merkez <bildirim@merkez.example>");
});
afterEach(() => (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

describe("ilgi bildirimi", () => {
  it("yalnızca AR yerleştirme ve teklif ilgidir", async () => {
    for (const event of ["open", "pdf_download", "chat_question", "chat_escalation", "view_3d"] as const) expect(await ilgiIsle(olay({ event }), "DE")).toBe("yok");
    expect(s.rpc).toEqual([]);
  });
  it("bayiye kendi dilinde, üreticiye Türkçe ayrı ayrı gider; oturum numarası yazılmaz, konu tek satırdır", async () => {
    expect(await ilgiIsle(olay(), "DE")).toBe("bildirildi");
    expect(s.rpc[0]).toMatchObject({ p_urun: "u1", p_oturum: "oturum-gizli", p_bayi: "b1", p_tur: "ar", p_ulke: "DE", p_dil: "de", p_sinir: 20 });
    expect(s.bayiSorgu).toEqual([["company_id", "f1"], ["code", "berlin"], ["active", true]]);
    expect(gonder.mock.calls.map((_, i) => govde(i).to)).toEqual([["info@berlin.example"], ["satis@firma.example"]]);
    expect(govde(0)).toMatchObject({ from: "Merkez <bildirim@merkez.example>", subject: "Interesse an Pergola <X> D-1" });
    expect(govde(0).html).toContain("&lt;X&gt;");
    expect(govde(0).text).toMatch(/Land: Deutschland/);
    expect(govde(1).text).toMatch(/Bayi: Berlin GmbH[^]*Ülke: Almanya[^]*Sayfa dili: Almanca/);
    expect(JSON.stringify(gonder.mock.calls)).not.toContain("oturum-gizli");
  });
  it("e-posta ayarı ya da alıcı yoksa yalnızca kaydeder", async () => {
    vi.stubEnv("EPOSTA_API_KEY", "");
    expect(await ilgiIsle(olay(), null)).toBe("kaydedildi");
    vi.stubEnv("EPOSTA_API_KEY", "deneme");
    s.bayi = null;
    s.urun = { ...(s.urun as object), companies: { name: "Firma", lead_contacts: null } };
    expect(await ilgiIsle(olay({ event: "quote_click" }), null)).toBe("kaydedildi");
    expect(s.rpc.map((r) => r.p_sinir)).toEqual([0, 0]);
    expect(gonder).not.toHaveBeenCalled();
  });
  it("yinelenen ya da sınırı aşan ilgi gönderilmez; yayında olmayan ürün kaydedilmez", async () => {
    s.rpcSonuc = null;
    expect(await ilgiIsle(olay(), "DE")).toBe("kaydedildi");
    s.urun = null;
    expect(await ilgiIsle(olay(), "DE")).toBe("yok");
    expect(gonder).not.toHaveBeenCalled();
  });
  it("hiçbiri gitmezse kayıt 'gönderilmedi'ye döner", async () => {
    gonder.mockResolvedValueOnce(new Response("", { status: 422 })).mockRejectedValueOnce(new Error("ağ"));
    expect(await ilgiIsle(olay(), "DE")).toBe("gonderilemedi");
    expect(s.guncel).toEqual([{ notified_at: null }]);
  });
});
