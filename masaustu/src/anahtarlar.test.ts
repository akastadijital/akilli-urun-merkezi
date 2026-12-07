import { mkdtempSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { anahtarKasasi, type Anahtarlar, type Sifreleyici } from "./anahtarlar";

function sahte(kullanilabilir = true): Sifreleyici {
  return {
    kullanilabilir: () => kullanilabilir,
    sifrele: (d) => Buffer.from([...Buffer.from(d, "utf8")].reverse()),
    coz: (b) => Buffer.from([...b].reverse()).toString("utf8"),
  };
}
const ornek: Anahtarlar = { supabaseServis: "servis-gizli-123", githubBelirteci: "ghp_abc" };
const yeniDosya = () => join(mkdtempSync(join(tmpdir(), "kasa-")), "anahtarlar.bin");

describe("anahtarKasasi", () => {
  it("yaz sonra oku aynı nesneyi döner; düz metin geçmez", () => {
    const f = yeniDosya();
    const k = anahtarKasasi(f, sahte());
    k.yaz(ornek);
    expect(k.oku()).toEqual(ornek);
    expect(readFileSync(f).toString("latin1")).not.toContain("servis-gizli-123");
  });
  it("dosya yoksa null; bozuk dosyada null", () => {
    const f = yeniDosya();
    const k = anahtarKasasi(f, sahte());
    expect(k.oku()).toBeNull();
    writeFileSync(f, Buffer.from("bozuk{{"));
    expect(k.oku()).toBeNull();
  });
  it("eski sürümün A/B (kim) alanlı dosyası okunur, kim atılır", () => {
    const f = yeniDosya();
    const s = sahte();
    writeFileSync(f, s.sifrele(JSON.stringify({ ...ornek, anthropic: "sk-ant", kim: "A" })));
    expect(anahtarKasasi(f, s).oku()).toEqual({ ...ornek, anthropic: "sk-ant" });
  });
  it("şifreleme kullanılamazsa yaz hata verir", () => {
    const k = anahtarKasasi(yeniDosya(), sahte(false));
    expect(() => k.yaz(ornek)).toThrow("Windows şifreleme kullanılamıyor");
  });
  it("sil sonra oku null", () => {
    const f = yeniDosya();
    const k = anahtarKasasi(f, sahte());
    k.yaz(ornek);
    k.sil();
    expect(existsSync(f)).toBe(false);
    expect(k.oku()).toBeNull();
    expect(() => k.sil()).not.toThrow();
  });
});
