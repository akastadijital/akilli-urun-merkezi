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
    expect(tumMetin("tr")).toMatch(/geri çevrilemez özetleri .*veritabanında/);
    expect(tumMetin("en")).toMatch(/irreversible hashes .* kept in the database/);
    expect(tumMetin("de")).toMatch(/nicht umkehrbare, .*Hashwerte .* in der Datenbank/);
    for (const l of locales) expect(tumMetin(l)).not.toMatch(/bellekte kullanılır, kaydedilmez|used briefly in memory|im Arbeitsspeicher/);
  });

  it("yapay zekâ: soru hizmet etkinse (bölüm bulma adımında da) gider, AB dışı olabilir; oturum numarası veritabanında da durur", () => {
    // Kod: sorguYenidenYaz (src/lib/ai/rewrite.ts) sağlayıcı varsa cevap kılavuz alıntısı olsa da soruyu gönderir.
    for (const l of locales) expect(tumMetin(l)).not.toMatch(/Cevap bir yapay zekâ hizmetiyle yazılıyorsa|If the answer is written by an AI service|Wird die Antwort von einem KI-Dienst formuliert/);
    expect(tumMetin("tr")).toMatch(/Avrupa Birliği dışındaki sunucularda/);
    expect(tumMetin("en")).toMatch(/outside the European Union/);
    expect(tumMetin("de")).toMatch(/außerhalb der Europäischen Union/);
    expect(tumMetin("tr")).toMatch(/veritabanında da saklanır/);
    expect(tumMetin("en")).toMatch(/also stored in the database/);
    expect(tumMetin("de")).toMatch(/auch in der Datenbank gespeichert/);
  });
});
