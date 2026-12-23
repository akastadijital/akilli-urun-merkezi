// Sayfa içi okuyucu: onaylı metin eksiksiz ve sırasıyla; bölünmüş parçalar tek başlıkta, ayrı bölümler ayrı.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bolumlereAyir } from "./okuyucu";

const p = (sectionTitle: string, content: string, pageStart = 1, isRisk = false) => ({ sectionTitle, content, pageStart, isRisk });

describe("bolumlereAyir", () => {
  it("art arda gelen (part N) kendi başlığında toplanır; her parça kendi sayfasını ve risk işaretini taşır", () => {
    expect(bolumlereAyir([p("Cleaning", "a", 4), p("Cleaning (part 2)", "b", 5, true), p("Storage", "c", 6)])).toEqual([
      { no: 1, baslik: "Cleaning", sayfa: 4, parcalar: [{ sayfa: 4, risk: false, metin: "a" }, { sayfa: 5, risk: true, metin: "b" }] },
      { no: 3, baslik: "Storage", sayfa: 6, parcalar: [{ sayfa: 6, risk: false, metin: "c" }] },
    ]);
  });

  it("aynı adlı ayrı bölümler birleşmez; araya başka bölüm girmişse devam parçası da ayrı kalır", () => {
    const b = bolumlereAyir([p("Safety", "a"), p("Safety", "b"), p("Setup", "c"), p("Safety (part 2)", "d")]);
    expect(b.map((x) => x.baslik)).toEqual(["Safety", "Safety", "Setup", "Safety"]);
  });

  it("başlıksız parça atılmaz", () => {
    expect(bolumlereAyir([p("", "metin")])[0]).toMatchObject({ baslik: "—", parcalar: [{ metin: "metin" }] });
  });

  // Emniyet: okuyucu hiçbir parçayı düşürmemeli, kısaltmamalı, sırasını ya da risk işaretini değiştirmemeli.
  const kok = "musteriler";
  const paketler = readdirSync(kok, { recursive: true, encoding: "utf8" }).filter((f) => /islenmis[\\/]paket\.[a-z]{2}\.json$/.test(f));
  it("gerçek paketler bulundu", () => expect(paketler.length).toBeGreaterThan(5));
  it.each(paketler)("%s: metin, sayfa ve risk işareti birebir ve aynı sırada", (dosya) => {
    const { parcalar } = JSON.parse(readFileSync(join(kok, dosya), "utf8")) as {
      parcalar: { baslik: string; sayfaBaslangic: number; risk: boolean; metin: string }[];
    };
    const girdi = parcalar.map((x) => p(x.baslik, x.metin, x.sayfaBaslangic, x.risk));
    expect(bolumlereAyir(girdi).flatMap((b) => b.parcalar)).toEqual(
      girdi.map((x) => ({ sayfa: x.pageStart, risk: x.isRisk, metin: x.content })),
    );
  });
});
