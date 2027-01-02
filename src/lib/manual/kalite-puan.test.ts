import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { kaliteDegerlendir, kaliteMarkdown, sayfaBosluklari } from "./kalite";
import { denetle, type Paket, type PaketParca } from "./paket";

const parca = (b: number, e: number, o: Partial<PaketParca> = {}): PaketParca => ({
  baslik: `Bölüm ${b}`,
  sayfaBaslangic: b,
  sayfaBitis: e,
  metin: "Filtreyi temizleyin ve yerine takın, sonra kapağı kapatın.",
  parcaEtiketi: null,
  risk: false,
  ...o,
});
const paket = (parcalar: PaketParca[], hataKodlari: Paket["hataKodlari"] = []): Paket => ({
  surum: 1,
  firma: { slug: "f", ad: "F" },
  urun: { slug: "u", ad: "U", model: "M" },
  kilavuz: { dil: "tr", revizyon: "1", yayinTarihi: "2026-01-01", pdfUrl: "https://x/y.pdf" },
  parcalar,
  hataKodlari,
});
const kodlar = (p: Paket) => kaliteDegerlendir(p).bulgular.map((b) => b.kod);

describe("sayfaBosluklari", () => {
  it("örtüşen ve bitişik aralıklarda boşluk yok; atlanan sayfayı bulur", () => {
    expect(sayfaBosluklari([[1, 3], [2, 5], [6, 8]])).toEqual([]);
    expect(sayfaBosluklari([[1, 3], [7, 9]])).toEqual([[4, 6]]);
    expect(sayfaBosluklari([[10, 12], [1, 2], [5, 5]])).toEqual([[3, 4], [6, 9]]);
  });
});

describe("kaliteDegerlendir: okunamayan karakter", () => {
  it("'�' kalan bölümleri sayar ve dikkat olarak bildirir; temiz metinde bulgu yok", () => {
    const p = paket([parca(1, 2, { risk: true, metin: "Unplug the unit� Then clean the blade carefully." }), parca(3, 4)]);
    const b = kaliteDegerlendir(p).bulgular.find((x) => x.kod === "okunamayan-karakter");
    expect(b).toMatchObject({ onem: "dikkat", mesaj: expect.stringContaining("1 bölümde 1 okunamayan karakter") });
    expect(kodlar(paket([parca(1, 2, { risk: true })]))).not.toContain("okunamayan-karakter");
  });
});

describe("kaliteDegerlendir: şüpheli glif (JUKI '3.i5 A', EMAX özel simge)", () => {
  it("rakam içinde harf, denetim karakteri ve özel alan simgesi dikkat olarak bildirilir", () => {
    for (const metin of ["Use a 3.i5 A fuse.", "Set the speed to i50 sti/min.", "Daily \uf02a Check oil level.", "Step \u0018) Open the cover."]) {
      const b = kaliteDegerlendir(paket([parca(1, 2, { risk: true, metin })])).bulgular.find((x) => x.kod === "supheli-glif");
      expect(b, metin).toMatchObject({ onem: "dikkat" });
    }
  });
  it("model adı ve normal sayılar bulgu sayılmaz", () => {
    for (const metin of ["Original Prusa i3 MK3S printer.", "Use M8x12 bolts, 120 V, 3.15 A.", "Pin CN36-4 and E811.", "Lift the lid 10 mm."])
      expect(kodlar(paket([parca(1, 2, { risk: true, metin })])), metin).not.toContain("supheli-glif");
  });
});

describe("kaliteDegerlendir", () => {
  const temiz = () =>
    paket(
      [parca(1, 2, { risk: true, parcaEtiketi: "motor" }), parca(3, 4), parca(5, 6)],
      [{ kod: "E-12", anlam: "Bant sıkıştı", cozumAdimlari: "Bandı durdurun, tıkanıklığı temizleyin.", sayfa: 3 }],
    );
  it("temiz paket: yüksek puan, kritik yok", () => {
    const k = kaliteDegerlendir(temiz());
    expect(k.bulgular.filter((b) => b.onem === "kritik")).toEqual([]);
    expect(k.puan).toBeGreaterThanOrEqual(85);
    expect(k.derece).toBe("iyi");
  });
  it("sayfa atlaması: 3+ sayfa kritik, 1-2 sayfa dikkat", () => {
    const k = kaliteDegerlendir(paket([parca(1, 2, { risk: true, parcaEtiketi: "m" }), parca(6, 7), parca(9, 9)]));
    const atlama = k.bulgular.filter((b) => b.kod === "sayfa-atlama");
    expect(atlama.map((b) => [b.onem, b.yer])).toEqual([["kritik", "sayfa 3-5"], ["dikkat", "sayfa 8"]]);
  });
  it("riskli bölüm yoksa kritik", () => {
    expect(kodlar(paket([parca(1, 2), parca(3, 4)]))).toContain("risk-yok");
  });
  it("kısa bölüm, uzun bölüm, belirsiz işaret", () => {
    const k = kodlar(paket([parca(1, 1, { risk: true, metin: "kısa" }), parca(2, 2, { metin: "x".repeat(6001) }), parca(3, 3, { metin: "Sıkma torku: [EKSİK: üreticiye sor] Nm olmalıdır." })]));
    expect(k).toEqual(expect.arrayContaining(["kisa-bolum", "uzun-bolum", "belirsiz"]));
  });
  it("düz metindeki 'eksik' işaret sayılmaz", () => {
    expect(kodlar(paket([parca(1, 1, { risk: true, metin: "Hata 3: Faz eksik. Parçası eksik makineyi çalıştırmayınız." })]))).not.toContain("belirsiz");
  });
  it("bozuk ya da eksik Türkçe harf ve tanınmayan emniyet kuralı bildirilir", () => {
    const bozuk = "Makina çalýþýrken kapaðý açmayýnýz. Þalteri kapatýnýz.";
    expect(kaliteDegerlendir(paket([parca(1, 1, { risk: true, metin: bozuk })])).bulgular.find((b) => b.kod === "harf-bozuk")?.onem).toBe("kritik");
    const harfsiz = "Makine calisirken kapagi acmayiniz ve salteri kapatiniz. ".repeat(14);
    expect(kaliteDegerlendir({ ...paket([parca(1, 1, { risk: true, metin: harfsiz })]), dil: "tr" }).bulgular.map((b) => b.kod)).toContain("harf-eksik");
    const g = kaliteDegerlendir(paket([parca(1, 1, { baslik: "1 GÜVENLİK", risk: true, metin: "Makine çalışırken elinizi sokmayınız. Hazneyi kapasitesinden fazla doldurmayınız." })])).bulgular.find((b) => b.kod === "taninmayan-emniyet");
    expect(g?.mesaj).toContain("fazla doldurmayınız");
    expect(g?.mesaj).not.toContain("elinizi");
  });
  it("metinde geçen kod tabloda yoksa dikkat; farklı yazım aynı kod sayılır", () => {
    const p = paket([parca(1, 1, { risk: true, metin: "Ekranda E-12 görünürse bandı durdurun. Error 07 için servisi arayın." })], [
      { kod: "E12", anlam: "a", cozumAdimlari: "Bandı durdurun lütfen.", sayfa: 1 },
    ]);
    const b = kaliteDegerlendir(p).bulgular.find((x) => x.kod === "kod-eksik");
    expect(b?.mesaj).toMatch(/Error 07/);
    expect(b?.mesaj).not.toMatch(/E-12/);
  });
  it("hata kodu: çözüm adımı yok ve sayfa aralık dışı", () => {
    const k = kodlar(paket([parca(1, 3, { risk: true })], [{ kod: "E-1", anlam: "a", sayfa: 40 }]));
    expect(k).toEqual(expect.arrayContaining(["kod-cozum-yok", "kod-sayfa"]));
  });
  it("kod tablosu boş + metinde kod benzeri: dikkat; kod yoksa bilgi", () => {
    const var_ = kaliteDegerlendir(paket([parca(1, 1, { risk: true, metin: "E-12 görünürse bandı durdurun ve bekleyin." })]));
    expect(var_.bulgular.find((b) => b.kod === "kod-tablosu-yok")?.onem).toBe("dikkat");
    const yok = kaliteDegerlendir(paket([parca(1, 1, { risk: true })]));
    expect(yok.bulgular.find((b) => b.kod === "kod-tablosu-yok")?.onem).toBe("bilgi");
  });
  it("riskGozdenGecirildi istisnası üreticiye listelenir", () => {
    const p = paket([parca(1, 1, { risk: true }), parca(2, 2, { metin: "Yüksek voltaj bulunan kapağı açmayın, güç kablosunu çekin.", riskGozdenGecirildi: true })]);
    expect(kodlar(p)).toContain("risk-istisna");
  });
  it("yalnızca yapay zekânın baktığı istisna insan incelemesi diye yazılmaz", () => {
    const metin = "Yüksek voltaj bulunan kapağı açmayın, güç kablosunu çekin.";
    const mesaj = (g: true | "yapay-zeka") =>
      kaliteDegerlendir(paket([parca(1, 1, { risk: true }), parca(2, 2, { metin, riskGozdenGecirildi: g })])).bulgular.find((b) => b.kod === "risk-istisna")?.mesaj;
    expect(mesaj("yapay-zeka")).toContain("0 bölümü insan, 1 bölümü yalnızca yapay zekâ");
    expect(mesaj(true)).toContain("1 bölümü insan, 0 bölümü yalnızca yapay zekâ");
  });
  it("puan: kritik -15, dikkat -4 (aynı koddan en çok 4), 0'ın altına inmez", () => {
    const cok = paket(Array.from({ length: 30 }, (_, i) => parca(i * 10 + 1, i * 10 + 1, { metin: "kısa" })));
    const k = kaliteDegerlendir(cok);
    expect(k.puan).toBeGreaterThanOrEqual(0);
    expect(k.puan).toBeLessThan(60);
    expect(k.derece).toBe("zayif");
  });
  it("Markdown özet puanı ve bulguları içerir", () => {
    const p = paket([parca(1, 2), parca(6, 7)]);
    const md = kaliteMarkdown("U M · tr · 1", kaliteDegerlendir(p));
    expect(md).toMatch(/Puan: \d+\/100/);
    expect(md).toMatch(/sayfa-atlama/);
    expect(md).toMatch(/onay değildir/);
  });
});

// Gerçek paketler: taban çizgisi. Bir paket yeni kritik bulguya düşerse CI söyler.
const kok = join(process.cwd(), "musteriler");
const gercek: { ad: string; p: Paket }[] = [];
if (existsSync(kok)) {
  for (const f of readdirSync(kok, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const m of readdirSync(join(kok, f.name), { withFileTypes: true }).filter((d) => d.isDirectory())) {
      const isl = join(kok, f.name, m.name, "islenmis");
      if (!existsSync(isl)) continue;
      for (const x of readdirSync(isl).filter((n) => /^paket\.[a-z]{2}\.json$/.test(n))) {
        const d = denetle(JSON.parse(readFileSync(join(isl, x), "utf8")));
        if (d.paket) gercek.push({ ad: `${f.name}/${m.name}/${x}`, p: d.paket });
      }
    }
  }
}
describe.each(gercek)("gerçek paket kalitesi: $ad", ({ p }) => {
  it("puan hesaplanır, sayfa kapsamı tutarlı", () => {
    const k = kaliteDegerlendir(p);
    expect(k.puan).toBeGreaterThanOrEqual(0);
    expect(k.puan).toBeLessThanOrEqual(100);
    expect(k.ozet.kapsananSayfa).toBeLessThanOrEqual(k.ozet.toplamSayfa);
    expect(k.bulgular.some((b) => b.kod === "kod-sayfa")).toBe(false); // hata kodu hiç aralık dışı sayfaya işaret etmemeli
  });
});

describe("kalite: karışık sayı tablosu", () => {
  it("satır bağı kopmuş tabloyu dikkat bulgusu olarak yer bilgisiyle gösterir; düz metinde bulgu yok", () => {
    const tablo = "Minimum Pipe Size 250 ft. 1 100 ft. 3/4 1 50 ft. 3/4 1 25 ft. 3/4 3/4 3/4 1 SCFM 20 1 40 1 1 1 60 1 1 1-1/4 1-1/2 2 100 1-1/2 2";
    const p = paket([parca(1, 2), { ...parca(3, 4), baslik: "Installing", metin: tablo }]);
    const b = kaliteDegerlendir(p).bulgular.find((x) => x.kod === "karisik-tablo");
    expect(b?.onem).toBe("dikkat");
    expect(b?.yer).toContain("Installing");
    expect(kodlar(paket([parca(1, 2), parca(3, 4)]))).not.toContain("karisik-tablo");
  });
});

describe("metinsiz bölüm (talimat yalnızca görselde)", () => {
  it("başlık + uyarıdan ibaret bölüm işaretlenir (JUKI DE iğne takma)", () => {
    const p = paket([
      parca(6, 6),
      parca(7, 7, {
        baslik: "8. ANBRINGEN DER NADEL",
        metin:
          "8. ANBRINGEN DER NADEL WARNUNG : Um durch plötzliches Anlaufen der Nähmaschine verursachte Verletzungen zu vermeiden, führen Sie die folgende Arbeit erst aus, nachdem Sie den Netzschalter ausgeschaltet haben.",
        risk: true,
      }),
    ]);
    const b = kaliteDegerlendir(p).bulgular.find((x) => x.kod === "metinsiz-bolum");
    expect(b?.onem).toBe("dikkat");
    expect(b?.yer).toContain("8. ANBRINGEN DER NADEL");
  });

  it("kısa ama talimatlı bölüm, adımı başlık sanılmış parça ve kapak işaretlenmez", () => {
    const p = paket([
      parca(8, 8, { baslik: "Günlük temizlik", metin: "Günlük temizlik Vardiya sonunda bant yüzeyini nemli bezle silin. Çözücü kullanmayın." }),
      parca(9, 9, { baslik: "15. After adjusting belt tension, tighten lock nuts (H)", metin: "15. After adjusting belt tension, tighten lock nuts (H)" }),
      parca(1, 1, { baslik: "Front matter", metin: "Front matter" }),
    ]);
    expect(kodlar(p)).not.toContain("metinsiz-bolum");
  });

  it("bölümün parçaları birlikte değerlendirilir: devam parçasında talimat varsa işaretlenmez", () => {
    const p = paket([
      parca(3, 3, { baslik: "Riemen", metin: "Riemen WARNUNG : Netzschalter ausschalten." }),
      parca(3, 3, { baslik: "Riemen (part 2)", metin: "Die Riemenabdeckung mit den zwei Schrauben befestigen und den Spuler einstellen." }),
    ]);
    expect(kodlar(p)).not.toContain("metinsiz-bolum");
  });
});

describe("kopyalanmış yordam (Prusa s.49: nozul değiştirme bölümünde temizlik adımları)", () => {
  const adim = "1. Heat the nozzle according to the filament you want to print from and wait until it is hot enough. 2. Push an acupuncture needle into the nozzle from below, between one and two centimetres deep.";
  const parca = (baslik: string, metin: string, s: number) => ({ baslik, sayfaBaslangic: s, sayfaBitis: s, metin, parcaEtiketi: null, risk: true });
  const kopya = (a: string, b: string, m2 = adim) =>
    kaliteDegerlendir({ parcalar: [parca(a, adim, 1), parca(b, m2, 2)], hataKodlari: [] } as unknown as Parameters<typeof kaliteDegerlendir>[0]).bulgular.some((x) => x.kod === "kopya-adim");
  it("başka bölümün adımları aynen geçiyorsa bildirir", () => {
    expect(kopya("9.12. Nozzle cleaning", "9.13. Replacing the nozzle")).toBe(true);
    expect(kopya("9.12.1. Little filament", "9.12.2. No filament")).toBe(false);
    expect(kopya("9.12. Nozzle cleaning", "9.13. Replacing the nozzle", "1. Loosen the grub screw on the heater block with the wrench. 2. Unscrew the old nozzle and put the new one in place.")).toBe(false);
  });
});
