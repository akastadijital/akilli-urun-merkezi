import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { glbBasligiDenetle, glbDenetle } from "./yukleme";

const ORNEK = new Uint8Array(readFileSync("public/3d/ornek-pk-200.glb"));
const ETIKETLER = ["basinc_sensoru", "kontrol_paneli", "acil_stop", "konveyor", "govde"];

describe("panelden yüklenen GLB denetimi", () => {
  it("hazırlanmış örnek model hatasız geçer; parça etiketleri veritabanıyla karşılaştırılır", async () => {
    const r = await glbDenetle(ORNEK, ETIKETLER);
    expect(r.hatalar).toEqual([]);
    expect(r.ozet?.parcalar.sort()).toEqual([...ETIKETLER].sort());
  });

  it("veritabanında olup modelde olmayan parça hata; parça listesi boşsa karşılaştırma yapılmaz", async () => {
    expect((await glbDenetle(ORNEK, [...ETIKETLER, "isitici"])).hatalar.join(" ")).toMatch(/isitici/);
    expect((await glbDenetle(ORNEK, [])).hatalar).toEqual([]);
  });

  it("GLB olmayan, glTF 1, yarım yüklenmiş ve 5 MB'tan büyük dosya reddedilir", async () => {
    expect(glbBasligiDenetle(new TextEncoder().encode("%PDF-1.7 bu bir pdf, glb değil"))).toMatch(/GLB değil/);
    const s1 = ORNEK.slice();
    new DataView(s1.buffer).setUint32(4, 1, true);
    expect(glbBasligiDenetle(s1)).toMatch(/2\.0/);
    expect(glbBasligiDenetle(ORNEK.slice(0, ORNEK.length - 10))).toMatch(/uzunluk/);
    const buyuk = new Uint8Array(5 * 1024 * 1024 + 1);
    expect((await glbDenetle(buyuk, [])).hatalar.join(" ")).toMatch(/5 MB/);
  });

  it("Khronos doğrulayıcısının bulduğu hata yüklemeyi durdurur (bozuk sınır kutusu)", async () => {
    const json = new TextDecoder().decode(ORNEK);
    // İlk konum dizisinin üst sınırı 0,x: ilk ondalığı değiştirilince dosyadaki köşelerle uyuşmaz (uzunluk aynı kalır).
    const i = json.search(/"max":\[0\.[0-8]/);
    expect(i).toBeGreaterThan(0);
    const bozuk = ORNEK.slice();
    bozuk.set(new TextEncoder().encode('"max":[0.9'), i);
    const r = await glbDenetle(bozuk, ETIKETLER);
    expect(r.hatalar.join(" ")).toMatch(/ACCESSOR_MAX_MISMATCH/);
  });
});
