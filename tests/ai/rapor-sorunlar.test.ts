import { describe, expect, it } from "vitest";
import { parcala, raporDokumu } from "../../scripts/ai/rapor-sorunlar";

const RAPOR = [
  "# Sağlayıcı testi: claude",
  "",
  "- **Yanlış cevap: 1** (0 olmalı; yanlış sayfalı cevap 1, cevabı olmayan soruya cevap 0)",
  "- Doğru kaynak sayfa: 1/2 (cevapsız kalan 0)",
  "- Gecikme: ortalama 10 ms",
  "",
  "## Sorulan netleştirici sorular (seçenek kılavuzdaki yerine uyuyor mu? gözden geçir)",
  "",
  "- yok",
  "",
  "## Cevaplar ve uyarı gerekçesi",
  "",
  "### doğru soru",
  "",
  "- Beklenen: sayfa 5, risk yok, cevap · Gelen: sayfa 5, risk yok (uyarı yok)",
  "- Cevap: doğru",
  "",
  "### yanlış soru",
  "",
  "- Beklenen: sayfa 7, risk yok, cevap · Gelen: sayfa 9, risk yok (uyarı yok) **YANLIŞ SAYFA**",
  `- Cevap: ${"x".repeat(2000)}`,
  "",
  "### uyarısı fazla soru",
  "",
  "- Beklenen: sayfa 3, risk yok, cevap · Gelen: sayfa 3, risk var (kılavuz uyarısı) **GEREKSİZ**",
  "- Cevap: …",
  "",
].join("\n");

describe("rapor-sorunlar", () => {
  it("yalnızca sorunlu soru bloğu girer, cevap kısaltılır; gereksiz uyarı tek satır; sayılar başta", () => {
    const d = raporDokumu("ornek.md", RAPOR).join("\n");
    expect(d).toContain("- **Yanlış cevap: 1**");
    expect(d).not.toContain("Gecikme");
    expect(d).toContain("### yanlış soru");
    expect(d).not.toContain("### doğru soru");
    expect(d).not.toContain("x".repeat(800));
    expect(d).toMatch(/## Gereksiz uyarı \(1\)\n\n- uyarısı fazla soru · Beklenen/);
    expect(d).not.toContain("Sorulan netleştirici sorular");
  });

  it("parçalar sınırı aşmaz, blok bölünmez, sıra korunur", () => {
    const bloklar = ["a".repeat(30), "b".repeat(30), "c".repeat(30)];
    const p = parcala(bloklar, 70);
    expect(p).toEqual([`${"a".repeat(30)}\n${"b".repeat(30)}\n`, `${"c".repeat(30)}\n`]);
    expect(parcala(["d".repeat(100)], 50)).toEqual([`${"d".repeat(100)}\n`]);
  });
});
