import { describe, expect, it } from "vitest";
import { adminYetkisi } from "./yetki";

const basic = (s: string) => `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(s)))}`;

describe("adminYetkisi", () => {
  it("kullanıcı veya parola tanımlı değilse panel kapalı", () => {
    expect(adminYetkisi(basic("a:b"), undefined, "b")).toBe("kapali");
    expect(adminYetkisi(basic("a:b"), "a", "")).toBe("kapali");
  });

  it("doğru kimlikle izin verir (Türkçe karakter ve ':' içeren parola dahil)", () => {
    expect(adminYetkisi(basic("ortak:gizli:şifre"), "ortak", "gizli:şifre")).toBe("izin");
  });

  it("yanlış, eksik veya bozuk başlığı reddeder", () => {
    expect(adminYetkisi(basic("ortak:yanlis"), "ortak", "gizli")).toBe("red");
    expect(adminYetkisi(basic("baskasi:gizli"), "ortak", "gizli")).toBe("red");
    expect(adminYetkisi(basic("ortakgizli"), "ortak", "gizli")).toBe("red");
    expect(adminYetkisi(null, "ortak", "gizli")).toBe("red");
    expect(adminYetkisi("Bearer x", "ortak", "gizli")).toBe("red");
    expect(adminYetkisi("Basic %%%", "ortak", "gizli")).toBe("red");
  });
});
