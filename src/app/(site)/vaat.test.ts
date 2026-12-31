// Sitedeki sözler bugün yapılanla sınırlı: süre garantisi ve hazır uygunluk satılmaz.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const metin = ["page.tsx", "layout.tsx", "site.ts"].map((f) => readFileSync(`src/app/(site)/${f}`, "utf8")).join("\n");

it("10 yıl yalnızca yönetmeliğin şartı olarak geçer, garanti edilmez", () => {
  expect(metin.match(/10 yıl[^"]*/g)).toEqual(["10 yıl çevrimiçi kalmalı"]);
  expect(metin).not.toMatch(/garanti/i);
});
it("uygunluk üreticinin sorumluluğunda", () => {
  expect(metin).not.toMatch(/(yönetmeliğe|2023\/1230'a|2023\/1230&apos;a) uygun/i);
  expect(metin).toContain("Uygunluk üreticinin sorumluluğundadır");
});
it("AR yalnızca destekleyen telefonlar için anlatılır; bayi bağlantısı yapılan kadarıyla", () => {
  const ar = metin.split("\n").filter((x) => /\bAR\b/.test(x) && x.includes('"'));
  expect(ar.length).toBeGreaterThan(0);
  for (const x of ar) if (!/her telefonda çalışır mı/.test(x)) expect(x).toMatch(/destekleyen telefonlarda/i);
  expect(metin).toMatch(/ayrı hesap, fiyat listesi ya da sipariş ekranı yoktur/);
});
it("WhatsApp'tan gönderilen PDF'e göre fark ilk ekranda", () => {
  const sayfa = readFileSync("src/app/(site)/page.tsx", "utf8");
  const ilk = sayfa.slice(sayfa.indexOf("<h1"), sayfa.indexOf("</section>", sayfa.indexOf("<h1")));
  expect(ilk).toMatch(/WhatsApp&apos;tan gönderilen PDF/);
});
