import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { okunamayanGlifleriOnar, paketGlifleriniOnar } from "./glif-onar";
import { paketUret } from "./isle";
import { denetle, type Paket } from "./paket";
import { pdfSayfalari } from "./pdf-oku";

const X = "�";

describe("okunamayanGlifleriOnar", () => {
  it("içindekiler nokta dizisi tek boşluk olur; satır sonunda boşluk bırakmaz", () => {
    expect(okunamayanGlifleriOnar([`Assembly ${X.repeat(40)} 5`, `Parts Key${X.repeat(30)} 7`, `Index ${X.repeat(9)}\nNext`])).toEqual([
      "Assembly 5",
      "Parts Key 7",
      "Index\nNext",
    ]);
  });

  it("tek '�'lerin hepsi sözcük/rakam sonundaysa nokta olur (madde numarası, cümle sonu)", () => {
    const giris = [`1${X} ALWAYS disconnect the Grinder${X}\n2${X} Plug in`, `LUBRICATE THE BLADE AND PLATE${X}`];
    expect(okunamayanGlifleriOnar(giris)).toEqual(["1. ALWAYS disconnect the Grinder.\n2. Plug in", "LUBRICATE THE BLADE AND PLATE."]);
  });

  it("bir tek '�' bile başka yerdeyse (sözcük içinde, boşluktan sonra) hiçbiri değiştirilmez: tahmin yok", () => {
    const giris = [`1${X} Use`, `Temperature 40${X}C`, `a ${X} b`];
    expect(okunamayanGlifleriOnar(giris)).toEqual(giris);
  });

  it("dizi onarılır ama kuralı bozan tek '�' yerinde kalır", () => {
    expect(okunamayanGlifleriOnar([`Index ${X.repeat(5)} 3`, `40${X}C`])).toEqual(["Index 3", `40${X}C`]);
  });

  it("'�' yoksa aynı dizi döner; iki '�' (dizi sayılmaz) dokunulmaz", () => {
    const temiz = ["Normal text. 1. Step"];
    expect(okunamayanGlifleriOnar(temiz)).toBe(temiz);
    expect(okunamayanGlifleriOnar([`ab${X}${X} c`])).toEqual([`ab${X}${X} c`]);
  });
});

const paket = (o: Partial<Paket> = {}): Paket => ({
  surum: 1,
  firma: { slug: "f", ad: "F" },
  urun: { slug: "u", ad: "U", model: "M" },
  kilavuz: { dil: "en", revizyon: "1", yayinTarihi: "2026-01-01", pdfUrl: "https://x/y.pdf" },
  parcalar: [{ baslik: `CLEANING${X}`, sayfaBaslangic: 1, sayfaBitis: 1, metin: `1${X} Unplug the unit${X}`, parcaEtiketi: null, risk: true }],
  hataKodlari: [{ kod: "E1", anlam: `Motor hot${X}`, sayfa: 1 }],
  ...o,
});

describe("paketGlifleriniOnar", () => {
  it("başlık, metin ve hata kodu anlamı tek kararla onarılır; çözüm alanı yoksa eklenmez", () => {
    const p = paketGlifleriniOnar(paket());
    expect(p.parcalar[0]).toMatchObject({ baslik: "CLEANING.", metin: "1. Unplug the unit.", risk: true });
    expect(p.hataKodlari[0]).toEqual({ kod: "E1", anlam: "Motor hot.", sayfa: 1 });
  });

  it("'�' yoksa aynı nesne döner", () => {
    const p = paket({ hataKodlari: [] , parcalar: [{ baslik: "A", sayfaBaslangic: 1, sayfaBitis: 1, metin: "b", parcaEtiketi: null, risk: false }] });
    expect(paketGlifleriniOnar(p)).toBe(p);
  });
});

describe("gerçek kılavuz: Avantco 177MG (nokta glifi eşlemesiz)", () => {
  it("onarımdan sonra '�' kalmaz; bölüm sayısı, başlangıç sayfaları ve risk işaretleri değişmez", async () => {
    const r = await pdfSayfalari(new Uint8Array(readFileSync("testverisi/gida-avantco-177mg/kilavuz.pdf")));
    expect(r.tamam).toBe(true);
    if (!r.tamam) return;
    const s = paketUret({
      firma: { slug: "f", ad: "F" },
      urun: { slug: "u", ad: "U", model: "M" },
      kilavuz: { dil: "en", revizyon: "1", yayinTarihi: "2026-01-01", pdfUrl: "https://x/y.pdf" },
      sayfalar: r.sayfalar,
    });
    expect(s.paket).toBeDefined();
    const once = s.paket!;
    expect(JSON.stringify(once)).toContain(X);
    const sonra = paketGlifleriniOnar(once);
    expect(JSON.stringify(sonra)).not.toContain(X);
    expect(sonra.parcalar.map((c) => [c.sayfaBaslangic, c.sayfaBitis, c.risk])).toEqual(once.parcalar.map((c) => [c.sayfaBaslangic, c.sayfaBitis, c.risk]));
    expect(sonra.parcalar.map((c) => c.metin).join("\n")).toContain("1. ALWAYS disconnect the Grinder");
    expect(denetle(sonra).hatalar).toEqual([]);
  }, 60_000);
});
