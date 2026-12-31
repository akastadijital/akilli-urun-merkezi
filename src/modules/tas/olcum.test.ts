import { afterEach, expect, it, vi } from "vitest";
import { olc } from "./bilesen/Olcum";
import { olcumHedefi } from "./olcum";
import { ORNEK_FIRMA } from "./ornek";

afterEach(() => vi.unstubAllGlobals());

it("gerçek firmada yalnız firma, plaka, dil, işlem ve rastgele oturum gönderilir; örnek firma hiç gönderilmez", () => {
  const istekler: [string, RequestInit][] = [];
  vi.stubGlobal("fetch", async (u: string, o: RequestInit) => (istekler.push([u, o]), new Response(null, { status: 204 })));
  const p = ORNEK_FIRMA.plakalar[0].id;
  olc(olcumHedefi(ORNEK_FIRMA, p, "tr"), "open");
  expect(istekler).toEqual([]);
  olc(olcumHedefi({ ...ORNEK_FIRMA, slug: "tas-a", ornek: false }, p, "ar"), "whatsapp");
  expect(istekler).toHaveLength(1);
  expect(istekler[0][0]).toBe("/api/tas-olcum");
  expect(JSON.parse(String(istekler[0][1].body))).toEqual({ company: "tas-a", slab: p, locale: "ar", event: "whatsapp", sessionId: expect.stringMatching(/^[0-9a-f]{32}$/) });
});
