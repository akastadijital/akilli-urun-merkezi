import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Tarayıcının sohbet zaman aşımı, sunucunun LLM çağrılarının toplam en uzun süresinden uzun olmalı;
// yoksa sunucu geçerli cevabı hazırlarken kullanıcıya "ulaşılamıyor" denir.
describe("sohbet zaman aşımı", () => {
  it("ChatPanel süresi provider.ts çağrı sürelerinin toplamından uzun", () => {
    const panel = readFileSync(join(__dirname, "ChatPanel.tsx"), "utf8");
    const saglayici = readFileSync(join(process.cwd(), "src/lib/ai/provider.ts"), "utf8");
    const istemci = Number(/SOHBET_ZAMAN_ASIMI_MS = ([\d_]+)/.exec(panel)?.[1].replaceAll("_", ""));
    const sunucu = [...saglayici.matchAll(/AbortSignal\.timeout\(([\d_]+)\)/g)].map((m) => Number(m[1].replaceAll("_", "")));
    expect(istemci).toBeGreaterThan(0);
    expect(sunucu.length).toBeGreaterThan(0);
    expect(istemci).toBeGreaterThan(sunucu.reduce((a, b) => a + b, 0) + 10_000);
  });
});
