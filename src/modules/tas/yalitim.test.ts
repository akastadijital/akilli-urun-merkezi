import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Showroom ayrı depoya taşınabilir kalmalı: çekirdekten içe aktarma yok, çekirdek de showroom'u bilmez.
const kok = path.join(__dirname, "../..");
const dosyalar = (d: string) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => path.join(d, f));
const alinan = (f: string) => [...readFileSync(f, "utf8").matchAll(/(?:from|import\()\s*["']([^"']+)["']/g)].map((m) => m[1]);
const TAS = [path.join(kok, "modules/tas"), path.join(kok, "app/(tas)")];

describe("yalıtım", () => {
  it("showroom uygulamanın geri kalanından hiçbir şey almaz", () => {
    const kacak = TAS.flatMap(dosyalar).flatMap((f) =>
      alinan(f)
        .filter((y) => (y.startsWith("@/") ? !y.startsWith("@/modules/tas/") : y.startsWith(".") && !TAS.some((t) => path.resolve(path.dirname(f), y).startsWith(t))))
        .map((y) => `${path.relative(kok, f)} → ${y}`),
    );
    expect(kacak).toEqual([]);
  });
  it("uygulamanın geri kalanı showroom kodunu almaz (panelin /admin/tas ekranı hariç)", () => {
    const disari = dosyalar(kok).filter((f) => ![...TAS, path.join(kok, "app/admin/tas")].some((t) => f.startsWith(t)));
    expect(disari.filter((f) => alinan(f).some((y) => /modules\/tas(\/|$)|\(tas\)/.test(y))).map((f) => path.relative(kok, f))).toEqual([]);
  });
  it("showroom görselleri depoda var", async () => {
    const { ORNEK_FIRMA } = await import("./ornek");
    for (const p of ORNEK_FIRMA.plakalar)
      for (const y of Object.values(p.doku)) expect(() => readFileSync(path.join(kok, "../public", y))).not.toThrow();
  });
});
