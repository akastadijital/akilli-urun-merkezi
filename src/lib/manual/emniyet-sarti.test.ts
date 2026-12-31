import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emniyetSartiUyarilari } from "./emniyet-sarti";
import { denetle, type Paket } from "./paket";

const oku = (dil: string) => JSON.parse(readFileSync(`musteriler/ornek-makine/pk-200/islenmis/paket.${dil}.json`, "utf8")) as Paket;
const bolum = (metin: string, risk = true) => ({ baslik: "B", sayfaBaslangic: 5, sayfaBitis: 5, metin, risk });

describe.each(["tr", "en", "de"])("örnek paket %s", (dil) => {
  const p = oku(dil);
  it("temizlik bölümü riskli; hata kodu çözümleri bölümün emniyet şartlarını taşır", () => {
    expect(p.parcalar[0].risk).toBe(true);
    expect(denetle(p).uyarilar.filter((u) => /şart/.test(u))).toEqual([]);
  });
  it("şart düşer ya da bölüm risksiz işaretlenirse paket denetimi uyarır", () => {
    const b = structuredClone(p);
    b.parcalar[0].risk = false;
    (b.parcalar[0] as { riskGozdenGecirildi?: unknown }).riskGozdenGecirildi = "yapay-zeka";
    const [e12, e07] = b.hataKodlari;
    e12.cozumAdimlari = { tr: "Makineyi durdurun ve enerjiyi kilitleyin (LOTO); kilidi kaldırıp yeniden başlatın.", en: "Stop the machine and lock out the energy (LOTO); remove the lock and restart.", de: "Maschine stoppen und Energie sperren (LOTO); Sperre aufheben und neu starten." }[dil]!;
    e07.cozumAdimlari = { tr: "Soğumasını bekleyin; alarmı sıfırlayın.", en: "Wait for it to cool down; reset the alarm.", de: "Abkühlen lassen; Alarm zurücksetzen." }[dil]!;
    const u = denetle(b).uyarilar.join("\n");
    expect(u).toMatch(/parcalar\[0\].*durmasını şart koşuyor ama risk:false/);
    expect(u).toMatch(/"E-12".*herkesin uzaklaşması/);
    expect(u).toMatch(/"E-07".*sıcak yüzeye dokunulmaması/);
  });
});

it.each([
  ["Fişi prizden çekin, sonra kapağı açın. E1", "Kapağı açın.", "fişin çekilmesi"],
  ["Unplug the machine before opening the cover. E1", "Open the cover.", "fişin çekilmesi"],
  ["Ziehen Sie den Netzstecker. E1", "Abdeckung öffnen.", "fişin çekilmesi"],
  ["Hat basıncını boşaltın. E1", "Filtreyi değiştirin.", "basıncın boşaltılması"],
  ["Turn the power OFF. E1", "Replace the board.", "gücün kapatılması"],
])("%s → %s: %s", (metin, cozum, sart) => {
  expect(emniyetSartiUyarilari([bolum(metin)], [{ kod: "E1", sayfa: 5, cozumAdimlari: cozum }]).join()).toContain(sart);
});

it("şartı taşıyan çözüm, çözümsüz kod, başka sayfa ve 'makine durur' anlatımı uyarı vermez", () => {
  const b = [bolum("Unplug the machine. E1"), { ...bolum("Butona basınca makine durur.", false), sayfaBaslangic: 9, sayfaBitis: 9 }];
  expect(emniyetSartiUyarilari(b, [{ kod: "E1", sayfa: 5, cozumAdimlari: "Unplug the machine; replace the belt." }, { kod: "E2", sayfa: 5 }, { kod: "E3", sayfa: 7, cozumAdimlari: "Replace." }])).toEqual([]);
});

it("depodaki bütün paketlerde yanlış alarm yok", () => {
  for (const f of globSync("musteriler/*/*/islenmis/paket.*.json")) {
    const p = JSON.parse(readFileSync(f, "utf8")) as Paket;
    expect(emniyetSartiUyarilari(p.parcalar, p.hataKodlari ?? []), f).toEqual([]);
  }
});
