// Kapalı sınav seti (test-sorulari-kapali.*): yalnız PDF'ten yazıldı, geliştirmede açılmaz. Bu test biçimi ve kılavuza
// uygunluğu denetler; düşerse yalnız dosya ve sıra numarası yazar, soru metni görünmez (set görülmemiş kalsın).
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { anahtarEksik } from "../../../scripts/ai/secim";

type Soru = {
  soru: string;
  beklenenSayfa: number | null;
  anahtar: string[];
  handoff: boolean;
  risk: boolean;
  beklenenUyari?: { sayfa: number; metin: string }[][];
  dogruCevap: string;
};
const birlesik = (t: string) => (t.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join("");
const dosyalar = globSync("musteriler/*/*/islenmis/test-sorulari-kapali.*.json");

describe("kapalı sınav seti", () => {
  it("sekiz kılavuzun da seti var", () => expect(dosyalar.length).toBe(8));
  it.each(dosyalar)("%s: etiketler tutarlı, uyarı cümleleri kılavuzda", (f) => {
    const dil = /\.([a-z]{2})\.json$/.exec(f)![1];
    const paket = JSON.parse(readFileSync(join(f, "..", `paket.${dil}.json`), "utf8"));
    const metin = birlesik(paket.parcalar.map((c: { metin: string }) => c.metin).join("\n"));
    const kusur: string[] = [];
    (JSON.parse(readFileSync(f, "utf8")) as Soru[]).forEach((s, i) => {
      if (!s.soru?.trim() || !s.dogruCevap?.trim()) kusur.push(`${i}: boş alan`);
      if (s.handoff !== (s.beklenenSayfa === null)) kusur.push(`${i}: sayfa/aktarma çelişkisi`);
      if (s.risk !== !!s.beklenenUyari?.length) kusur.push(`${i}: risk/uyarı çelişkisi`);
      for (const u of (s.beklenenUyari ?? []).flat()) if (!metin.includes(birlesik(u.metin))) kusur.push(`${i}: uyarı kılavuzda yok (s.${u.sayfa})`);
    });
    expect(kusur).toEqual([]);
  });
});

describe("anahtar değer karşılaştırması", () => {
  it("kesirli inç yazımı ondalık değerle eş sayılır, başka kesir sayılmaz", () => {
    for (const c of ["tighten 1½ turns", "1 1/2 turns", "1-1/2 inch", "1.5 turns", "1,5 Umdrehungen"]) expect(anahtarEksik(["1.5"], c), c).toEqual([]);
    for (const c of ["2¼ inch", "1 turn", "1/2 turn", "11/2"]) expect(anahtarEksik(["1.5"], c), c).toEqual(["1.5"]);
    expect(anahtarEksik(["16"], "1/16 inch")).toEqual([]);
  });
});
