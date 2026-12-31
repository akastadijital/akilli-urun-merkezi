// Uygulamanın platforma güvenip okuduğu her başlık, Caddy arkasında istemciden gelirse silinmeli (barindirma/Caddyfile).
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("istemcinin yazabileceği platform başlıkları silinir", () => {
  const kod = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map((f) => readFileSync(`src/${f}`, "utf8")).join("\n");
  const okunan = [...new Set([...kod.matchAll(/\.get\("((?:cf|x-vercel|true-client|x-real|x-client)-[a-z-]+)"\)/gi)].map((m) => m[1].toLowerCase()))];
  expect(okunan).toEqual(expect.arrayContaining(["cf-connecting-ip", "cf-ipcountry", "x-vercel-ip-country", "x-real-ip"]));
  const silinen = [...readFileSync("barindirma/Caddyfile", "utf8").matchAll(/^\s*header_up -(\S+)\s*$/gm)].map((m) => m[1].toLowerCase());
  expect(okunan.filter((b) => !silinen.includes(b))).toEqual([]);
});
