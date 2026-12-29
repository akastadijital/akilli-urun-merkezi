import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bentYaz, karneCikar, karneMarkdown, type KarneSonucu } from "./karne";
import { pdfSayfalari } from "./pdf-oku";

const madde = (k: KarneSonucu, kod: string) => k.maddeler.find((m) => m.kod === kod)!;
const durum = (metin: string, kod: string, model?: string) => madde(karneCikar([metin], { model }), kod).durum;

describe("karneCikar", () => {
  it("EK III 1.7.4.2'nin 24 bendini bir kez taşır; Türk yönetmeliğinin harfleri de tekrarsız", () => {
    const { maddeler } = karneCikar(["metin"]);
    expect(maddeler.map((m) => m.ab).join("")).toBe("abcdefghijklmnopqrstuvwx");
    expect(new Set(maddeler.map((m) => m.tr)).size).toBe(24);
    expect(bentYaz(madde({ maddeler } as KarneSonucu, "ariza"))).toBe("(r), AB metninde (q)");
    expect(bentYaz(madde({ maddeler } as KarneSonucu, "model"))).toBe("(b)");
  });

  it.each<[string, string, string]>([
    // [bent, metin, beklenen]
    ["imalatci", "Üretici: Örnek Makina San. Tic. Ltd. Şti.\nOrganize Sanayi Bölgesi 5. Cadde No: 12, 16140 Nilüfer Bursa", "bulundu"],
    ["imalatci", "Hersteller: Muster GmbH, Industriestraße 12, 70565 Stuttgart", "bulundu"],
    ["imalatci", "For a variable speed drive, contact customer service. Replace after 28604 hours.", "yok"],
    ["imalatci", "www.ornek.com adresine bakın", "kontrol"],
    ["beyan", "EU Declaration of Conformity: see www.example.com/doc", "bulundu"],
    ["beyan", "Makine CE işareti taşır.", "kontrol"],
    ["amac", "Makineyi sadece hamur yoğurmak için kullanınız.", "bulundu"],
    ["amac", "The safety valve is designed to relieve system pressure.", "kontrol"],
    ["yanlis-kullanim", "Makineyi nemli veya tozlu ortamlarda çalıştırmayınız.", "bulundu"],
    ["artik-risk", "Artık riskler: bıçak durduktan sonra da keskindir.", "bulundu"],
    ["artik-risk", "TEHLİKE: Kapağı açmayın.", "kontrol"],
    ["koruyucu", "Koruyucu gözlük takın.", "bulundu"],
    ["koruyucu", "DO NOT use air line anti-icer systems supplying respirators.", "yok"],
    ["tasima", "Makineyi forkliftle taşıyın.\nNet ağırlığı: 450 kg", "bulundu"],
    ["tasima", "Makineyi forkliftle taşıyın.", "kontrol"],
    ["tasima", "Net ağırlığı: 450 kg", "kontrol"],
    ["ariza", "If a box jams, turn off the machine and remove it.", "bulundu"],
    ["bakim", "Her kullanımdan sonra gövdeyi temizleyin.", "bulundu"],
    ["bakim", "Bakım yetkili servisçe yapılır.", "kontrol"],
    ["guvenli-bakim", "Temizliğe başlamadan önce makinenizin fişini prizden çekiniz.", "bulundu"],
    ["guvenli-bakim", "Kapatmak için gücü kapatın.", "kontrol"],
    ["yedek", "Servicing must use only identical replacement parts.", "bulundu"],
    ["yedek", "The Original printer is a part of the project.", "gecerliyse"],
    ["gurultu", "Ses basınç seviyesi 72 dB(A)", "bulundu"],
    ["gurultu", "Emission sound pressure level does not exceed 70 dB(A).", "bulundu"],
    ["gurultu", "Use hearing protection if the noise in the operator position exceeds 80 dB.", "yok"],
    ["gurultu", "Makine normalde gürültü seviyesi düşük çalışır.", "kontrol"],
    ["kurtarma", "Sayfa metni burada.", "gecerliyse"],
  ])("%s: %s → %s", (kod, metin, beklenen) => {
    expect(durum(metin, kod)).toBe(beklenen);
  });

  it("okuyucunun başlık işareti başlığı gizlemez ve alıntıya girmez", () => {
    const m = madde(karneCikar(["\uE000Specifications\nWork area: clean"]), "tanim");
    expect(m).toMatchObject({ durum: "bulundu", kanit: [{ sayfa: 1, alinti: "Specifications" }] });
  });

  it("BÜYÜK HARF Türkçe başlığı ve satır sonunda tireyle bölünen sözcüğü tanır", () => {
    expect(durum("KİŞİSEL KORUYUCU DONANIM", "koruyucu")).toBe("bulundu");
    expect(durum("Die Schutz-\nbrille tragen", "koruyucu")).toBe("bulundu");
  });

  it("model verilmezse karar vermez; verilirse yazımı gevşek, adı kesin arar", () => {
    expect(durum("PK-200 paketleme makinesi", "model")).toBe("kontrol");
    expect(durum("Model: PK 200 paketleme makinesi", "model", "PK-200")).toBe("bulundu");
    const k = madde(karneCikar(["PK-200 paketleme makinesi"], { model: "PK-300" }), "model");
    expect(k.durum).toBe("yok");
    expect(k.aciklama).toContain("“PK-300” kılavuzda geçmiyor");
  });

  it("içindekiler sayfası kanıt sayılmaz", () => {
    const dizin = ["İçindekiler", "Artık riskler ........ 4", "Gürültü 70 dB ........ 5", "Bakım ........ 6", "Taşıma ........ 7", "Montaj ........ 8"].join("\n");
    const k = karneCikar([dizin, "Artık riskler\nBıçak keskindir."]);
    expect(madde(k, "artik-risk").kanit.map((x) => x.sayfa)).toEqual([2]);
    expect(madde(k, "gurultu").durum).toBe("yok");
  });

  it("kanıt birebir kılavuz metnidir, uzunsa sözcükte kesilir; metinsiz sayfa bildirilir", () => {
    const uzun = `${"Makine hakkında genel söz ".repeat(12)}koruyucu gözlük takın ${"ve devam edin ".repeat(12)}`.trim();
    const k = karneCikar([uzun, "", "12"]);
    const a = madde(k, "koruyucu").kanit[0];
    expect(a.alinti).toContain("koruyucu gözlük");
    expect(a.alinti.length).toBeLessThanOrEqual(206);
    expect(uzun).toContain(a.alinti.replace(/^… | …$/g, ""));
    expect(k.metinsizSayfalar).toEqual([2, 3]);
  });

  it("rapor uygunluk iddiası taşımaz, eksikte ne istendiğini yazar", () => {
    const md = karneMarkdown("örnek", karneCikar(["Koruyucu gözlük takın."]));
    expect(md).toContain("uygunluk belgesi değildir");
    expect(md).toContain("Bulunamadı: Gürültü değerleri (u)");
    expect(md).toContain("İstenecek: Ölçülen ses basıncı düzeyi.");
    expect(md).not.toMatch(/uygundur|uyumludur/i);
  });

  it("çok uzun, boşluksuz metinde de hızlı biter", () => {
    const t = performance.now();
    karneCikar([`${"every ".repeat(4000)}`, "a".repeat(40_000), `${"weight ".repeat(4000)}`, `${"use the ".repeat(4000)}`]);
    expect(performance.now() - t).toBeLessThan(5000);
  });
});

describe("gerçek kılavuz (Avantco 177MG)", () => {
  it("eksikleri ve bulunanları doğru ayırır", async () => {
    const o = await pdfSayfalari(new Uint8Array(readFileSync("testverisi/gida-avantco-177mg/kilavuz.pdf")));
    if (!o.tamam) throw new Error(o.neden);
    const k = karneCikar(o.sayfalar);
    // Bağımsız okuyan denetçinin kararı (2026-12-29): beyan, gürültü, kurtarma ve ışınım yok; güvenli temizlik s.3-4'te var.
    for (const kod of ["beyan", "gurultu"]) expect(madde(k, kod).durum, kod).toBe("yok");
    for (const kod of ["kurtarma", "isinim"]) expect(madde(k, kod).durum, kod).toBe("gecerliyse");
    expect(madde(k, "guvenli-bakim")).toMatchObject({ durum: "bulundu" });
  }, 30_000);
});
