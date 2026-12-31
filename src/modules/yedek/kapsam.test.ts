// Yeni tablo, yedek kararı verilmeden eklenemez.
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { YEDEK_DISI, YEDEKTE } from "./kapsam";

const dir = "supabase/migrations";
const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
const tablolar = [...new Set([...sql.matchAll(/^\s*create table (?:if not exists )?(?:public\.)?"?([a-z0-9_]+)/gim)].map((m) => m[1]))].sort();

it("her tablonun yedek kararı var; karar verilmiş ama olmayan tablo yok", () => {
  expect(tablolar.length).toBeGreaterThan(20);
  expect([...YEDEKTE, ...YEDEK_DISI.flatMap((x) => x.tablolar)].sort()).toEqual(tablolar);
});

it("yedeğe girer denen her tablo gerçekten okunur ve geri yazılır", () => {
  const oku = readFileSync("src/modules/yedek/disa-aktar.ts", "utf8");
  const yaz = readFileSync("src/modules/yedek/ice-aktar.ts", "utf8");
  // Kılavuz tabloları kilavuz_aktar ve kilavuz_yayinla/eskit ile yazılır.
  const fonksiyonla = ["manuals", "manual_chunks", "error_codes", "approvals"];
  for (const t of YEDEKTE) {
    expect(new RegExp(`oku\\(\\s*sb,\\s*"${t}"`).test(oku), t).toBe(true);
    if (!fonksiyonla.includes(t)) expect(new RegExp(`from\\("${t}"\\)\\s*\\.(insert|upsert)`).test(yaz), t).toBe(true);
  }
});
