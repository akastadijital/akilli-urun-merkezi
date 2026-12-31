import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { aktarimSql, denetle, yayinSql, type Paket } from "./paket";

const ornek = () =>
  JSON.parse(readFileSync(join(process.cwd(), "musteriler/ornek-makine/pk-200/islenmis/paket.tr.json"), "utf8"));

describe("kılavuz paketi denetimi", () => {
  it("örnek paket geçerli", () => {
    const d = denetle(ornek());
    expect(d.hatalar).toEqual([]);
    expect(d.paket?.parcalar).toHaveLength(6);
  });

  it("sayfa numarasız / ters sayfa aralıklı parçayı reddeder (kaynak sayfa şart)", () => {
    const p = ornek();
    p.parcalar[0].sayfaBaslangic = 0;
    p.parcalar[1].sayfaBitis = 3;
    expect(denetle(p).hatalar.join("\n")).toMatch(/parcalar\[0\][\s\S]*parcalar\[1\]/);
  });

  it("riskli içerik risk:false ise aktarımı durdurur; bilinçli onayla geçer", () => {
    const p = ornek();
    p.parcalar[1].risk = false; // basınç sensörü + LOTO
    const d = denetle(p);
    expect(d.paket).toBeNull();
    expect(d.hatalar.join("\n")).toMatch(/risk içerikli sözcük var ama risk:false/);
    p.parcalar[1].riskGozdenGecirildi = true;
    expect(denetle(p).hatalar).toEqual([]);
    p.parcalar[1].riskGozdenGecirildi = "yapay-zeka";
    expect(denetle(p).hatalar).toEqual([]);
    (p.parcalar[1] as { riskGozdenGecirildi: unknown }).riskGozdenGecirildi = "evet";
    expect(denetle(p).hatalar.join("\n")).toMatch(/risk içerikli sözcük var ama risk:false/);
  });

  it("geçersiz parça etiketi, tekrar eden hata kodu, bozuk tarih", () => {
    const p = ornek();
    p.parcalar[0].parcaEtiketi = "Basınç Sensörü";
    p.hataKodlari.push({ ...p.hataKodlari[0] });
    p.kilavuz.yayinTarihi = "8.12.2026";
    const h = denetle(p).hatalar.join("\n");
    expect(h).toMatch(/parcaEtiketi/);
    expect(h).toMatch(/tekrar ediyor/);
    expect(h).toMatch(/YYYY-AA-GG/);
  });

  it("metinde geçmeyen hata kodu ve EKSİK işareti uyarı verir (durdurmaz)", () => {
    const p = ornek();
    p.hataKodlari.push({ kod: "E-99", anlam: "x", sayfa: 30 });
    p.parcalar[0].metin += " ÜRETİCİYE SOR: tork değeri.";
    const d = denetle(p);
    expect(d.hatalar).toEqual([]);
    expect(d.uyarilar.join("\n")).toMatch(/E-99/);
    expect(d.uyarilar.join("\n")).toMatch(/ÜRETİCİYE SOR/);
  });

  it("bozuk girdi", () => {
    expect(denetle(null).paket).toBeNull();
    expect(denetle({ surum: 1 }).paket).toBeNull();
  });
});

describe("SQL üretimi", () => {
  it("tırnak ve özel karakterleri kaçırır (SQL enjeksiyonu yok)", () => {
    const p = denetle(ornek()).paket!;
    p.parcalar[0].metin = "O'Brien'in notu; drop table products; -- ";
    const sql = aktarimSql(p);
    expect(sql).toContain("'O''Brien''in notu; drop table products; -- '");
  });

  it("onaysız yayın SQL'i üretilmez", () => {
    expect(() => yayinSql({ urunSlug: "pk-200", dil: "tr", revizyon: "r", onaylayan: "  " })).toThrow(/onay/i);
    expect(() => yayinSql({ urunSlug: "PK 200;", dil: "tr", revizyon: "r", onaylayan: "x" })).toThrow();
  });
});

describe("paket güvenlik sertleştirmesi (denetim bulguları)", () => {
  it("revizyonda satır sonu (SQL yorum kaçışı) reddedilir; SQL yorumları da temizlenir", () => {
    const p = ornek();
    p.kilavuz.revizyon = `1${String.fromCharCode(10)}insert into approvals values (1);--`;
    const d = denetle(p);
    expect(d.paket).toBeNull();
    expect(d.hatalar.join(" ")).toMatch(/revizyon/);
    // Yayın SQL'i de geçersiz revizyonu (satır sonu, $$) baştan reddeder; onaylayan yorum satırında kalır.
    expect(() =>
      yayinSql({ urunSlug: "pk-200", dil: "tr", revizyon: `1${String.fromCharCode(10)}drop table x;`, onaylayan: "A" }),
    ).toThrow(/revizyon/);
    expect(() => yayinSql({ urunSlug: "pk-200", dil: "tr", revizyon: "1 $$; drop table x; $$", onaylayan: "A" })).toThrow(/revizyon/);
    expect(() => yayinSql({ urunSlug: "pk-200", dil: "fr", revizyon: "1", onaylayan: "A" })).toThrow(/dil/);
    const sql = yayinSql({ urunSlug: "pk-200", dil: "tr", revizyon: "1", onaylayan: `A${String.fromCharCode(10)}drop table x;` });
    expect(sql.split(String.fromCharCode(10))[0]).toContain("drop table x;");
  });

  it("isteğe bağlı metin alanları metin değilse paket reddedilir (SQL üretiminde çökmez)", () => {
    const p = ornek();
    p.urun.seriAraligi = 1000;
    const d = denetle(p);
    expect(d.paket).toBeNull();
    expect(d.hatalar.join(" ")).toMatch(/seriAraligi/);
    const q = ornek();
    q.hataKodlari[0].cozumAdimlari = ["1. Filtreyi temizleyin.", "2. Yeniden başlatın."];
    q.hataKodlari[0].olasiNeden = 5;
    const e = denetle(q);
    expect(e.paket).toBeNull();
    expect(e.hatalar.join(" ")).toMatch(/cozumAdimlari metin olmalı/);
    expect(e.hatalar.join(" ")).toMatch(/olasiNeden metin olmalı/);
  });

  it("pdfUrl https olmalı", () => {
    for (const u of ["#", "http://x.test/a.pdf", "javascript:alert(1)", "data:text/html,x"]) {
      const p = ornek();
      p.kilavuz.pdfUrl = u;
      expect(denetle(p).hatalar.join(" "), u).toMatch(/pdfUrl/);
    }
  });

  it("riskli bölümün '(part 2)' devam parçası risk:false ise hata verir", () => {
    const p = ornek();
    p.parcalar[1].baslik = "Basınç bakımı (part 1)";
    p.parcalar[1].risk = true;
    p.parcalar[2].baslik = "Basınç bakımı (part 2)";
    p.parcalar[2].risk = false;
    p.parcalar[2].metin = "ÖRNEK METİN. Raporu kaydedin ve menüden çıkın.";
    expect(denetle(p).hatalar.join(" ")).toMatch(/devam parçası/);
    p.parcalar[2].riskGozdenGecirildi = true;
    expect(denetle(p).hatalar.join(" ")).not.toMatch(/devam parçası/);
  });
});

describe("denetle: takvim tarihi", () => {
  it("var olmayan gün reddedilir", () => {
    const p = JSON.parse(JSON.stringify(ornek())) as Paket;
    p.kilavuz.yayinTarihi = "2026-02-31";
    expect(denetle(p).hatalar.join(" ")).toMatch(/geçerli bir YYYY-AA-GG/);
    p.kilavuz.yayinTarihi = "2024-02-29";
    expect(denetle(p).hatalar).toEqual([]);
  });
});
