import { describe, expect, it } from "vitest";
import type { UrunTaslagi } from "@/modules/kurulum/taslak";
import { ara } from "./ara";
import { dusenCeviriler, isListesi, teslimdenSonra, teslimIcerigi, type IsFirmasi, type IsKilavuzu, type IsUrunu } from "./liste";
import { teslimListesi } from "./teslim-listesi";
import { isVerisiEsle, type Ham } from "./veri";

const SIMDI = new Date("2026-12-30T12:00:00Z");
const once = (gun: number) => new Date(SIMDI.getTime() - gun * 86_400_000).toISOString();
const kil = (o: Partial<IsKilavuzu> = {}): IsKilavuzu => ({ dil: "tr", revizyon: "r1", durum: "published", kaynak: null, istek: null, kontrol: {}, ...o });
const urun = (o: Partial<IsUrunu> = {}): IsUrunu => ({ slug: "u", ad: "Makine U", yayinda: true, model3d: null, kilavuzlar: [kil()], ...o });
const taslakUrun = (o: Partial<UrunTaslagi> = {}): UrunTaslagi => ({ slug: "u", ad: "Makine", model: "U", adim: 7, kilitli: true, kilavuz: { dil: "tr", revizyon: "r1", tarih: "2026-12-01" }, ...o });
const firma = (o: Partial<IsFirmasi> = {}, urunler?: UrunTaslagi[], urunEkleme = false): IsFirmasi => ({
  slug: "f",
  ad: "Firma",
  urunler: [],
  talep: null,
  teslim: null,
  taslak: urunler ? { firmaSlug: "f", adim: 3, guncelleme: once(4), veri: { firma: { slug: "f", ad: "Firma" }, firmaKilitli: true, urunEkleme, urunler } } : null,
  ...o,
});
const isler = (f: IsFirmasi, teslimVar = true) => isListesi({ firmalar: [f], teslimVar }, SIMDI);
const taslakta = (istek: IsKilavuzu["istek"]) => firma({ urunler: [urun({ yayinda: false, kilavuzlar: [kil({ durum: "draft", istek })] })] }, [taslakUrun()]);
const istek = (durum: "open" | "approved" | "rejected" | "revoked", o: object = {}) => ({ durum, olusturma: once(6), bitis: once(-8), zaman: null, not: null, ...o });

describe("onay işleri", () => {
  it("açık bağlantı üreticide bekler; kaç gündür ve kaç gün kaldığı yazar", () => {
    expect(isler(taslakta(istek("open")))).toMatchObject([{ sira: "uretici", gun: 6, ayrinti: "Bağlantı 8 gün daha açık", href: "/admin/kurulum/f?urun=u&adim=7" }]);
  });
  it("ret notuyla bize döner; süresi dolan da bize", () => {
    expect(isler(taslakta(istek("rejected", { zaman: once(1), not: "Sayfa 4 yanlış" })))).toMatchObject([{ sira: "biz", ne: "Üretici değişiklik istedi", ayrinti: "Sayfa 4 yanlış", gun: 1 }]);
    expect(isler(taslakta(istek("open", { bitis: once(2) })))).toMatchObject([{ sira: "biz", ne: "Onay bağlantısının süresi doldu", gun: 2 }]);
  });
  it("iptal edilmiş bağlantı iş sayılmaz: onaya gönderilecek", () => {
    expect(isler(taslakta(istek("revoked")))).toMatchObject([{ sira: "biz", ne: "Üretici onayına gönderin" }]);
  });
  it("üretici onaylayıp yayınladıysa kurulum tamamlanır", () => {
    expect(isler(firma({ urunler: [urun()] }, [taslakUrun()])).map((i) => i.ne)).toEqual(["Üretici onayladı, kılavuz yayında"]);
  });
  it("yeni sürüm aktarılmadan, yayındaki aynı adlı sürüm onaylanmış sanılmaz", () => {
    expect(isler(firma({ urunler: [urun()], teslim: { id: "t", zaman: once(9), icerik: ["u · TR · r1"] } }, [taslakUrun({ adim: 4, kilitli: false, yeniRevizyon: true })]))).toMatchObject([{ ne: "Yeni kılavuz sürümü yarım", ayrinti: "4. adım: kılavuzu işleme" }]);
  });
});

describe("kurulum, çeviri, talep, teslim işleri", () => {
  it("ürünsüz yeni firma sürdürülür; var olan firmaya boş ürün ekleme kipi iş değildir", () => {
    expect(isler(firma({}, []))).toMatchObject([{ ne: "Kurulumu sürdürün", gun: 4 }]);
    expect(isler(firma({}, [], true))).toEqual([]);
  });
  it("çeviri: kontrol bekleyen, onaya hazır taslak, yeni sürümle düşen dil", () => {
    const cev = (o: Partial<IsKilavuzu>) => kil({ dil: "fr", kaynak: { dil: "tr", revizyon: "r1" }, ...o });
    const ne = (k: IsKilavuzu[]) => isler(firma({ urunler: [urun({ kilavuzlar: k })] }), false).map((i) => [i.ne, i.href]);
    const yol = "/admin/firmalar/f/ceviri/u?kaynak=tr&dil=fr";
    expect(ne([kil({ kontrol: { fr: 2 } })])).toEqual([["Fransızca çeviriyi kontrol edin", yol]]);
    expect(ne([kil(), cev({ durum: "draft" })])).toEqual([["Fransızca çeviriyi onaya gönderin", yol]]);
    expect(ne([kil(), cev({ durum: "draft", istek: istek("open") })])).toEqual([["Fransızca çeviri: kılavuz onayı bekleniyor", yol]]);
    expect(ne([kil({ revizyon: "r2" }), kil({ durum: "superseded" }), cev({ durum: "superseded" })])).toEqual([["Fransızca kılavuz yayından düştü", yol]]);
    expect(ne([kil(), cev({})])).toEqual([]);
    // Kaynağı eskiyen taslağın onay işi çıkmaz; düşen dil yine yeniden çevrilecek işidir.
    expect(ne([kil({ revizyon: "r2" }), cev({ durum: "draft", istek: istek("rejected") })])).toEqual([]);
    expect(ne([kil({ revizyon: "r2" }), cev({ durum: "superseded", kaynak: { dil: "tr", revizyon: "r0" } }), cev({ durum: "draft", istek: istek("open") })])).toEqual([["Fransızca kılavuz yayından düştü", yol]]);
    expect(dusenCeviriler(urun({ kilavuzlar: [kil({ dil: "en" }), cev({ durum: "superseded" })] }))).toEqual([]);
  });
  it("teslim: hazır, değişmemiş, değişmiş; yarım ürün varken hazır denmez; tablo yoksa susar", () => {
    const son = (icerik: string[]) => ({ id: "t", zaman: once(9), icerik });
    const u = [urun({ model3d: "https://x/f/3d/a.glb" })];
    const icerik = teslimIcerigi(u);
    expect(icerik).toEqual(["u · 3D · a.glb", "u · TR · r1"]);
    expect(isler(firma({ urunler: u }))).toMatchObject([{ ne: "Teslime hazır", href: "/admin/firmalar/f#teslim" }]);
    expect(isler(firma({ urunler: u }), false)).toEqual([]);
    expect(isler(firma({ urunler: u, teslim: son(icerik) }))).toEqual([]);
    expect(isler(firma({ urunler: u, teslim: son(["u · TR · r0"]) }))).toMatchObject([{ ne: "Teslimden sonra değişti", ayrinti: "u · 3D · a.glb, u · TR · r1" }]);
    expect(isler(firma({ urunler: u }, [taslakUrun({ slug: "v", adim: 3 })])).map((i) => i.ne)).toEqual(["Kurulumu sürdürün"]);
    expect(teslimdenSonra(["a", "b"], ["a"])).toEqual(["b (kaldırıldı)"]);
  });
  it("sıra: ret, talep, yarım kurulum, teslim", () => {
    const ret = taslakta(istek("rejected"));
    const liste = isListesi({ teslimVar: true, firmalar: [firma({ slug: "a", urunler: [urun()], talep: { adet: 2, enEski: once(3) } }), firma({ slug: "b" }, []), { ...ret, slug: "c" }] }, SIMDI);
    expect(liste.map((i) => [i.firma, i.ne])).toEqual([["c", "Üretici değişiklik istedi"], ["a", "2 açık talep"], ["b", "Kurulumu sürdürün"], ["a", "Teslime hazır"]]);
  });
});

describe("isVerisiEsle", () => {
  const ham = (o: Partial<Ham> = {}): Ham => ({
    firmalar: [{ id: "f1", slug: "f", name: "Firma" }],
    urunler: [
      { id: "p1", company_id: "f1", slug: "u", name: "Makine", model: "U", status: "published", model_3d_url: null, demo_until: null },
      { id: "p2", company_id: "f1", slug: "demo", name: "Demo", model: null, status: "draft", model_3d_url: null, demo_until: "2027-01-01" },
      { id: "p3", company_id: "f1", slug: "eski", name: "Eski", model: null, status: "archived", model_3d_url: null, demo_until: null },
    ],
    kilavuzlar: [{ id: "m1", product_id: "p1", locale: "tr", revision: "r1", status: "draft", source_locale: null, source_revision: null }],
    istekler: [
      { manual_id: "m1", status: "revoked", created_at: once(9), expires_at: once(-5), decided_at: null, decision_note: null },
      { manual_id: "m1", status: "open", created_at: once(2), expires_at: once(-12), decided_at: null, decision_note: null },
    ],
    kontrol: [{ manual_id: "m1", locale: "fr" }, { manual_id: "m1", locale: "fr" }],
    talepler: [{ company_id: "f1", created_at: once(1) }, { company_id: "f1", created_at: once(5) }],
    teslimler: [{ id: "h1", company_id: "f1", handed_at: once(20), contents: ["a"] }, { id: "h2", company_id: "f1", handed_at: once(3), contents: ["b"] }],
    taslaklar: [{ firmaSlug: "yeni", adim: 1, guncelleme: once(1), veri: { firma: { slug: "yeni", ad: "Yeni" }, firmaKilitli: false, urunEkleme: false, urunler: [] } }],
    ...o,
  });
  it("demo ve arşiv girmez; son onay isteği ve son teslim seçilir; yalnız taslaktaki firma da gelir", () => {
    const v = isVerisiEsle(ham());
    expect(v.firmalar.map((f) => f.slug)).toEqual(["f", "yeni"]);
    const f = v.firmalar[0];
    expect(f.urunler.map((u) => u.ad)).toEqual(["Makine U"]);
    expect(f.urunler[0].kilavuzlar[0]).toMatchObject({ istek: { durum: "open" }, kontrol: { fr: 2 } });
    expect(f.talep).toEqual({ adet: 2, enEski: once(5) });
    expect(f.teslim?.id).toBe("h2");
  });
  it("3D: onay kaydı olmayan yayın ve onay bekleyen taslak iş olur; onaylı modelde ve tablo yokken iş yok", () => {
    const u = [{ ...ham().urunler[0], model_3d_url: "https://x/m.glb" }];
    const isler = (uc3d: Ham["uc3d"]) => isListesi(isVerisiEsle(ham({ urunler: u, uc3d })), SIMDI).filter((i) => i.ne.includes("3D")).map((i) => [i.ne, i.href]);
    const href = "/admin/firmalar/f/3d/u";
    expect(isler({ onayli: [], bekleyen: [] })).toEqual([["3D modelin onay kaydı yok", href]]);
    expect(isler({ onayli: [{ product_id: "p1" }], bekleyen: [{ product_id: "p1", updated_at: once(1) }] })).toEqual([["3D değişikliği üretici onayı bekliyor", href]]);
    expect(isler({ onayli: [{ product_id: "p1" }], bekleyen: [] })).toEqual([]);
    expect(isler(null)).toEqual([]);
  });
  it("teslim tablosu yoksa söyler", () => expect(isVerisiEsle(ham({ teslimler: null })).teslimVar).toBe(false));
});

it("teslim listesi eksikleri adıyla söyler; tamamsa susar", () => {
  const temel = { firma: "f", isler: [], yayinda: ["u"], yayinda3d: 1, bekleyen: [], uyum: [], servisVar: true, kok: "https://qr.f.com", musteriSayfasi: true };
  expect(teslimListesi(temel).every((m) => m.durum === "tamam" && !m.href)).toBe(true);
  const l = teslimListesi({ ...temel, bekleyen: ["Makine V"], servisVar: false, kok: null, uyum: null, musteriSayfasi: false, yayinda3d: 0 });
  expect(l.filter((m) => m.durum === "eksik").map((m) => m.ad)).toEqual(["Ürünler yayında", "2023/1230 şartları", "Servis iletişimi", "QR adresi"]);
  expect(l[0].aciklama).toBe("Yayında değil: Makine V");
});

it("arama Türkçe harfe ve büyük/küçüğe bakmaz; adıyla başlayan önce", () => {
  const o = [{ ad: "Güneş IŞIK", alt: "Firma · gunes", href: "1" }, { ad: "Işık Dolum", alt: "Firma", href: "2" }, { ad: "Veri", alt: "Ekran", href: "3" }];
  expect(ara(o, "isik").map((x) => x.href)).toEqual(["2", "1"]);
  expect(ara(o, "gunes firma").map((x) => x.href)).toEqual(["1"]);
  expect(ara(o, "yok")).toEqual([]);
  expect(ara(o, " ")).toHaveLength(3);
});
