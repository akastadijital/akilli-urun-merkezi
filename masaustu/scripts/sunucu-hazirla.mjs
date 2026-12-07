// Next.js'i standalone derler ve masaustu/sunucu/ altina hazirlar.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const masaustu = join(dirname(fileURLToPath(import.meta.url)), "..");
const kok = join(masaustu, "..");
const sunucu = join(masaustu, "sunucu");

const sonuc = spawnSync("npm run build", {
  cwd: kok,
  stdio: "inherit",
  shell: true,
  env: { ...process.env, MASAUSTU_DERLEME: "1" },
});
if (sonuc.status !== 0) {
  console.error("Next derlemesi basarisiz.");
  process.exit(sonuc.status ?? 1);
}

const standalone = join(kok, ".next", "standalone");
if (!existsSync(join(standalone, "server.js"))) {
  console.error(".next/standalone/server.js yok; standalone cikti uretilmedi.");
  process.exit(1);
}

rmSync(sunucu, { recursive: true, force: true });
cpSync(standalone, sunucu, { recursive: true });
mkdirSync(join(sunucu, ".next"), { recursive: true });
cpSync(join(kok, ".next", "static"), join(sunucu, ".next", "static"), { recursive: true });
if (existsSync(join(kok, "public"))) {
  cpSync(join(kok, "public"), join(sunucu, "public"), { recursive: true });
}
// Gizli anahtar paketlenmesin: yalnizca dosya adlarina bakilir, icerik okunmaz.
if (readdirSync(sunucu).some((ad) => ad.startsWith(".env"))) {
  console.error("sunucu/ içinde .env dosyası var; derleme durduruldu.");
  process.exit(1);
}
// Next'in derlemede kullandigi .env dosyalarini ayni kurallarla yukle; yalnizca herkese acik adres yazilir.
const { loadEnvConfig } = createRequire(import.meta.url)("@next/env");
loadEnvConfig(kok, false, { info: () => {}, error: console.error });
writeFileSync(
  join(sunucu, "yapilandirma.json"),
  JSON.stringify({ supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "" }) + "\n",
);
console.log("Hazir: masaustu/sunucu/server.js");
