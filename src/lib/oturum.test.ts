import { describe, expect, it } from "vitest";
import { oturumKimligi, rastgeleKimlik } from "./oturum";

// validate.ts SESSION ile aynı biçim: sunucu bu kimliği kabul etmeli.
const SESSION = /^[A-Za-z0-9_-]{8,64}$/;

/** Güvenli olmayan bağlam (http://192.168…): randomUUID yok, getRandomValues var. */
const httpCrypto = { getRandomValues: <T extends ArrayBufferView | null>(a: T) => globalThis.crypto.getRandomValues(a as Uint8Array) as unknown as T };

function bellekDepo() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe("oturum kimliği", () => {
  it("randomUUID yokken (http yerel ağ) getRandomValues ile 32 hex, sunucunun biçimine uyar ve her seferinde farklı", () => {
    const a = rastgeleKimlik(httpCrypto);
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).toMatch(SESSION);
    expect(rastgeleKimlik(httpCrypto)).not.toBe(a);
  });

  it("güvenli bağlamda UUID", () => {
    expect(rastgeleKimlik()).toMatch(/^[0-9a-f-]{36}$/);
    expect(rastgeleKimlik()).toMatch(SESSION);
  });

  it("sekme boyunca aynı kimlik", () => {
    const d = bellekDepo();
    expect(oturumKimligi(d)).toBe(oturumKimligi(d));
  });

  it("depo yok ya da hata veriyorsa (gizli mod) yine geçerli kimlik", () => {
    expect(oturumKimligi(null)).toMatch(SESSION);
    const bozuk = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {},
    };
    expect(oturumKimligi(bozuk)).toMatch(SESSION);
  });
});
