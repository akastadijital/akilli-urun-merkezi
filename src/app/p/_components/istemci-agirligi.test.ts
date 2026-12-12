// Sahip: A. Kalıcı QR ürün sayfasının istemci paketi hafif kalmalı: 3D görünüm ve model kataloğu (Supabase istemcisi
// dahil, ~60 KB sıkıştırılmış) yalnızca 3D'li üründe, dinamik içe aktarmayla iner. Statik içe aktarma geri gelirse
// 3D'si olmayan her ürün sayfası da bu yükü indirir (ölçüm: JS 152 KB → 219 KB, ilk boyama 680 → 1150 ms).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const KLASOR = join(process.cwd(), "src/app/p/_components");
const STATIK_AGIR = /^\s*import\s+(?!type\b)[^;]*from\s+"(@\/modules\/viewer3d[^"]*|@\/lib\/supabase|@supabase\/[^"]+)"/m;

describe("ürün sayfası istemci bileşenleri", () => {
  const dosyalar = readdirSync(KLASOR).filter((d) => /\.tsx?$/.test(d) && !d.includes(".test."));

  it("dosyalar bulunur", () => {
    expect(dosyalar).toContain("ProductAssistant.tsx");
  });

  it.each(dosyalar)("%s 3D'yi ya da Supabase'i statik içe aktarmaz", (d) => {
    const kaynak = readFileSync(join(KLASOR, d), "utf8");
    if (!/^"use client"/.test(kaynak)) return;
    expect(kaynak.match(STATIK_AGIR)?.[0] ?? null).toBeNull();
  });
});
