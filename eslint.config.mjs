import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Kopyalanan metin tanıma motoru
    "public/ocr/**",
    // Masaüstü derleme çıktıları
    "masaustu/sunucu/**",
    "masaustu/dist/**",
    "masaustu/cikti/**",
    "masaustu/node_modules/**",
  ]),
]);

export default eslintConfig;
