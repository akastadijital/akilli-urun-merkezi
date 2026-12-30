import { createRequire } from "node:module";
import { expect, it } from "vitest";

it("CANLI paketi TEST'ten ayrı ad ve ayrı güncelleme dosyası taşır", () => {
  const c = createRequire(import.meta.url)("../electron-builder-canli.cjs");
  // Tek yayın hedefi: ikinci bir hedef latest.yml yazar ve TEST uygulamaları CANLI'ya güncellenir.
  expect(c.publish).toHaveLength(1);
  expect(c.publish[0]).toMatchObject({ provider: "github", channel: "canli" });
  expect(c.appId).toMatch(/\.canli$/);
  expect(c.productName).toMatch(/CANLI$/);
  expect(c.extraMetadata.name).toBe("akilli-urun-merkezi-canli");
  expect(c.extraResources.length).toBeGreaterThan(0);
});
