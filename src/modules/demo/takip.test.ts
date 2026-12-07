import { describe, expect, it } from "vitest";
import { TAKIP_BASLIK, takipSatiri } from "./tanim";
import {
  asamaGuncelle,
  csvSatirAyristir,
  demoFirmasi,
  donusum,
  kuyruk,
  takipOku,
  takipYaz,
  whatsappPaylasim,
  type TakipSatiri,
} from "./takip";

const satir = (firma: string, tarih: string, asama = "demo_hazir"): TakipSatiri => ({
  tarih,
  firma: `${firma} A.Ş.`,
  yetkili: "",
  kanal: "whatsapp",
  asama,
  demo_url: `https://site.com/demo/${firma}/model-1`,
  sonraki_adim: "satış bloğunda gönder",
  sorumlu: "pucrix",
});

describe("CSV", () => {
  it("tırnaklı alan, kaçış ve boş alan; yazma-okuma gidiş-dönüş", () => {
    expect(csvSatirAyristir('a,"B, C",,"x ""y"""')).toEqual(["a", "B, C", "", 'x "y"']);
    const s = [{ ...satir("a", "2026-12-01"), firma: 'A, "B" Ltd.' }];
    expect(takipOku(takipYaz(s))).toEqual(s);
  });

  it("tanim.takipSatiri ile yazılan satırı okur", () => {
    const t = takipSatiri(
      { firma: { slug: "a", ad: "A, B Ltd.", web: "https://a.com" }, yetkili: null, olusturma: "2026-12-01" },
      "https://x/demo/a/b",
      "pucrix",
    );
    expect(takipOku(`${TAKIP_BASLIK}\n${t}\n`)[0]).toMatchObject({ firma: "A, B Ltd.", asama: "demo_hazir", demo_url: "https://x/demo/a/b" });
  });

  it("başlık ya da sütun sayısı yanlışsa durur", () => {
    expect(() => takipOku("x,y\n")).toThrow(/başlığı/);
    expect(() => takipOku(`${TAKIP_BASLIK}\na,b\n`)).toThrow(/2\. satır 2 sütun/);
  });

  it("demo_url'den firma", () => {
    expect(demoFirmasi("https://site.com/demo/ornek-makine/pk-200")).toBe("ornek-makine");
    expect(demoFirmasi("https://site.com/p/pk-200")).toBeNull();
    expect(demoFirmasi("")).toBeNull();
  });
});

describe("kuyruk", () => {
  const satirlar = [
    satir("c", "2026-12-03"),
    satir("a", "2026-12-01"),
    satir("b", "2026-12-02", "gonderildi"),
    satir("d", "2026-12-02"),
    satir("e", "2026-12-04"),
    { ...satir("crm", "2026-11-01"), demo_url: "" },
  ];
  const demolar = new Map([
    ["a", "2026-12-31"],
    ["b", "2026-12-31"],
    ["c", "2026-12-31"],
    ["d", "2026-12-09"], // 3 günden az kaldı
  ]);

  it("yalnızca hazır, dosyası olan, süresi yetecek demolar; en eski önce; adet sınırı", () => {
    expect(kuyruk(satirlar, demolar, "2026-12-07").map((o) => o.firmaSlug)).toEqual(["a", "c"]);
    expect(kuyruk(satirlar, demolar, "2026-12-07", 1).map((o) => o.firmaSlug)).toEqual(["a"]);
    expect(kuyruk(satirlar, demolar, "2026-12-05").map((o) => o.firmaSlug)).toEqual(["a", "d", "c"]);
  });

  it("WhatsApp bağlantısı numarasız", () => {
    expect(whatsappPaylasim("Merhaba, link: https://x?a=1&b")).toBe("https://wa.me/?text=Merhaba%2C%20link%3A%20https%3A%2F%2Fx%3Fa%3D1%26b");
  });
});

describe("aşama", () => {
  const s = [satir("a", "2026-12-01"), satir("b", "2026-12-01", "gorusme")];

  it("ilerletir: tarih bugün, sonraki adım aşamaya göre; kanal ve not", () => {
    const g = asamaGuncelle(s, "a", "gonderildi", "2026-12-07", { kanal: "linkedin" });
    expect(g[0]).toMatchObject({ tarih: "2026-12-07", asama: "gonderildi", kanal: "linkedin", sonraki_adim: "2026-12-10: yanıt yoksa bir kez hatırlat" });
    expect(s[0].asama).toBe("demo_hazir"); // girdi değişmez
    expect(asamaGuncelle(s, "b", "pilot", "2026-12-07", { not: "teklif imzada" })[1].sonraki_adim).toBe("teklif imzada");
  });

  it("geri adım yok; her aşamadan kapanır; olmayan firma hata", () => {
    expect(() => asamaGuncelle(s, "b", "gonderildi", "2026-12-07")).toThrow(/geri adım/);
    expect(() => asamaGuncelle(s, "b", "gorusme", "2026-12-07")).toThrow(/zaten "gorusme"/);
    expect(asamaGuncelle(s, "b", "kapandi", "2026-12-07")[1].asama).toBe("kapandi");
    expect(() => asamaGuncelle(s, "yok", "gonderildi", "2026-12-07")).toThrow(/demosu yok/);
  });

  it("dönüşüm: gönderilen → görüşme → pilot", () => {
    const d = donusum([
      satir("a", "x", "demo_hazir"),
      satir("b", "x", "gonderildi"),
      satir("c", "x", "gonderildi"),
      satir("d", "x", "gorusme"),
      satir("e", "x", "pilot"),
      satir("f", "x", "kapandi"),
    ]);
    expect(d).toMatchObject({ gonderilen: 4, gorusmeOrani: 50, pilotOrani: 50 });
    expect(donusum([]).gorusmeOrani).toBeNull();
  });
});
