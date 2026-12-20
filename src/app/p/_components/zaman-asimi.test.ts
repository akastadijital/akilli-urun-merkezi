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
    // En uzun yol: son düzeltme turu DUZELTME_SON_MS'de başlar ve bir tam kılavuz çağrısı payı kadar sürer.
    const sabit = (ad: string) => Number(new RegExp(`${ad} = ([\\d_]+)`).exec(saglayici + readFileSync(join(process.cwd(), "src/lib/ai/answer.ts"), "utf8"))?.[1].replaceAll("_", ""));
    expect(sabit("DUZELTME_SON_MS")).toBeGreaterThan(0);
    expect(sabit("TAM_CAGRI_PAYI_MS")).toBeGreaterThan(0);
    expect(istemci).toBeGreaterThan(sabit("DUZELTME_SON_MS") + sabit("TAM_CAGRI_PAYI_MS") + 10_000);
    // Sunucu fonksiyonu da en uzun yol bitmeden kesilmemeli, tarayıcıdan önce bitmeli.
    const rota = readFileSync(join(process.cwd(), "src/app/api/chat/route.ts"), "utf8");
    const azami = Number(/maxDuration = (\d+)/.exec(rota)?.[1]) * 1000;
    expect(azami).toBeGreaterThanOrEqual(sabit("DUZELTME_SON_MS") + sabit("TAM_CAGRI_PAYI_MS"));
    expect(azami).toBeLessThan(istemci);
  });
});
