// CANLI ortamın ayrı uygulaması: TEST uygulamasıyla yan yana kurulur, anahtar kasası ve yedekleri ayrıdır (ad farklı).
// `extends` kullanılmaz: publish listelerini birleştirip CANLI paketi TEST'in güncelleme dosyasına (latest.yml) da yazıyordu.
/* eslint-disable @typescript-eslint/no-require-imports */
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { load } = require("js-yaml");

const temel = load(readFileSync(join(__dirname, "electron-builder.yml"), "utf8"));
module.exports = {
  ...temel,
  appId: `${temel.appId}.canli`,
  productName: `${temel.productName} CANLI`,
  extraMetadata: { name: "akilli-urun-merkezi-canli" },
  publish: temel.publish.map((p) => ({ ...p, channel: "canli" })),
};
