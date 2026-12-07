import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { durumAyristir } from "./durum";

const durumMd = readFileSync(join(__dirname, "fixtures", "durum.md"), "utf8");
const kararlarMd = [
  "# Kararlar",
  "",
  "| Tarih | Karar | Gerekçe | Kim |",
  "| --- | --- | --- | --- |",
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => `| 2026-12-0${n} | Karar ${n} | Neden ${n} | B |`),
  "",
  "## Açık kararlar",
  "- [ ] Marka adı",
].join("\n");

describe("durumAyristir", () => {
  const o = durumAyristir(durumMd, kararlarMd);

  it("istekler: 3 satır, açık olanlar başta", () => {
    expect(o.istekler).toHaveLength(3);
    expect(o.istekler?.[0]).toEqual({
      tarih: "2026-12-07",
      yon: "B → A",
      istek: "Demo paketi nasıl kullanılsın?",
      durum: "açık",
    });
    expect(o.istekler?.slice(1).map((i) => i.yon)).toEqual(["B → A", "A → B"]);
  });

  it("kalın '**açık**' durumu da açık sayılır", () => {
    const md = "## İstekler\n| T | Y | İ | D |\n| - | - | - | - |\n| 1 | A | x | yapıldı |\n| 2 | B | y | **açık** (not) |";
    expect(durumAyristir(md, "").istekler?.[0].istek).toBe("y");
  });

  it("engeller: madde metinleri", () => {
    expect(o.engeller).toEqual(["Geliştirme DB: migration uygulanmadı", "Gerçek kılavuz henüz yok"]);
  });

  it("kararlar: ilk tablodan ilk 5 satır; açık kararlar sayılmaz", () => {
    expect(o.kararlar).toHaveLength(5);
    expect(o.kararlar?.[0]).toEqual({ tarih: "2026-12-01", baslik: "Karar 1" });
    expect(durumAyristir(durumMd, kararlarMd, 20).kararlar).toHaveLength(7);
  });

  it("başlık yoksa alan null, fırlatmaz", () => {
    expect(durumAyristir("# boş", "# boş")).toEqual({ istekler: null, engeller: null, kararlar: null });
  });
});
