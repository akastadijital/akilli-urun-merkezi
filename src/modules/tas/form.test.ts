import { afterEach, expect, it, vi } from "vitest";
import { firmaCevir, firmaOku, plakaOku, type PlakaSatiri } from "./depo";
import { adresYap, firmaFormu, plakaFormu } from "./form";
import { teklifKur } from "./teklif";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const DOLU = { ad_tr: " Kar  Damarı ", ad_en: "", ad_ar: "", tur: "mermer", yuzey: "cilali", lot: "KD-2041", en: "300", boy: "190,5", kalinlik: "20", stok: "24", fiyat: "78,50" };

it("plaka formu tabloya yazılacak değeri verir; boş fiyat ve çeviri null olur", () => {
  expect(plakaFormu(fd(DOLU))).toEqual({
    tamam: true,
    deger: { name_tr: "Kar Damarı", name_en: null, name_ar: null, kind: "mermer", finish: "cilali", lot: "KD-2041", width_cm: 300, height_cm: 190.5, thickness_mm: 20, stock: 24, m2_cents: 7850, bookmatch: false },
  });
  expect(plakaFormu(fd({ ...DOLU, fiyat: "", kelebek: "evet" }))).toMatchObject({ deger: { m2_cents: null, bookmatch: true } });
});
it("iki türlü okunabilen fiyat ve bozuk değer kaydedilmez", () => {
  for (const kotu of [{ fiyat: "1.250" }, { fiyat: "1,250" }, { fiyat: "0" }, { fiyat: "78,505" }, { fiyat: "abc" }, { en: "" }, { en: "5" }, { boy: "190,55" }, { kalinlik: "0" }, { stok: "2,5" }, { stok: "" }, { lot: "" }, { ad_tr: " " }, { tur: "x" }])
    expect(plakaFormu(fd({ ...DOLU, ...kotu })), JSON.stringify(kotu)).toMatchObject({ tamam: false });
});
it("binlik ayırıcılı yazım her sayı alanında aynı açıklamayla reddedilir", () => {
  for (const kotu of [{ fiyat: "١٬٢٥٠" }, { fiyat: "1.250" }, { en: "1.250" }, { boy: "1,250" }, { kalinlik: "1.000" }, { stok: "1.250" }])
    expect(plakaFormu(fd({ ...DOLU, ...kotu })), JSON.stringify(kotu)).toMatchObject({ tamam: false, neden: expect.stringContaining("Binlik ayırıcı kullanmadan yazın") });
  expect(plakaFormu(fd({ ...DOLU, fiyat: "٧٨٫٥٠", stok: "1250" }))).toMatchObject({ tamam: true, deger: { m2_cents: 7850, stock: 1250 } });
});
it("yayındaki firmanın teklif isteği bir yere gitmeli", () => {
  const f = fd({ ad: "Taş A", para: "USD", yayinda: "evet" });
  expect(firmaFormu(f, { whatsapp: null, eposta: null })).toMatchObject({ tamam: false });
  expect(firmaFormu(f, { whatsapp: null, eposta: "a@b.example" })).toMatchObject({ tamam: true, deger: { published: true } });
});
it("adres lot numarasından çıkar", () => {
  expect(adresYap("KD 2041/A")).toBe("kd-2041-a");
  expect(adresYap("İSCEHİSAR IŞIK")).toBe("iscehisar-isik");
});

const satir = (o: Partial<PlakaSatiri> = {}): PlakaSatiri => ({
  code: "p1", name_tr: "Beyaz", name_en: "White", name_ar: null, kind: "mermer", finish: "cilali", lot: "L1", width_cm: 300, height_cm: 200, thickness_mm: 20, stock: 5, m2_cents: null,
  bookmatch: true, photo_url: "https://x.test/a.webp", photo_small_url: "https://x.test/b.webp", status: "published", ...o,
});
const firma = (p: PlakaSatiri[]) => ({ slug: "tas-a", name: "Taş A", currency: "USD" as const, whatsapp: "905000000000", email: null, stone_slabs: p });

it("fiyatsız plakada teklif hesaplanır, tutar yoktur; satılan plakaya teklif açılmaz", () => {
  const secim = { plaka: "p1", dizilim: "duz" as const, fire: 10, olcu: { m2: 10 } };
  const f = firmaCevir(firma([satir()]));
  expect(f.plakalar[0].ad).toEqual({ tr: "Beyaz", en: "White", ar: "White" });
  expect(teklifKur(f, secim)?.sonuc).toMatchObject({ plaka: 2, tutarSent: null });
  expect(teklifKur(firmaCevir(firma([satir({ status: "archived" })])), secim)).toBeNull();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("veritabanı hatası 'firma yok' sayılmaz; kurulmamış tablo sayılır; örnek firma veritabanına gitmez", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "k");
  const istekler: string[] = [];
  let yanit = () => Response.json(firma([satir()]));
  vi.stubGlobal("fetch", async (u: string | URL) => (istekler.push(decodeURIComponent(String(u))), yanit()));
  expect((await plakaOku("ornek-tas", "kd-2041"))?.plakalar).toHaveLength(1);
  expect(await plakaOku("ornek-tas", "yok")).toBeNull();
  expect(istekler).toEqual([]);
  expect((await firmaOku("tas-a"))?.plakalar[0].id).toBe("p1");
  expect(istekler[0]).toContain("stone_slabs.status=eq.published");
  await plakaOku("tas-a", "p1");
  expect(istekler[1]).toContain("stone_slabs.code=eq.p1");
  yanit = () => Response.json({ code: "PGRST205", message: "yok" }, { status: 404 });
  expect(await firmaOku("tas-b")).toBeNull();
  yanit = () => Response.json({ code: "XX000", message: "çöktü" }, { status: 400 });
  await expect(firmaOku("tas-c")).rejects.toThrow(/okunamadı/);
});
