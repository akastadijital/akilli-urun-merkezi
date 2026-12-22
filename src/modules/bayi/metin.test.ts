import { describe, expect, it } from "vitest";
import { sayfaDilleri } from "@/lib/i18n";
import { parseTrackEvent } from "@/lib/validate";
import { bayiKodu, bayiTeklifi, ilgiBildirimi } from "./metin";

const b = { kod: "berlin", ad: "Berlin", whatsapp: "4915100000000", eposta: "info@berlin.example" };

describe("bayi", () => {
  it("adresteki kod denetlenir", () => {
    expect(bayiKodu("berlin-nord")).toBe("berlin-nord");
    for (const x of [undefined, null, "", "a", "Berlin", "a b", "../x", ["berlin"], "x".repeat(41)]) expect(bayiKodu(x), String(x)).toBeNull();
  });
  it("ölçüm olayı geçerli bayi kodunu taşır; geçersiz kod olayı düşürmez", () => {
    const e = { event: "view_ar", productSlug: "d-1", locale: "de", sessionId: "oturum-12345678" };
    expect(parseTrackEvent({ ...e, dealer: "berlin" })).toEqual({ ...e, dealer: "berlin" });
    expect(parseTrackEvent({ ...e, dealer: "<x>" })).toEqual(e);
  });
  it.each(sayfaDilleri)("%s: teklif bayinin WhatsApp'ına, yoksa e-postasına ürün adıyla gider", (dil) => {
    const u = { name: "Pergola & Co", model: "D-1" };
    const w = new URL(bayiTeklifi(b, dil, u)!);
    expect(w.origin + w.pathname).toBe("https://wa.me/4915100000000");
    expect(w.searchParams.get("text")).toContain("Pergola & Co D-1");
    const m = new URL(bayiTeklifi({ ...b, whatsapp: null }, dil, u)!);
    expect(m.pathname).toBe("info@berlin.example");
    expect(m.searchParams.get("body")).toContain("Pergola & Co D-1");
    expect(bayiTeklifi({ ...b, whatsapp: null, eposta: null }, dil, u)).toBeNull();
  });
  it.each(sayfaDilleri)("%s: bildirim ürünü, ülkeyi ve ziyaretçinin bilinmediğini söyler", (dil) => {
    for (const tur of ["ar", "teklif"] as const) {
      const m = ilgiBildirimi({ tur, urun: "Pergola D-1", firma: "Firma", bayi: "Berlin", ulke: "XX1", dil: "it" }, dil);
      expect(m.konu).toContain("Pergola D-1");
      expect(m.metin.split("\n").length).toBe(8);
      expect(m.metin).not.toMatch(/undefined|null/);
    }
  });
});
