// Alıcı ekranlarının sunucuda çizilen hâli: hangi düğme çıkar, eski bilgi görünür mü.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { METIN } from "../metin";
import { ORNEK_FIRMA } from "../ornek";
import { teklifKur, type TeklifSecimi } from "../teklif";
import type { TasDili, TasFirmasi } from "../tip";
import { PlakaEkrani } from "./PlakaEkrani";
import { TeklifOzeti } from "./TeklifOzeti";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

const p = ORNEK_FIRMA.plakalar[0];
const secim: TeklifSecimi = { plaka: p.id, dizilim: "duz", fire: 10, olcu: { m2: 10 } };
const gercek = (o: Partial<TasFirmasi>): TasFirmasi => ({ ...ORNEK_FIRMA, slug: "tas-a", ad: "Taş A", ornek: false, whatsapp: null, eposta: null, ...o });
const ekran = (f: TasFirmasi, dil: TasDili = "tr") =>
  renderToStaticMarkup(<PlakaEkrani firma={f} plaka={f.plakalar[0]} dil={dil} elle={false} gorunum="plaka" dizilim="duz" secim={secim} />);
const ozet = (f: TasFirmasi, dil: TasDili = "tr") =>
  renderToStaticMarkup(<TeklifOzeti firma={f} teklif={teklifKur(f, secim)!} dil={dil} elle={false} adres="https://x.test/t" tarih={new Date("2026-12-31")} />);
const baglar = (html: string) => [...html.matchAll(/href="((?:https:\/\/wa\.me|mailto:)[^"?]*)/g)].map((m) => m[1]);

describe("teklif düğmeleri", () => {
  it.each([
    ["yalnız WhatsApp", { whatsapp: "905000000000" }, ["https://wa.me/905000000000"]],
    ["yalnız e-posta", { eposta: "satis@tas.example" }, ["mailto:satis@tas.example"]],
    ["ikisi birden", { whatsapp: "905000000000", eposta: "satis@tas.example" }, ["https://wa.me/905000000000", "mailto:satis@tas.example"]],
  ])("%s: plaka ekranı ve teklif özeti yalnız tanımlı kanalı gösterir", (_ad, kanal, beklenen) => {
    expect(baglar(ekran(gercek(kanal)))).toEqual(beklenen);
    expect(baglar(ozet(gercek(kanal)))).toEqual(beklenen);
  });
});

describe("stok ve fiyatın tarihi", () => {
  const kur = (o: object) => gercek({ whatsapp: "905000000000", eposta: "a@b.example", plakalar: [{ ...p, ...o }] });
  it.each(["tr", "en", "ar"] as const)("%s: güncel bilgi doğrulandığı günle görünür", (dil) => {
    const f = kur({ stok: 7, stokTarihi: "2026-12-30", m2Sent: 9870, fiyatTarihi: "2026-12-29" });
    const h = ekran(f, dil);
    for (const x of ["30.12.2026", "29.12.2026"]) expect(h).toContain(x);
    expect(h).toMatch(/98[.,]70/);
  });
  it.each(["tr", "en", "ar"] as const)("%s: eski stok ve fiyat yerine 'sorun' yazar; tutar ve mesaj fiyatsız, istek açık", (dil) => {
    const f = kur({ stok: null, m2Sent: null, fiyatEski: true });
    for (const h of [ekran(f, dil), ozet(f, dil)]) {
      expect(h).not.toMatch(/(EUR|USD)\b/);
      expect(h).toContain(METIN[dil].guncelFiyat);
      expect(baglar(h)).toHaveLength(2);
    }
    expect(ekran(f, dil)).toContain(METIN[dil].guncelStok);
  });
});
