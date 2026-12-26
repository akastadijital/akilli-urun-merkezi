import { describe, expect, it, vi } from "vitest";
import { fotoOku } from "./foto";
import type { LlmProvider } from "./provider";

const gorsel = { tur: "image/jpeg" as const, veri: "/9j/" + "A".repeat(200) };
const oku = (o: object | string) =>
  fotoOku(gorsel, "pl", { name: "s", complete: async () => (typeof o === "string" ? o : JSON.stringify(o)) } as LlmProvider);
const tam = { codes: [{ text: "E-12", certain: true }], display_text: "BANT", display_text_certain: true, seen: "Świeci czerwona lampka", problem: "none" };

describe("fotoğraftan okuma: yalnızca kesin okunan", () => {
  it("kesin okunan kod, yazı ve gözlem döner", async () => {
    expect(await oku(tam)).toEqual({ yeterli: true, kodlar: ["E-12"], ekran: "BANT", gorulen: "Świeci czerwona lampka" });
  });

  it("tek bir kod bile şüpheliyse hiçbir içerik dönmez", async () => {
    const r = await oku({ ...tam, codes: [{ text: "E-12", certain: true }, { text: "E-1B", certain: false }] });
    expect(r).toEqual({ yeterli: false, sorun: "blurry", kodlar: [], ekran: "", gorulen: "" });
  });

  it("biçime uymayan şüpheli okuma da şüphedir; gözlemdeki sayı/kod gösterilmez (güvenlik denetçisi, O4)", async () => {
    expect(await oku({ ...tam, codes: [{ text: "E-12", certain: true }, { text: "E-1?", certain: false }] })).toMatchObject({ yeterli: false, kodlar: [] });
    expect(await oku({ ...tam, seen: "Na ekranie E-13" })).toMatchObject({ yeterli: true, gorulen: "" });
  });

  it.each(["blurry", "dark", "glare", "far", "cut", "unrelated"])("sorun %s: kod kesin denmişse bile gösterilmez", async (problem) => {
    expect(await oku({ ...tam, problem })).toEqual({ yeterli: false, sorun: problem, kodlar: [], ekran: "", gorulen: "" });
  });

  it("kesin olmayan ekran yazısı atılır, kod kalır; hiçbir şey görünmüyorsa yetersiz", async () => {
    expect(await oku({ ...tam, display_text_certain: false })).toMatchObject({ yeterli: true, ekran: "" });
    expect(await oku({ codes: [], display_text: "", display_text_certain: true, seen: "", problem: "none" })).toMatchObject({ yeterli: false, sorun: "unrelated" });
  });

  it("bozuk çıktı, hata ya da sağlayıcı yokluğu: null", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await oku("okunamadı")).toBeNull();
    expect(await fotoOku(gorsel, "tr", null)).toBeNull();
    expect(await fotoOku(gorsel, "tr", { name: "s", complete: async () => Promise.reject(new Error("ağ")) } as LlmProvider)).toBeNull();
  });

  describe("parça: yalnızca ürünün listesinden, kesinse", () => {
    const parcalar = [
      { tag: "basinc_sensoru", ad: "Pressure sensor", no: "200-PS-01" },
      { tag: "motor", ad: "Motor", no: "M 40/2.5" },
      { tag: "sol_sensor", ad: "Sensör", no: null },
      { tag: "sag_sensor", ad: "sensör", no: "12" },
    ];
    const okuma = (o: object, liste = parcalar) =>
      fotoOku(gorsel, "tr", { name: "s", complete: async () => JSON.stringify({ codes: [], display_text: "", display_text_certain: true, seen: "", problem: "none", label_text: "", label_text_certain: true, part: "none", part_certain: false, abnormal: false, ...o }) } as LlmProvider, liste);
    const parca = async (o: object, liste?: typeof parcalar) => (await okuma(o, liste))?.parca?.tag ?? null;
    it("şüphesiz görünüş seçilir; şüphe varsa ya da listede yoksa seçilmez", async () => {
      expect(await parca({ part: "P1", part_certain: true })).toBe("basinc_sensoru");
      expect(await parca({ part: "P1", part_certain: false })).toBeNull();
      expect(await parca({ part: "P9", part_certain: true })).toBeNull();
      expect(await parca({ part: "none", part_certain: true })).toBeNull();
    });
    it("aynı adlı iki parça görünüşten ayırt edilemez", async () => {
      expect(await parca({ part: "P3", part_certain: true })).toBeNull();
    });
    // Etiketin tamamı okunur: numaradan sonra değer, seri numarası ya da başka satır gelir (canlı deneme 2026-12-24).
    const GERCEK_ETIKET = [
      "PRESSURE SENSOR P/N 200-PS-01 0–10 bar 24 V DC IP65",
      "PRESSURE SENSOR | P/N 200-PS-01 | 0–10 bar | 24 V DC IP65",
      "PRESSURE SENSOR\nP/N 200-PS-01\n0–10 bar\n24 V DC",
      "200-PS-01 0...10 bar",
      "200-PS-01 0,5…16 bar",
      "200-PS-01 DC 24 V",
      "200-PS-01 S/N 48213",
      "200-PS-01 SN: 48213",
      "200-PS-01 | -50…+250 °C",
      "200-PS-01 | -20 °C",
      "200-PS-01 | P: 0–10 bar | U = 24 V",
      "200-PS-01 | G1/4 | IP 65",
      "200-PS-01 | CE",
      "PART NO.200-PS-01",
    ];
    it("etiketteki numara görünüşten önce gelir ve tam eşleşmelidir", async () => {
      expect(await parca({ label_text: "PN: 200-ps-01 24V DC", part: "P2", part_certain: true })).toBe("basinc_sensoru");
      expect(await parca({ label_text: "M 40/2.5" })).toBe("motor");
      for (const label_text of ["Part No. 200-PS-01", "Art.-Nr. 200-PS-01", "200-PS-01. Made in EU", "200-PS-01 CE", "200‑PS‑01 24V IP65", "200 - PS - 01", ...GERCEK_ETIKET]) expect(await parca({ label_text }), label_text).toBe("basinc_sensoru");
      for (const label_text of ["200-PS-012", "1200-PS-01", "A-200-PS-01", "200-PS-01-B", "200-PS-01–B", "200-PS-01 B", "200-PS-01 - B", "200-PS-01 (B)", "200-PS-01 / 02", "200-PS-01-B | 0–16 bar", "200-PS-01 B 0–16 bar", "200-PS-01 2", "200-PS-01 10 B", "200-PS-01 DC", "200-PS-01 SN", "200-PS-01-\nB", "200-PS-01- | B", "200-PS-01/ | 02", "AB- | 200-PS-01", "200-PS-01 | B", "200-PS-01\nB", "200-PS-01 | (B) | 24 V", "200-PS-01 | B 0–16 bar", "200-PS-01 | 02", "200-PS-01 | -B", "200-PS-01\n-B", "200-PS-01 | /02", "200-PS-01 | -02 0–16 bar", "200-PS-01 | /02 24V", "200-PS-01 | -012", "200-PS-01 | -05A", "200-PS-01 | - B 24 V", "200-PS-01 | B2 0–16 bar", "200-PS-01 2A", "200-PS-01 4C", "X.200-PS-01", "340-PT-77 | 0–25 bar", "M 40/2.55", "M 40/245", "12"]) expect(await parca({ label_text }), label_text).toBeNull();
      expect(await parca({ label_text: "200-PS-01", label_text_certain: false })).toBeNull();
      expect(await parca({ label_text: "200-PS-01 / M 40/2.5", part: "P1", part_certain: true })).toBeNull();
    });
    it("satırlar birleşince listedeki başka bir numara çıkıyorsa hiçbiri seçilmez", async () => {
      const liste = [...parcalar, { tag: "uzun_sensor", ad: "Uzun sensör", no: "200-PS-01 LANG" }];
      expect(await parca({ label_text: "200-PS-01 | LANG" }, liste)).toBeNull();
      expect(await parca({ label_text: "200-PS-01 | 24 V" }, liste)).toBe("basinc_sensoru");
    });
    it("etiketteki numara tutmuyorsa görünüşten de seçilmez; birimli değer numara sayılmaz", async () => {
      const gorunus = { part: "P1", part_certain: true };
      for (const label_text of ["200-PS-01-B", "200-PS-01 B", "200-PS-01A", "200-PS-02", "200 PS 02", "6ES7-214", "S/N 48213"]) {
        expect(await parca({ ...gorunus, label_text }), label_text).toBeNull();
        expect(await parca({ ...gorunus, label_text, label_text_certain: false }), label_text).toBeNull();
      }
      for (const label_text of ["", "220-240V 50/60Hz IP65", "24 VDC, 0,5 A", "Örnek Makine"]) expect(await parca({ ...gorunus, label_text }), label_text).toBe("basinc_sensoru");
    });
    it("birimli değere benzeyen ek (10234-01A) numarayı tutmuyor sayılır", async () => {
      const liste = [{ tag: "conta", ad: "Conta", no: "10234-01" }, { tag: "yay", ad: "Yay", no: "1234-01" }];
      for (const label_text of ["10234-01A", "10234-01 V", "12345W"]) expect(await parca({ part: "P1", part_certain: true, label_text }, liste), label_text).toBeNull();
      expect(await parca({ part: "P2", part_certain: true, label_text: "1234-01A" }, liste)).toBeNull();
      expect(await parca({ label_text: "10234-01" }, liste)).toBe("conta");
    });
    it("hasar ya da yanan lamba gözlemi parça tanınsa da kalır; olağan parçada gözlem soru olmaz", async () => {
      const seen = "Kablosu kopuk, çıplak tel görünüyor";
      expect(await okuma({ part: "P1", part_certain: true, seen, abnormal: true })).toMatchObject({ parca: { tag: "basinc_sensoru" }, gorulen: seen });
      expect(await okuma({ part: "P1", part_certain: true, seen, abnormal: undefined })).toMatchObject({ gorulen: seen });
      expect(await okuma({ part: "P1", part_certain: true, seen: "Bir sensör görünüyor" })).toMatchObject({ gorulen: "" });
      expect(await okuma({ seen: "Bir sensör görünüyor" })).toMatchObject({ gorulen: "Bir sensör görünüyor" });
    });
    it("LLM'e giden liste 100 parçayla sınırlı, ad ve numara bütün listede tek olmalı", async () => {
      const cok = Array.from({ length: 120 }, (_, i) => ({ tag: `p${i}`, ad: `Parça ${i === 119 ? 0 : i}`, no: `100-AB-${i === 118 ? 1 : i}` }));
      expect(await parca({ part: "P1", part_certain: true }, cok)).toBeNull();
      expect(await parca({ label_text: "100-AB-1" }, cok)).toBeNull();
      expect(await parca({ part: "P3", part_certain: true }, cok)).toBe("p2");
    });
    it("fotoğraf yetersizse parça da gösterilmez", async () => {
      expect(await parca({ part: "P1", part_certain: true, problem: "blurry" })).toBeNull();
      expect(await parca({ part: "P1", part_certain: true, codes: [{ text: "E-1?", certain: false }] })).toBeNull();
    });
    it("liste veri olarak gider, seçenekler listeyle sınırlıdır; liste yoksa parça hiç sorulmaz", async () => {
      const complete = vi.fn<LlmProvider["complete"]>(async () => JSON.stringify(tam));
      await fotoOku(gorsel, "tr", { name: "s", complete } as LlmProvider, parcalar);
      const istek = complete.mock.calls[0][0];
      expect(istek.user).toContain('{"id":"P1","name":"Pressure sensor"}');
      expect((istek.sema!.properties as { part: { enum: string[] } }).part.enum).toEqual(["none", "P1", "P2", "P3", "P4"]);
      await fotoOku(gorsel, "tr", { name: "s", complete } as LlmProvider);
      expect(complete.mock.calls[1][0].sema!.properties).not.toHaveProperty("part");
      expect(complete.mock.calls[1][0].system).not.toContain("parts of this machine");
    });
  });

  describe("benzer parçalar: seçimi kullanıcı yapar", () => {
    const adaylar = [
      { tag: "a", ad: "Sensör A", no: "200-PS-01", resim: "data:a" },
      { tag: "b", ad: "Sensör B", no: "200-PS-02", resim: "data:b" },
      { tag: "c", ad: "Kapak", no: null, resim: "data:c" },
      { tag: "d", ad: "Motor", no: "M 40/2.5", resim: "data:d" },
    ];
    const complete = vi.fn<LlmProvider["complete"]>();
    const oku4 = (o: object, liste = adaylar) => {
      complete.mockResolvedValueOnce(JSON.stringify({ codes: [], display_text: "", display_text_certain: true, seen: "", problem: "none", label_text: "", label_text_certain: true, subject: "part", abnormal: false, ...o }));
      return fotoOku(gorsel, "tr", { name: "s", complete } as LlmProvider, liste.map(({ tag, ad, no }) => ({ tag, ad, no })), Promise.resolve(liste));
    };
    const etiketler = async (o: object, liste?: typeof adaylar) => (await oku4(o, liste))?.adaylar?.map((a) => a.tag);
    it("numara okunamadıysa en çok üç aday; LLM emin dese de görünüşten parça seçilmez", async () => {
      const r = await oku4({ part: "P1", part_certain: true });
      expect(r).toMatchObject({ yeterli: true, adaylar: [{ tag: "a" }, { tag: "b" }, { tag: "c" }] });
      expect(r).not.toHaveProperty("parca");
      const istek = complete.mock.lastCall![0];
      expect(istek.sema!.properties).toHaveProperty("subject");
    });
    it("tanıma çalışmadıysa (boş liste) eski yol: şüphesiz görünüş", async () => {
      complete.mockResolvedValueOnce(JSON.stringify({ codes: [], display_text: "", display_text_certain: true, seen: "", problem: "none", label_text: "", label_text_certain: true, part: "P1", part_certain: true, subject: "part", abnormal: false }));
      const r = await fotoOku(gorsel, "tr", { name: "s", complete } as LlmProvider, adaylar, Promise.resolve([]));
      expect(r).toMatchObject({ yeterli: true, parca: { tag: "a" } });
      expect(r).not.toHaveProperty("adaylar");
    });
    it("LLM 'ilgisiz' ya da 'uzak' dese de ortadaki parçaya öneri çıkar, gözlem gösterilmez; bulanık, ekran ve başka şeyde çıkmaz", async () => {
      expect(await etiketler({ problem: "unrelated" })).toEqual(["a", "b", "c"]);
      complete.mockResolvedValueOnce(JSON.stringify({ codes: [], display_text: "", display_text_certain: true, seen: "Bir somun görünüyor", problem: "far", label_text: "", label_text_certain: true, part: "none", part_certain: false, subject: "part", abnormal: true }));
      expect(await fotoOku(gorsel, "tr", { name: "s", complete } as LlmProvider, adaylar, Promise.resolve(adaylar))).toMatchObject({ yeterli: true, gorulen: "" });
      for (const o of [{ problem: "blurry" }, { problem: "dark" }, { subject: "display" }, { subject: "other", problem: "unrelated" }]) expect(await etiketler(o)).toBeUndefined();
    });
    it("kesin okunmayan numara aday düşürmez; etikette geçen kısa numara çelişki sayılmaz", async () => {
      expect(await etiketler({ label_text: "200-PS-09", label_text_certain: false })).toEqual(["a", "b", "c"]);
      const kisa = [{ tag: "k", ad: "Kapak", no: "A-12", resim: "data:k" }];
      expect(await etiketler({ label_text: "A-12" }, kisa)).toEqual(["k"]);
      expect(await etiketler({ label_text: "B-77" }, kisa)).toBeUndefined();
    });
    it("numara tek parçayı buluyorsa aday sorulmaz", async () => {
      const r = await oku4({ label_text: "P/N 200-PS-02" });
      expect(r).toMatchObject({ parca: { tag: "b" } });
      expect(r).not.toHaveProperty("adaylar");
    });
    it("okunan numara adayı tutmuyorsa o aday düşer; numarası bilinmeyen kalır, kimse kalmazsa numara yabancıdır", async () => {
      expect(await etiketler({ label_text: "200-PS-09" })).toEqual(["c"]);
      expect(await etiketler({ label_text: "24 V DC IP65" })).toEqual(["a", "b", "c"]);
      const r = await oku4({ label_text: "200-PS-09" }, adaylar.filter((a) => a.no));
      expect(r).toMatchObject({ yeterli: true, numaraYabanci: true });
      expect(r).not.toHaveProperty("adaylar");
    });
    it("ekran, makinenin tamamı, bulanık ya da ilgisiz fotoğrafta aday gösterilmez", async () => {
      expect(await etiketler({ subject: "machine", seen: "Bir makine" })).toBeUndefined();
      expect(await etiketler({ codes: [{ text: "E-12", certain: true }] })).toBeUndefined();
      expect(await etiketler({ display_text: "HAZIR" })).toBeUndefined();
      for (const problem of ["blurry", "dark", "unrelated"]) expect(await oku4({ problem, ...(problem === "unrelated" ? { subject: "other" } : {}) }), problem).toEqual({ yeterli: false, sorun: problem, kodlar: [], ekran: "", gorulen: "" });
    });
    it("hasar gözlemi adaylarla birlikte kalır", async () => {
      expect(await oku4({ seen: "Kablosu kopuk", abnormal: true })).toMatchObject({ gorulen: "Kablosu kopuk", adaylar: [{ tag: "a" }, {}, {}] });
      expect(await oku4({ seen: "Bir sensör görünüyor" })).toMatchObject({ gorulen: "" });
    });
  });

  it("fotoğraf sağlayıcıya görsel olarak gider, önbellek dışıdır (istem metni sabit)", async () => {
    const complete = vi.fn<LlmProvider["complete"]>(async () => JSON.stringify(tam));
    await fotoOku(gorsel, "pl", { name: "s", complete } as LlmProvider);
    expect(complete.mock.calls[0][0]).toMatchObject({ gorsel });
  });
});
