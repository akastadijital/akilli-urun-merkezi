import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    testTimeout: 30_000, // pglite ilk açılışı yavaş olabilir
    // PGlite + tüm migration'lar beforeAll içinde kurulur; tam koşuda (49 dosya paralel) 10 sn varsayılanı yük altında aşılıyordu.
    hookTimeout: 60_000,
  },
});
