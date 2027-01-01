// Onay kaydedilince form sayfadan kalkar; sonuç yazısı onunla birlikte kaybolmamalı.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";

const durum = vi.hoisted(() => ({ simdi: null as unknown }));
vi.mock("react", async (asil) => {
  const react = await asil<typeof import("react")>();
  return { ...react, useActionState: (_eylem: unknown, ilk: unknown) => [durum.simdi ?? ilk, () => {}, false] };
});
vi.mock("./eylemler", () => {
  const e = async () => ({ adim: "bos" });
  return { modelKaldir: e, modelYukle: e, parcaKaydet: e, parcalariEkle: e, tanimaHazirla: e, modelOnayla: e, taslakSil: e };
});
vi.mock("@/modules/viewer3d/ModelViewer3D", () => ({ ModelViewer3D: () => null }));
vi.mock("@/modules/viewer3d/UcGorunum", () => ({ UcGorunum: () => null }));

import { OnayBolumu, YuklemeFormu } from "./Formlar";

const ICERIK = { ozet: "a", adres: "https://x.test/a.glb", parcalar: [] };
const bolum = (icerik: typeof ICERIK | null, taslakVar: boolean) =>
  renderToStaticMarkup(<OnayBolumu firma="f" urun="u" icerik={icerik} taslakUrun={false} taslakVar={taslakVar} />);

beforeEach(() => {
  durum.simdi = null;
});

test("onay kaydedilip form kalkınca 'Onay kaydedildi' görünür", () => {
  durum.simdi = { islem: "onay", durum: { adim: "tamam" } };
  const h = bolum(null, false);
  expect(h).not.toContain("Onayı kaydet ve yayınla");
  expect(h).toContain("Onay kaydedildi.");
});

test("taslak silinince 'Taslak silindi' görünür", () => {
  durum.simdi = { islem: "sil", durum: { adim: "tamam" } };
  expect(bolum(null, false)).toContain("Taslak silindi.");
});

test("yeni taslak gelince önceki onayın yazısı görünmez; hata formla birlikte görünür", () => {
  durum.simdi = { islem: "onay", durum: { adim: "tamam" } };
  expect(bolum(ICERIK, true)).not.toContain("Onay kaydedildi.");
  durum.simdi = { islem: "onay", durum: { adim: "hata", neden: "Onayın nasıl verildiğini seçin." } };
  const h = bolum(ICERIK, true);
  expect(h).toContain("Onayı kaydet ve yayınla");
  expect(h).toContain("Onayın nasıl verildiğini seçin.");
});

test("taslak onaylanınca 'Yayınlamak için üretici onayını kaydedin' yazısı kalmaz", () => {
  durum.simdi = { adim: "tamam", ozet: "5 parça", uyarilar: ["Çok üçgen"] };
  const h = (taslakVar: boolean) => renderToStaticMarkup(<YuklemeFormu firma="f" urun="u" modelVar taslakVar={taslakVar} />);
  expect(h(true)).toContain("Taslağa alındı: 5 parça");
  expect(h(false)).not.toContain("Taslağa alındı");
  expect(h(false)).not.toContain("Çok üçgen");
});
