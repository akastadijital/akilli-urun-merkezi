// Gizlilik metni yalnızca sistemin gerçekten yaptığını yazar (src/lib/gizlilik.ts). Bu test, metnin kodla
// ayrıştığı bilinen noktaları sabitler: değişen davranış aynı PR'da metne de yazılmalı.
import { describe, expect, it } from "vitest";
import { dagitikAnahtar } from "./hiz-siniri";
import { gizlilik } from "./gizlilik";
import { locales } from "./i18n";

const tumMetin = (l: (typeof locales)[number]) =>
  [gizlilik[l].giris, ...gizlilik[l].bolumler.flatMap((b) => [b.baslik, ...b.maddeler])].join("\n");

describe("gizlilik metni", () => {
  it("üç dilde aynı yapı: bölüm ve madde sayıları eşit", () => {
    const yapi = (l: (typeof locales)[number]) => gizlilik[l].bolumler.map((b) => b.maddeler.length);
    for (const l of locales) expect(yapi(l)).toEqual(yapi("tr"));
  });

  it("dağıtık hız sınırı IP/oturum özetini veritabanında tutuyor: metin bunu söyler, 'yalnızca bellekte' demez", () => {
    // Kod: anahtar HMAC özetidir, IP açık yazılmaz (src/lib/hiz-siniri.ts).
    const anahtar = dagitikAnahtar("sohbet:ip", "203.0.113.5", "gizli");
    expect(anahtar).not.toContain("203.0.113.5");
    expect(tumMetin("tr")).toMatch(/geri çevrilemez özeti veritabanında/);
    expect(tumMetin("en")).toMatch(/irreversible hash .* kept in the database/);
    expect(tumMetin("de")).toMatch(/nicht umkehrbarer Hashwert .* in der Datenbank/);
    for (const l of locales) expect(tumMetin(l)).not.toMatch(/bellekte kullanılır, kaydedilmez|used briefly in memory|im Arbeitsspeicher/);
  });
});
