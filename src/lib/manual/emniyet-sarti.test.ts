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
  ["Fişi prizden çekin, sonra kapağı açın. E1", "Kapağı açın.", "fişin ya da elektriğin kesilmesi"],
  ["Unplug the machine before opening the cover. E1", "Open the cover.", "fişin ya da elektriğin kesilmesi"],
  ["Ziehen Sie den Netzstecker. E1", "Abdeckung öffnen.", "fişin ya da elektriğin kesilmesi"],
  ["Hat basıncını boşaltın. E1", "Filtreyi değiştirin.", "basıncın boşaltılması"],
  ["FİŞİ PRİZDEN ÇEKİN. E1", "Kapağı açın.", "fişin"],
  ["Fişini elektrik prizinden çekin. E1", "Kapağı açın.", "fişin"],
  ["Makinenin elektriğini kesin. E1", "Kapağı açın.", "elektriğin kesilmesi"],
  ["Schalten Sie die Maschine aus. E1", "Abdeckung öffnen.", "gücün kapatılması"],
  ["Gegen Wiedereinschalten sichern. E1", "Abdeckung öffnen.", "kilitlenmesi"],
  ["Druck abbauen. E1", "Filter wechseln.", "basıncın"],
  ["Depressurize the system. E1", "Replace the filter.", "basıncın"],
  ["Allow to cool before touching. E1", "Replace the belt.", "sıcak yüzeye"],
  ["Alarm sürerse yetkili teknisyene başvurun. E1", "Alarmı sıfırlayın.", "yetkili teknisyen"],
  ["Turn the power OFF. E1", "Replace the board.", "gücün kapatılması"],
])("%s → %s: %s", (metin, cozum, sart) => {
  expect(emniyetSartiUyarilari([bolum(metin)], [{ kod: "E1", sayfa: 5, cozumAdimlari: cozum }]).join()).toContain(sart);
});

it("şartı taşıyan çözüm, çözümsüz kod, başka sayfa ve 'makine durur' anlatımı uyarı vermez", () => {
  const b = [bolum("Unplug the machine. E1"), { ...bolum("Butona basınca makine durur.", false), sayfaBaslangic: 9, sayfaBitis: 9 }];
  expect(emniyetSartiUyarilari(b, [{ kod: "E1", sayfa: 5, cozumAdimlari: "Unplug the machine; replace the belt." }, { kod: "E2", sayfa: 5 }, { kod: "E3", sayfa: 7, cozumAdimlari: "Replace." }])).toEqual([]);
});

it.each(["Parçaları tamamen durulayın.", "Yanıcı maddeleri uzaklaştırın.", "Remove the drain plug.", "Netzstecker einstecken.", "Drain the oil and check the air filter.", "Shut the valve off.", "Soğutma fanına dokunmayın."])("zararsız cümle şart sayılmaz: %s", (m) => {
  expect(emniyetSartiUyarilari([bolum(m)], [{ kod: "E1", sayfa: 5, cozumAdimlari: "-" }])).toEqual([]);
});
it.each(["Wait for the blade to stop.", "Bıçak durana kadar bekleyin.", "Warten Sie, bis das Messer steht.", "MAKİNENİN DURDUĞUNDAN EMİN OLUN."])("risksiz işaretli bölümde durma şartı: %s", (m) => {
  expect(emniyetSartiUyarilari([bolum(m, false)], [])).toHaveLength(1);
});
it("makine durur, neden durduğuna bakın: şart değil", () => {
  expect(emniyetSartiUyarilari([bolum("Before restarting, check why the machine stopped.", false)], [])).toEqual([]);
});

it("depodaki bütün paketlerde yanlış alarm yok", () => {
  for (const f of globSync("musteriler/*/*/islenmis/paket.*.json")) {
    const p = JSON.parse(readFileSync(f, "utf8")) as Paket;
    expect(emniyetSartiUyarilari(p.parcalar, p.hataKodlari ?? []), f).toEqual([]);
  }
});
