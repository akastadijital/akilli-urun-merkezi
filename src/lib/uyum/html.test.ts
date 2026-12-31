import { expect, it } from "vitest";
import { uyumHtml } from "./html";
import { ornekUyumGirdileri } from "./store";

it("bütün revizyonlar, onaylayan ve tarih; adres müşterinin alan adı; metin kaçışlı", () => {
  const g = ornekUyumGirdileri().find((x) => x.urun.slug === "pk-200")!;
  g.urun.ad = "<b>Makine</b>";
  g.kilavuzlar = [
    { ...g.kilavuzlar[0], dil: "tr", revizyon: "Rev. 2", durum: "published", onaylayan: "Ayşe", onayZamani: "2026-12-02T09:00:00Z", onayNotu: "Kanıt: E-posta, 2026-12-01. <i>Klasör</i>" },
    { ...g.kilavuzlar[0], dil: "de", revizyon: "Rev. 1", durum: "superseded", onaylayan: "Can", onayNotu: null },
  ];
  const h = uyumHtml(g, "https://qr.firma.com");
  expect(h).toContain("https://qr.firma.com/p/pk-200");
  expect(h).toContain("<td>Türkçe</td><td>Rev. 2</td><td>yayında</td><td>Ayşe</td><td>2 Aralık 2026</td><td>E-posta, 2026-12-01. &lt;i&gt;Klasör&lt;/i&gt;</td>");
  expect(h).toContain("<td>Rev. 1</td><td>önceki revizyon</td><td>Can</td><td>—</td><td>kayıtlı değil</td>");
  expect(h).not.toContain("<b>Makine");
});
