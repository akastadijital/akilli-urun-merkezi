// Next.js'i standalone derler ve masaustu/sunucu/ altina hazirlar.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { yapilandirma } from "./yapilandirma.mjs";

const masaustu = join(dirname(fileURLToPath(import.meta.url)), "..");
const kok = join(masaustu, "..");
const sunucu = join(masaustu, "sunucu");

if (process.env.MASAUSTU_ORTAM === "canli") yapilandirma(process.env); // yanlis adresle bosuna derlenmesin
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

// Eksikse Windows, System32'deki eski onnxruntime.dll'i yukler ve uygulama coker: paketlemeden dur.
if (process.platform === "win32" && !existsSync(join(standalone, "node_modules", "onnxruntime-node", "bin", "napi-v6", "win32", process.arch, "onnxruntime.dll"))) {
  console.error("Pakette onnxruntime.dll yok (next.config.ts outputFileTracingIncludes).");
  process.exit(1);
}

// Kitapligi eksik sharp sessizce WASM surumune duser: paketlemeden dur.
if (createRequire(join(standalone, "server.js"))("sharp").versions.emscripten) {
  console.error("Pakette sharp'in yerel kitapligi (libvips) yok (next.config.ts outputFileTracingIncludes).");
  process.exit(1);
}

rmSync(sunucu, { recursive: true, force: true });
cpSync(standalone, sunucu, { recursive: true });
mkdirSync(join(sunucu, ".next"), { recursive: true });
cpSync(join(kok, ".next", "static"), join(sunucu, ".next", "static"), { recursive: true });
if (existsSync(join(kok, "public"))) {
  cpSync(join(kok, "public"), join(sunucu, "public"), { recursive: true });
}
// Parca tanima modeli (npm run parca-model); yoksa ozellik kapali kalir.
if (existsSync(join(kok, "model", "parca-tanima.onnx"))) cpSync(join(kok, "model"), join(sunucu, "model"), { recursive: true });
// Gizli anahtar paketlenmesin: yalnizca dosya adlarina bakilir, icerik okunmaz.
if (readdirSync(sunucu).some((ad) => ad.startsWith(".env"))) {
  console.error("sunucu/ içinde .env dosyası var; derleme durduruldu.");
  process.exit(1);
}
// Next'in derlemede kullandigi .env dosyalarini ayni kurallarla yukle; yalnizca herkese acik adres yazilir.
const { loadEnvConfig } = createRequire(import.meta.url)("@next/env");
loadEnvConfig(kok, false, { info: () => {}, error: console.error });
writeFileSync(join(sunucu, "yapilandirma.json"), JSON.stringify(yapilandirma(process.env)) + "\n");
console.log("Hazir: masaustu/sunucu/server.js");
