// Depo herkese açık (public). Gizli anahtar yalnızca .env.local'da durur (CLAUDE.md); yanlışlıkla izlenen bir dosyaya
// girerse `npm run check` ve CI burada düşer, main'e birleşmez. Sınır: dala push edilen commit zaten görünür olur;
// anahtar bulunursa silmek yetmez, sağlayıcıda yenilenmelidir (Supabase, Anthropic, Gemini, GitHub).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Gizli anahtar kalıpları. Yayınlanabilir (anon) anahtarlar herkese açıktır, bilerek yok: sb_publishable_. */
const KALIPLAR: [string, RegExp][] = [
  ["Supabase gizli anahtarı", /sb_secret_[A-Za-z0-9_-]{16,}/],
  ["Anthropic API anahtarı", /sk-ant-[A-Za-z0-9_-]{20,}/],
  ["Google (Gemini) API anahtarı", /AIza[0-9A-Za-z_-]{35}/],
  ["GitHub belirteci", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/],
  ["JWT (eski Supabase service_role/anon anahtarı)", /eyJhbGciOi[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
  ["Özel anahtar (PEM)", /-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----/],
  ["Cloudflare R2/AWS erişim anahtarı", /\bAKIA[0-9A-Z]{16}\b/],
];

const IKILI = /\.(pdf|glb|gltf|bin|png|jpe?g|webp|gif|ico|zip|woff2?|ttf|exe|blockmap)$/i;

function izlenenDosyalar(): string[] {
  return execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
}

function tara(metin: string): string[] {
  return KALIPLAR.filter(([, k]) => k.test(metin)).map(([ad]) => ad);
}

describe("depoda gizli anahtar yok", () => {
  it("kalıplar gerçek biçimleri yakalar, yayınlanabilir anahtarı yakalamaz", () => {
    expect(tara(`SUPABASE_SERVICE_ROLE_KEY=sb_secret_${"x".repeat(24)}`)).toEqual(["Supabase gizli anahtarı"]);
    expect(tara(`ANTHROPIC_API_KEY=sk-ant-api03-${"A".repeat(40)}`)).toEqual(["Anthropic API anahtarı"]);
    expect(tara(`ghp_${"a".repeat(36)}`)).toEqual(["GitHub belirteci"]);
    expect(tara(`eyJhbGciOiJIUzI1NiIs.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.${"s".repeat(30)}`)).toHaveLength(1);
    expect(tara(`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_${"x".repeat(24)}`)).toEqual([]);
    expect(tara("SUPABASE_SERVICE_ROLE_KEY=")).toEqual([]);
  });

  it(".env dosyaları izlenmez (.env.example hariç) ve .gitignore'da", () => {
    const envler = izlenenDosyalar().filter((f) => /(^|\/)\.env/.test(f));
    expect(envler).toEqual([".env.example"]);
    const yok = execFileSync("git", ["check-ignore", ".env", ".env.local", ".env.production"], { encoding: "utf8" });
    expect(yok.trim().split(/\r?\n/)).toHaveLength(3);
  });

  it("izlenen hiçbir metin dosyasında gizli anahtar kalıbı yok", () => {
    const bulgular: string[] = [];
    for (const f of izlenenDosyalar()) {
      if (IKILI.test(f) || f === "tests/depo/gizli-anahtar.test.ts") continue;
      let metin: string;
      try {
        metin = readFileSync(f, "utf8");
      } catch {
        continue; // çalışma kopyasında silinmiş
      }
      for (const ad of tara(metin)) bulgular.push(`${f}: ${ad}`);
    }
    expect(bulgular).toEqual([]);
  });
});
