import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { Paket } from "@/lib/manual/paket";
import {
  YEDEK_BICIMI,
  YEDEK_SURUMU,
  adresleriCevir,
  asilOnay,
  kilavuzSirasi,
  yedekDenetle,
  yedekDosyaAdi,
  type Yedek,
  type YedekKilavuz,
} from "./bicim";
import { zipAc } from "./ice-aktar";

const paket = (dil: "tr" | "en", revizyon: string, tarih: string): Paket => ({
  surum: 1,
  firma: { slug: "f", ad: "F" },
  urun: { slug: "u", ad: "U", model: "M" },
  kilavuz: { dil, revizyon, yayinTarihi: tarih, pdfUrl: "https://x/y.pdf" },
  parcalar: [{ baslik: "B", sayfaBaslangic: 1, sayfaBitis: 1, metin: "m", parcaEtiketi: null, risk: false }],
  hataKodlari: [],
});
const kil = (durum: YedekKilavuz["durum"], dil: "tr" | "en", rev: string, tarih: string): YedekKilavuz => ({
  durum,
  onay: durum === "draft" ? null : { onaylayan: "A", not: null, tarih: "2026-01-01T00:00:00Z" },
  paket: paket(dil, rev, tarih),
});
const yedek = (): Yedek => ({
  bicim: YEDEK_BICIMI,
  surum: YEDEK_SURUMU,
  olusturma: "2026-12-08T00:00:00Z",
  yayinOnek: "https://a.supabase.co/storage/v1/object/public/yayin/",
  firmalar: [
    {
      slug: "f",
      ad: "F",
      logo: null,
      whatsapp: null,
      eposta: null,
      alanAdi: null,
      urunler: [
        {
          slug: "u",
          ad: "U",
          model: "M",
          seriAraligi: null,
          gorsel: null,
          model3d: null,
          durum: "published",
          parcalar: [],
          varliklar3d: [],
          kilavuzlar: [kil("published", "tr", "r1", "2026-01-01")],
        },
      ],
    },
  ],
  taslaklar: [],
  dosyalar: [{ yol: "f/0123456789ab-k.pdf", kovalar: ["kaynak", "yayin"], tip: "application/pdf", boyut: 3 }],
});

describe("yedekDenetle", () => {
  it("geçerli yedeği kabul eder", () => {
    expect(yedekDenetle(yedek()).hatalar).toEqual([]);
  });
  it("başka dosyayı ve yeni sürümü reddeder", () => {
    expect(yedekDenetle({ a: 1 }).yedek).toBeNull();
    expect(yedekDenetle({ ...yedek(), surum: 99 }).hatalar[0]).toMatch(/desteklenmiyor/);
  });
  it("onaysız yayınlanmış kılavuzu reddeder", () => {
    const y = yedek();
    y.firmalar[0].urunler[0].kilavuzlar[0].onay = null;
    expect(yedekDenetle(y).hatalar.join()).toMatch(/onay kaydı yok/);
  });
  it("yol gezintisi (../) ve izinsiz tür içeren dosyayı reddeder", () => {
    for (const d of [
      { yol: "../x/0123456789ab-k.pdf", kovalar: ["yayin"], tip: "application/pdf", boyut: 1 },
      { yol: "f/0123456789ab-k.exe", kovalar: ["yayin"], tip: "application/x-msdownload", boyut: 1 },
      { yol: "f/0123456789ab-k.pdf", kovalar: ["baska"], tip: "application/pdf", boyut: 1 },
    ]) {
      const y = { ...yedek(), dosyalar: [d] };
      expect(yedekDenetle(y).hatalar.join()).toMatch(/Geçersiz dosya/);
    }
  });
  it("geçersiz slug'ı reddeder", () => {
    const y = yedek();
    y.firmalar[0].slug = "Büyük Harf";
    expect(yedekDenetle(y).yedek).toBeNull();
  });
});

describe("adresleriCevir", () => {
  it("kaynak önekini hedefle değiştirir, öneki aynıysa dokunmaz", () => {
    const m = '{"a":"https://a/p/yayin/x.pdf","b":"https://a/p/yayin/y.png","c":"https://baska/z"}';
    expect(adresleriCevir(m, "https://a/p/yayin/", "https://b/p/yayin/")).toBe(
      '{"a":"https://b/p/yayin/x.pdf","b":"https://b/p/yayin/y.png","c":"https://baska/z"}',
    );
    expect(adresleriCevir(m, "https://a/p/yayin/", "https://a/p/yayin/")).toBe(m);
  });
});

describe("kilavuzSirasi", () => {
  const bos = new Map();
  const sirali = (k: YedekKilavuz[], h = bos) =>
    kilavuzSirasi(k, h).map((a) => `${a.kilavuz.paket.kilavuz.revizyon}:${a.yol}`);
  it("eskiler önce, en yeni yayınlanacak sonda", () => {
    expect(
      sirali([
        kil("published", "tr", "r2", "2026-06-01"),
        kil("superseded", "tr", "r1", "2026-01-01"),
        kil("draft", "tr", "r3", "2026-09-01"),
      ]),
    ).toEqual(["r3:taslak", "r1:eski", "r2:yayinla"]);
  });
  it("aynı dilde iki yayınlı varsa yalnızca en yenisi yayınlanır", () => {
    expect(sirali([kil("published", "tr", "r1", "2026-01-01"), kil("published", "tr", "r2", "2026-06-01")])).toEqual([
      "r1:eski",
      "r2:yayinla",
    ]);
  });
  it("hedefte daha yeni (ya da aynı tarihli) başka revizyon yayındaysa eski sürüm geri gelmez", () => {
    const h = new Map([["tr", { revizyon: "r9", tarih: "2026-12-01" }]]);
    expect(sirali([kil("published", "tr", "r2", "2026-06-01")], h)).toEqual(["r2:eski"]);
    const ayni = new Map([["tr", { revizyon: "r9", tarih: "2026-06-01" }]]);
    expect(sirali([kil("published", "tr", "r2", "2026-06-01")], ayni)).toEqual(["r2:eski"]);
  });
  it("hedefteki yayın daha eskiyse yedektekiyle değişir; diller birbirini etkilemez", () => {
    const h = new Map([["tr", { revizyon: "r0", tarih: "2025-01-01" }]]);
    expect(sirali([kil("published", "tr", "r2", "2026-06-01"), kil("published", "en", "r1", "2026-01-01")], h)).toEqual(
      ["r1:yayinla", "r2:yayinla"],
    );
  });
  it("hedefte aynı revizyon yayındaysa yeniden yayınlama yoluna girer (yükleyici onu zaten 'var' sayar)", () => {
    const h = new Map([["tr", { revizyon: "r2", tarih: "2026-06-01" }]]);
    expect(sirali([kil("published", "tr", "r2", "2026-06-01")], h)).toEqual(["r2:yayinla"]);
  });
});

describe("kilavuzSirasi: çeviriler", () => {
  const cev = (durum: YedekKilavuz["durum"], dil: string, rev: string, tarih: string) => {
    const k = kil(durum, dil as "tr", rev, tarih);
    k.paket.kilavuz = { ...k.paket.kilavuz, kaynakDil: "tr", kaynakRevizyon: "r1" };
    return k;
  };
  const sirali = (k: YedekKilavuz[], h = new Map()) => kilavuzSirasi(k, h).map((a) => `${a.kilavuz.paket.kilavuz.dil}:${a.yol}`);
  it("özgün kılavuz çevirisinden önce gelir (veritabanı kaynağı arar)", () => {
    expect(sirali([cev("draft", "fr", "r1", "2026-01-01"), cev("published", "ar", "r1", "2026-01-01"), kil("published", "tr", "r1", "2026-06-01")])).toEqual([
      "tr:yayinla", "fr:taslak", "ar:yayinla",
    ]);
  });
  it("kaynağı eski yoluna düşen çeviri yayınlanmaz", () => {
    const h = new Map([["tr", { revizyon: "r9", tarih: "2026-12-01" }]]);
    expect(sirali([cev("published", "fr", "r1", "2026-06-02"), kil("published", "tr", "r1", "2026-06-01")], h)).toEqual(["tr:eski", "fr:eski"]);
  });
});

describe("asilOnay / yedekDosyaAdi", () => {
  it("tarih ve not aynen kalır; eski yedekteki izden asıl tarih okunur", () => {
    expect(asilOnay({ onaylayan: "A", not: "tamam", tarih: "2026-12-08" })).toEqual({ tarih: "2026-12-08", not: "tamam" });
    const iz = (t: string) => `[yedekten geri yüklendi; asıl onay: ${t}]`;
    expect(asilOnay({ onaylayan: "A", not: `tamam ${iz("2026-12-01")} ${iz("2026-12-05")}`, tarih: "2026-12-08" })).toEqual({ tarih: "2026-12-01", not: "tamam" });
    expect(asilOnay({ onaylayan: "A", not: iz("bozuk"), tarih: "2026-12-08" })).toEqual({ tarih: "2026-12-08", not: null });
  });
  it("bağlantı onayının kanıtı geri yüklemede kaybolmaz, ikinci yedekte de durur", () => {
    const bir = asilOnay({ onaylayan: "A", not: "Uygundur", tarih: "2026-12-08", baglanti: true });
    expect(bir.not).toBe("Kanıt: üretici onay bağlantısı (yedekteki bilgiye göre; kaydı kaynak ortamda, burada doğrulanamaz). Uygundur");
    expect(asilOnay({ onaylayan: "A", ...bir })).toEqual(bir);
  });
  it("dosya adı tarih-saat taşır", () => {
    expect(yedekDosyaAdi(new Date("2026-12-08T14:05:00Z"))).toBe("urun-merkezi-yedek-2026-12-08-1405.zip");
  });
});

describe("zipAc", () => {
  const enc = (s: string) => new TextEncoder().encode(s);
  it("yedek.json ve dosyaları okur", () => {
    const zip = zipSync({
      "yedek.json": enc("{}"),
      "dosyalar/f/0123456789ab-k.pdf": enc("PDF"),
      "baska.txt": enc("x"),
    });
    const s = zipAc(zip);
    expect(s.ok).toBe(true);
    if (s.ok) {
      expect(s.json).toBe("{}");
      expect([...s.dosyalar.keys()]).toEqual(["f/0123456789ab-k.pdf"]);
    }
  });
  it("yedek.json yoksa ve zip değilse Türkçe neden verir", () => {
    expect(zipAc(zipSync({ "a.txt": enc("x") }))).toEqual({
      ok: false,
      neden: expect.stringMatching(/yedek\.json yok/),
    });
    expect(zipAc(enc("zip değil"))).toEqual({ ok: false, neden: expect.stringMatching(/geçerli bir zip/) });
  });
});
